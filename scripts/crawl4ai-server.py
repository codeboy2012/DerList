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

Authentication: every request except /health must send
`Authorization: Bearer <token>`. Two kinds of tokens are accepted:

* CRAWL4AI_API_TOKEN, the instance token printed by scripts/local-crawler.sh.
* A DerList account key (Settings -> Providers -> Crawl4AI API key). It is
  verified against DERLIST_VERIFY_URL, so a publicly bound server stays locked
  to active DerList accounts.

Bind to all interfaces with CRAWL4AI_HOST=0.0.0.0 (default 127.0.0.1).
"""

import asyncio
import json
import os
import re
import time
import urllib.request
from typing import Any

from crawl4ai import AsyncWebCrawler, BrowserConfig, CacheMode, CrawlerRunConfig
from crawl4ai.async_crawler_strategy import AsyncPlaywrightCrawlerStrategy
from crawl4ai.browser_adapter import UndetectedAdapter
from fastapi import FastAPI, HTTPException, Request
from fastapi.responses import JSONResponse

TOKEN = os.environ.get("CRAWL4AI_API_TOKEN", "").strip()
HOST = os.environ.get("CRAWL4AI_HOST", "127.0.0.1").strip() or "127.0.0.1"
PORT = int(os.environ.get("CRAWL4AI_PORT", "11235"))
VERIFY_URL = os.environ.get(
    "DERLIST_VERIFY_URL", "http://127.0.0.1:3000/api/crawl4ai/verify"
).strip()
HEADLESS = os.environ.get("CRAWL4AI_HEADLESS", "1").strip() not in {"0", "false", "False"}
CAPSOLVER_KEY = os.environ.get("CAPSOLVER_API_KEY", "").strip()
CHALLENGE_WAIT_MS = int(os.environ.get("CRAWL4AI_CHALLENGE_WAIT_MS", "20000"))
PAGE_TIMEOUT_MS = int(os.environ.get("CRAWL4AI_PAGE_TIMEOUT_MS", "30000"))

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
# Captcha work discovered by the after_goto hook, reported in the crawl result.
_captcha_by_url: dict[str, dict[str, Any]] = {}
# (valid, expires_at) per account key, so verification is not a request on
# every single crawl.
_key_cache: dict[str, tuple[bool, float]] = {}
KEY_CACHE_SECONDS = 300
KEY_DENY_SECONDS = 30


def _post_verify(key: str) -> bool:
    request = urllib.request.Request(
        VERIFY_URL,
        data=json.dumps({"key": key}).encode(),
        headers={"Content-Type": "application/json", "Authorization": f"Bearer {key}"},
    )
    with urllib.request.urlopen(request, timeout=5) as response:
        payload = json.loads(response.read().decode() or "{}")
    return bool(payload.get("valid"))


async def _authorized(authorization: str) -> bool:
    if TOKEN and authorization == f"Bearer {TOKEN}":
        return True

    if not authorization.lower().startswith("bearer "):
        return False
    key = authorization[7:].strip()
    if not key:
        return False

    now = time.monotonic()
    cached = _key_cache.get(key)
    if cached and cached[1] > now:
        return cached[0]

    try:
        valid = await asyncio.to_thread(_post_verify, key)
    except Exception:
        # Fail closed: an unreachable DerList cannot vouch for the key.
        valid = False

    ttl = KEY_CACHE_SECONDS if valid else KEY_DENY_SECONDS
    _key_cache[key] = (valid, now + ttl)
    return valid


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


async def _after_goto(page: Any, url: str | None = None, **_: Any) -> None:
    if not url:
        return
    await _wait_past_challenge(page, url)


def _browser_config() -> BrowserConfig:
    return BrowserConfig(
        headless=HEADLESS,
        # Crawl4AI 0.7.6's persistent-context mode needs a managed Chrome, so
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
            "account_keys": True,
        }
    )


@app.post("/crawl")
async def crawl(request: Request) -> JSONResponse:
    authorization = request.headers.get("authorization", "")
    if not await _authorized(authorization):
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
                results.append(
                    {
                        "success": bool(result.success) and not blocked,
                        "url": result.url or raw_url,
                        "redirected_url": getattr(result, "redirected_url", None) or result.url,
                        "status_code": result.status_code or 200,
                        "html": "" if blocked else html,
                        "blocked": blocked,
                        "blocked_reason": blocked_reason,
                        "captcha": _captcha_by_url.pop(raw_url, None),
                        **(
                            {"error": f"Blocked by bot protection: {blocked_reason}"}
                            if blocked
                            else {}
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
