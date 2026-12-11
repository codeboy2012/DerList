"""Minimal self-hosted Crawl4AI server for DerList.

Implements the two endpoints DerList uses for a self-hosted crawler:

    GET  /health   -> 200 JSON, no token required
    POST /crawl    -> {"urls": [...]} -> {"success": bool, "results": [{html, ...}]}

Anti-bot behaviour (all configurable by environment variable):

* Patchright's undetected Chromium (Crawl4AI's ``UndetectedAdapter``) with
  stealth mode and a current Chrome user agent, plus one long-lived browser
  session so challenge cookies survive between requests.
* After each navigation the page is given a chance to clear interstitial
  challenges ("Just a moment...", "Verify you are human") before HTML is read.
* If ``CAPSOLVER_API_KEY`` is set, reCAPTCHA v2/v3, hCaptcha and Cloudflare
  Turnstile widgets are solved through CapSolver and the token is injected
  into the page, the approach Crawl4AI documents for CAPTCHA walls.
* Pages smaller than ``CRAWL4AI_MIN_HTML_BYTES`` are rejected instead of
  being returned as successful crawls.

Authentication: every request except /health must send
`Authorization: Bearer <token>` using CRAWL4AI_API_TOKEN, the instance token
printed by scripts/local-crawler.sh. DerList holds this token server-side; app
accounts use the shared crawler without a per-user key.

Bind to all interfaces with CRAWL4AI_HOST=0.0.0.0 (default 127.0.0.1).
"""

import asyncio
import ipaddress
import json
import os
import re
import socket
import time
import urllib.request
from typing import Any
from urllib.parse import urlsplit

from crawl4ai import AsyncWebCrawler, BrowserConfig, CacheMode, CrawlerRunConfig
from crawl4ai.async_crawler_strategy import AsyncPlaywrightCrawlerStrategy
from crawl4ai.browser_adapter import UndetectedAdapter
from fastapi import FastAPI, HTTPException, Request
from fastapi.responses import JSONResponse

TOKEN = os.environ.get("CRAWL4AI_API_TOKEN", "").strip()
HOST = os.environ.get("CRAWL4AI_HOST", "127.0.0.1").strip() or "127.0.0.1"
PORT = int(os.environ.get("CRAWL4AI_PORT", "11235"))
HEADLESS = os.environ.get("CRAWL4AI_HEADLESS", "1").strip() not in {"0", "false", "False"}
CAPSOLVER_KEY = os.environ.get("CAPSOLVER_API_KEY", "").strip()
CHALLENGE_WAIT_MS = int(os.environ.get("CRAWL4AI_CHALLENGE_WAIT_MS", "20000"))
PAGE_TIMEOUT_MS = int(os.environ.get("CRAWL4AI_PAGE_TIMEOUT_MS", "30000"))
# A real product page is never this small. Smaller pages are error shells or
# empty bot responses and must not be saved as successful crawls.
MIN_HTML_BYTES = int(os.environ.get("CRAWL4AI_MIN_HTML_BYTES", "4096"))

USER_AGENT = (
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 "
    "(KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"
)

# Markers used by Cloudflare, Akamai, PerimeterX, DataDome and friends.
BLOCKED_PATTERN = re.compile(
    r"just a moment|attention required|checking your browser|verify you are human|"
    r"enable javascript and cookies to continue|unusual traffic|access denied|"
    r"robot or human|are you a robot|press & hold|cf-challenge|challenge-platform|"
    r"verifying your connection|verification failed|please wait while we verify|"
    r"checking if the site connection is secure|continue shopping",
    re.I,
)

# Interstitials that clear with a click instead of a CAPTCHA.
CONTINUE_SELECTORS = (
    'button:has-text("Continue shopping")',
    'a:has-text("Continue shopping")',
    'input[type="submit"][value*="Continue" i]',
    'button:has-text("Verifying")',
)

DETECT_CAPTCHA_JS = """() => {
  const turnstile = document.querySelector('.cf-turnstile[data-sitekey]');
  const hcaptcha = document.querySelector('.h-captcha[data-sitekey], [data-hcaptcha-sitekey]');
  const recaptcha = document.querySelector('.g-recaptcha[data-sitekey]');
  const bare = document.querySelector('[data-sitekey]');
  const renderScript = [...document.scripts]
    .map((script) => script.src)
    .find((src) => /recaptcha\\/api\\.js\\?render=/.test(src || ''));
  const v3Key = renderScript && renderScript.match(/render=([^&]+)/);

  if (turnstile) return { type: 'turnstile', sitekey: turnstile.getAttribute('data-sitekey') };
  if (hcaptcha) {
    return {
      type: 'hcaptcha',
      sitekey: hcaptcha.getAttribute('data-sitekey') || hcaptcha.getAttribute('data-hcaptcha-sitekey'),
    };
  }
  if (recaptcha) return { type: 'recaptcha', sitekey: recaptcha.getAttribute('data-sitekey') };
  if (v3Key) return { type: 'recaptcha_v3', sitekey: decodeURIComponent(v3Key[1]) };
  if (bare) return { type: 'recaptcha', sitekey: bare.getAttribute('data-sitekey') };
  return { type: null, sitekey: null };
}"""

# Injects a solved token so the page's own validation accepts it.
INJECT_TOKEN_JS = """(payload) => {
  const { type, token } = payload;
  const setValue = (element) => {
    if (!element) return;
    const proto = Object.getPrototypeOf(element);
    const descriptor = Object.getOwnPropertyDescriptor(proto, 'value');
    if (descriptor && descriptor.set) descriptor.set.call(element, token);
    else element.value = token;
    element.dispatchEvent(new Event('input', { bubbles: true }));
    element.dispatchEvent(new Event('change', { bubbles: true }));
  };

  if (type === 'turnstile') {
    document
      .querySelectorAll('input[name="cf-turnstile-response"], textarea[name="cf-turnstile-response"]')
      .forEach(setValue);
    return true;
  }

  if (type === 'hcaptcha') {
    document
      .querySelectorAll('textarea[name="h-captcha-response"], input[name="h-captcha-response"]')
      .forEach(setValue);
    return true;
  }

  document
    .querySelectorAll('textarea[name="g-recaptcha-response"], #g-recaptcha-response')
    .forEach((element) => {
      element.style.display = 'block';
      setValue(element);
    });

  try {
    const config = window.___grecaptcha_cfg;
    const clients = config && config.clients ? Object.values(config.clients) : [];
    for (const client of clients) {
      for (const value of Object.values(client || {})) {
        if (value && typeof value.callback === 'function') value.callback(token);
      }
    }
  } catch (error) {
    // The token is still in the textarea; the page may submit on its own.
  }
  return true;
}"""

app = FastAPI(title="DerList Crawl4AI", version="0.2.0")
_state: dict[str, Any] = {}
_lock = asyncio.Lock()

# Hostnames that must never be reachable from the crawler browser. The Docker
# service names cover the internal Compose network; the suffixes cover mDNS
# and cloud metadata names.
_BLOCKED_HOSTS = {
    "localhost",
    "db",
    "app",
    "worker",
    "rembg",
    "crawl4ai",
    "caddy",
    "host.docker.internal",
    "gateway.docker.internal",
    "metadata.google.internal",
    "metadata.goog",
}
_HOST_CACHE: dict[str, tuple[float, bool]] = {}

# Captcha work discovered by the after_goto hook, reported in the crawl result.
_captcha_by_url: dict[str, dict[str, Any]] = {}


def _authorized(authorization: str) -> bool:
    return bool(TOKEN) and authorization == f"Bearer {TOKEN}"


def _capsolver(action: str, payload: dict[str, Any]) -> dict[str, Any]:
    request = urllib.request.Request(
        f"https://api.capsolver.com/{action}",
        data=json.dumps(payload).encode(),
        headers={"Content-Type": "application/json"},
    )
    with urllib.request.urlopen(request, timeout=30) as response:
        return json.loads(response.read().decode())


async def _solve_captcha(page: Any, url: str) -> dict[str, Any] | None:
    """Detect a CAPTCHA widget and, when possible, solve it with CapSolver."""

    try:
        info = await page.evaluate(DETECT_CAPTCHA_JS)
    except Exception:
        return None

    if not isinstance(info, dict) or not info.get("sitekey"):
        return None

    captcha_type = info.get("type") or "recaptcha"
    sitekey = info["sitekey"]
    result: dict[str, Any] = {"type": captcha_type, "sitekey": sitekey, "solved": False}

    if not CAPSOLVER_KEY:
        result["reason"] = "CAPSOLVER_API_KEY is not set"
        return result

    task_types = {
        "recaptcha": "ReCaptchaV2TaskProxyLess",
        "recaptcha_v3": "ReCaptchaV3TaskProxyLess",
        "hcaptcha": "HCaptchaTaskProxyLess",
        "turnstile": "AntiTurnstileTaskProxyLess",
    }
    task: dict[str, Any] = {
        "type": task_types.get(captcha_type, "ReCaptchaV2TaskProxyLess"),
        "websiteURL": url,
        "websiteKey": sitekey,
    }
    if captcha_type == "recaptcha_v3":
        task["pageAction"] = "verify"

    try:
        created = await asyncio.to_thread(
            _capsolver,
            "createTask",
            {"clientKey": CAPSOLVER_KEY, "task": task},
        )
    except Exception as error:
        result["error"] = f"createTask failed: {str(error)[:200]}"
        return result

    task_id = created.get("taskId")
    if created.get("errorId") or not task_id:
        result["error"] = str(created.get("errorDescription") or created)[:200]
        return result

    token = None
    deadline = time.monotonic() + 90
    while time.monotonic() < deadline:
        await asyncio.sleep(2)
        try:
            polled = await asyncio.to_thread(
                _capsolver,
                "getTaskResult",
                {"clientKey": CAPSOLVER_KEY, "taskId": task_id},
            )
        except Exception:
            continue
        if polled.get("status") == "ready":
            solution = polled.get("solution") or {}
            token = (
                solution.get("gRecaptchaResponse")
                or solution.get("token")
                or solution.get("recaptchaResponse")
            )
            break
        if polled.get("errorId"):
            result["error"] = str(polled.get("errorDescription") or polled)[:200]
            return result

    if not token:
        result["error"] = "CapSolver did not return a token in time"
        return result

    try:
        await page.evaluate(INJECT_TOKEN_JS, {"type": captcha_type, "token": token})
        result["solved"] = True
        await asyncio.sleep(3)
        try:
            await page.wait_for_load_state("domcontentloaded", timeout=10_000)
        except Exception:
            pass
    except Exception as error:
        result["error"] = f"token injection failed: {str(error)[:200]}"

    return result


def _visible_text(html: str) -> tuple[str, str]:
    text = re.sub(r"(?is)<(script|style|noscript)[^>]*>.*?</\1>", " ", html)
    title = re.search(r"(?is)<title[^>]*>(.*?)</title>", text)
    visible = re.sub(r"\s+", " ", re.sub(r"(?s)<[^>]+>", " ", text)).strip()
    return (title.group(1).strip() if title else ""), visible


def _blocked_reason(html: str, status: int | None = None) -> str | None:
    """Explain why a page looks like a bot wall, or None when it looks real."""

    if not html:
        return None
    title, visible = _visible_text(html)
    haystack = f"{title} {visible}"
    # Challenge copy appears on tiny pages; legitimate pages can mention
    # "continue shopping", so require a small page as well.
    if len(visible) < 1500:
        match = BLOCKED_PATTERN.search(haystack)
        if match:
            return f"challenge page ({match.group(0)})"
    # 403/429 pages that are basically empty are a block, not content.
    if status is not None and status >= 400 and len(visible) < 400:
        return f"HTTP {status} with no content"
    return None


def _tiny_page_reason(html: str) -> str | None:
    """Reject pages too small to contain a product page."""

    size = len(html.encode("utf-8"))
    if size >= MIN_HTML_BYTES:
        return None
    return f"tiny page ({size} bytes)"


async def _wait_past_challenge(page: Any, url: str) -> None:
    """Give browser challenges a chance to clear, then look for CAPTCHAs."""

    deadline = time.monotonic() + CHALLENGE_WAIT_MS / 1000
    settled = False
    while time.monotonic() < deadline:
        try:
            title = await page.title()
            body = await page.evaluate("() => document.body ? document.body.innerText.slice(0, 800) : ''")
        except Exception:
            return
        if not BLOCKED_PATTERN.search(f"{title}\n{body or ''}"):
            settled = True
            break
        await asyncio.sleep(1.5)

    if not settled:
        # Some interstitials clear with a click ("Continue shopping" on Amazon).
        # The click usually lands on the site home, so return to the target URL
        # now that the clearance cookie is set.
        if await _click_through(page):
            try:
                await page.goto(url, wait_until="domcontentloaded", timeout=PAGE_TIMEOUT_MS)
                await asyncio.sleep(2)
            except Exception:
                pass
            return
        # Cloudflare often clears on the next navigation with the cookie the
        # first attempt received, so give it one reload before giving up.
        try:
            await page.reload(wait_until="domcontentloaded", timeout=15_000)
            await asyncio.sleep(4)
        except Exception:
            pass

    try:
        captcha = await _solve_captcha(page, url)
    except Exception as error:
        captcha = {"type": None, "solved": False, "error": str(error)[:200]}
    if captcha:
        _captcha_by_url[url] = captcha


async def _click_through(page: Any) -> bool:
    for selector in CONTINUE_SELECTORS:
        try:
            locator = page.locator(selector).first
            if await locator.count() == 0 or not await locator.is_visible():
                continue
            await locator.click(timeout=5_000)
            await page.wait_for_load_state("domcontentloaded", timeout=15_000)
            await asyncio.sleep(2)
            return True
        except Exception:
            continue
    return False


def _is_public_host(host: str) -> bool:
    """Return True only when the host resolves entirely to public addresses."""

    host = host.strip().rstrip(".").lower()
    if not host:
        return False
    if host in _BLOCKED_HOSTS or host.endswith((".local", ".internal", ".localhost")):
        return False

    try:
        return ipaddress.ip_address(host).is_global
    except ValueError:
        pass

    now = time.monotonic()
    cached = _HOST_CACHE.get(host)
    if cached and cached[0] > now:
        return cached[1]

    try:
        infos = socket.getaddrinfo(host, None, type=socket.SOCK_STREAM)
    except OSError:
        result = False
    else:
        result = bool(infos)
        for info in infos:
            try:
                address = ipaddress.ip_address(str(info[4][0]).split("%", 1)[0])
            except ValueError:
                result = False
                break
            if not address.is_global:
                result = False
                break

    _HOST_CACHE[host] = (now + 60, result)
    if len(_HOST_CACHE) > 2048:
        for key, (expires, _) in list(_HOST_CACHE.items()):
            if expires <= now:
                _HOST_CACHE.pop(key, None)
    return result


async def _guard_request(route: Any) -> None:
    """Abort browser requests to private, loopback or metadata addresses."""

    try:
        parsed = urlsplit(route.request.url)
        if parsed.scheme not in ("http", "https"):
            await route.continue_()
            return
        host = parsed.hostname
        if not host or not await asyncio.to_thread(_is_public_host, host):
            await route.abort("blockedbyclient")
            return
        await route.continue_()
    except Exception:
        try:
            await route.abort("blockedbyclient")
        except Exception:
            pass


async def _guard_page(page: Any) -> None:
    """Install the egress guard once for a browser page."""

    if getattr(page, "_derlist_egress_guard", False):
        return
    page._derlist_egress_guard = True
    await page.route("**/*", _guard_request)


async def _before_goto(page: Any, url: str | None = None, **_: Any) -> None:
    await _guard_page(page)
    if not url:
        return
    parsed = urlsplit(url)
    if parsed.scheme not in ("http", "https"):
        raise ValueError("Only HTTP(S) URLs are supported.")
    if not parsed.hostname or not await asyncio.to_thread(_is_public_host, parsed.hostname):
        raise ValueError("URL points to a private or internal address.")


async def _after_goto(page: Any, url: str | None = None, **_: Any) -> None:
    await _guard_page(page)
    if not url:
        return
    await _wait_past_challenge(page, url)


def _browser_config() -> BrowserConfig:
    return BrowserConfig(
        headless=HEADLESS,
        # Crawl4AI's persistent-context mode needs a managed Chrome, so
        # cookies are kept by reusing one session context instead (see crawl()).
        user_agent=USER_AGENT,
        viewport_width=1366,
        viewport_height=768,
        enable_stealth=True,
        extra_args=["--lang=en-US", "--disable-blink-features=AutomationControlled"],
        headers={"Accept-Language": "en-US,en;q=0.9"},
    )


@app.on_event("startup")
async def startup() -> None:
    browser_config = _browser_config()
    strategy = AsyncPlaywrightCrawlerStrategy(
        browser_config=browser_config,
        browser_adapter=UndetectedAdapter(),
    )
    strategy.set_hook("before_goto", _before_goto)
    strategy.set_hook("after_goto", _after_goto)
    crawler = AsyncWebCrawler(crawler_strategy=strategy, config=browser_config)
    await crawler.start()
    _state["crawler"] = crawler


@app.on_event("shutdown")
async def shutdown() -> None:
    crawler = _state.get("crawler")
    if crawler is not None:
        await crawler.close()  # type: ignore[attr-defined]


@app.get("/health")
async def health() -> JSONResponse:
    return JSONResponse(
        {
            "status": "ok",
            "service": "derlist-crawl4ai",
            "undetected": True,
            "captcha_solver": bool(CAPSOLVER_KEY),
        }
    )


@app.post("/crawl")
async def crawl(request: Request) -> JSONResponse:
    authorization = request.headers.get("authorization", "")
    if not _authorized(authorization):
        raise HTTPException(status_code=401, detail="Unauthorized")

    try:
        body = await request.json()
    except Exception:
        raise HTTPException(status_code=400, detail="Invalid JSON body")

    urls = body.get("urls") if isinstance(body, dict) else None
    if not isinstance(urls, list) or not urls:
        raise HTTPException(status_code=422, detail="urls must be a non-empty list")

    crawler = _state.get("crawler")
    if crawler is None:
        raise HTTPException(status_code=503, detail="Crawler is still starting")

    results = []
    async with _lock:
        for raw_url in urls[:5]:
            if not isinstance(raw_url, str) or not raw_url:
                results.append({"success": False, "error": "invalid url"})
                continue
            parsed_url = urlsplit(raw_url)
            if (
                parsed_url.scheme not in ("http", "https")
                or not parsed_url.hostname
                or not await asyncio.to_thread(_is_public_host, parsed_url.hostname)
            ):
                results.append(
                    {
                        "success": False,
                        "url": raw_url,
                        "error": "URL points to a private or internal address.",
                    }
                )
                continue
            _captcha_by_url.pop(raw_url, None)
            try:
                result = await crawler.arun(  # type: ignore[attr-defined]
                    url=raw_url,
                    config=CrawlerRunConfig(
                        cache_mode=CacheMode.BYPASS,
                        stream=False,
                        # Do not use magic/simulate_user/override_navigator:
                        # under the undetected adapter they inject scripts that
                        # expose navigator.webdriver and break stealth.
                        page_timeout=PAGE_TIMEOUT_MS,
                        # One live context keeps cookies and challenge
                        # clearance between requests in this process.
                        session_id="derlist",
                    ),
                )
                html = result.html or ""
                if not html and not result.success:
                    # Navigation failed (timeout, DNS, TLS); not a bot wall.
                    results.append(
                        {
                            "success": False,
                            "url": raw_url,
                            "status_code": result.status_code,
                            "html": "",
                            "blocked": False,
                            "error": (result.error_message or "Crawl4AI returned no HTML")[:300],
                        }
                    )
                    continue

                blocked_reason = _blocked_reason(html, result.status_code)
                blocked = blocked_reason is not None
                tiny_reason = None if blocked else _tiny_page_reason(html)
                rejected = tiny_reason is not None
                results.append(
                    {
                        "success": bool(result.success) and not blocked and not rejected,
                        "url": result.url or raw_url,
                        "redirected_url": getattr(result, "redirected_url", None) or result.url,
                        "status_code": result.status_code or 200,
                        "html": "" if blocked or rejected else html,
                        "blocked": blocked,
                        "blocked_reason": blocked_reason,
                        "rejected": rejected,
                        "rejection_reason": tiny_reason,
                        "captcha": _captcha_by_url.pop(raw_url, None),
                        **(
                            {"error": f"Blocked by bot protection: {blocked_reason}"}
                            if blocked
                            else (
                                {"error": f"Rejected page: {tiny_reason}"}
                                if rejected
                                else {}
                            )
                        ),
                    }
                )
            except Exception as error:  # pragma: no cover - network failures
                results.append({"success": False, "url": raw_url, "error": str(error)[:300]})

    return JSONResponse(
        {"success": all(item.get("success") for item in results), "results": results}
    )


if __name__ == "__main__":
    import uvicorn

    uvicorn.run(app, host=HOST, port=PORT, log_level="info")
