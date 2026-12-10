#!/usr/bin/env bash
# Self-hosted Crawl4AI for DerList without Docker.
#
#   ./scripts/local-crawler.sh install   # once: Python env + headless Chromium
#   ./scripts/local-crawler.sh start     # background server on 127.0.0.1:11235
#   ./scripts/local-crawler.sh status
#   ./scripts/local-crawler.sh logs
#   ./scripts/local-crawler.sh stop
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
DATA="$HOME/Library/Application Support/DerList/crawl4ai"
PORT="${CRAWL4AI_PORT:-11235}"
HOST="${CRAWL4AI_HOST:-127.0.0.1}"
INTERNAL_PORT="${CRAWL4AI_INTERNAL_PORT:-11236}"
TOKEN_FILE="$DATA/token"
PID_FILE="$DATA/server.pid"
LOG_FILE="$DATA/server.log"
PROXY_PID_FILE="$DATA/lan-proxy.pid"
PROXY_LOG_FILE="$DATA/lan-proxy.log"
PYTHON="$DATA/.venv/bin/python"

PUBLIC=0
case "$HOST" in
  127.0.0.1 | localhost | ::1) PUBLIC=0 ;;
  *) PUBLIC=1 ;;
esac

health() {
  curl -fsS -m 2 "http://127.0.0.1:$PORT/health" >/dev/null 2>&1
}

install_deps() {
  mkdir -p "$DATA"
  # cryptography has no Intel macOS wheel. Build it against OpenSSL 3,
  # or stop early with a clear message instead of a cargo error.
  if [ "$(uname -s)" = "Darwin" ] && [ "$(uname -m)" = "x86_64" ]; then
    OPENSSL_PREFIX=""
    if command -v brew >/dev/null 2>&1; then
      BREW_OPENSSL="$(brew --prefix openssl@3 2>/dev/null || true)"
      if [ -d "$BREW_OPENSSL/include/openssl" ]; then
        OPENSSL_PREFIX="$BREW_OPENSSL"
      fi
    fi
    if [ -z "$OPENSSL_PREFIX" ] && [ -d "$HOME/Library/Application Support/DerList/openssl/include/openssl" ]; then
      OPENSSL_PREFIX="$HOME/Library/Application Support/DerList/openssl"
    fi
    if [ -n "$OPENSSL_PREFIX" ] && [ -d "$OPENSSL_PREFIX/include/openssl" ]; then
      export OPENSSL_DIR="$OPENSSL_PREFIX"
      export PKG_CONFIG_PATH="$OPENSSL_PREFIX/lib/pkgconfig${PKG_CONFIG_PATH:+:$PKG_CONFIG_PATH}"
    else
      echo "cryptography has no Intel macOS wheel." >&2
      echo "Install OpenSSL 3, then retry this install." >&2
      echo "Or use the Docker crawler: docker compose --profile web-tools up -d crawl4ai" >&2
      exit 1
    fi
  fi
  if command -v uv >/dev/null 2>&1; then
    uv venv --clear --python 3.12 "$DATA/.venv" >/dev/null
    uv pip install --python "$PYTHON" -q -r "$ROOT/scripts/crawl4ai-requirements.txt"
  else
    python3 -m venv --clear "$DATA/.venv"
    "$DATA/.venv/bin/pip" install -q --upgrade pip
    "$DATA/.venv/bin/pip" install -q -r "$ROOT/scripts/crawl4ai-requirements.txt"
  fi
  # Downloads the Chromium build Crawl4AI drives.
  "$DATA/.venv/bin/crawl4ai-setup"
  echo "Installed in $DATA"
}

start() {
  if health; then
    if [ "$PUBLIC" = "1" ] && [ ! -f "$PROXY_PID_FILE" ]; then
      echo "Crawl4AI is running on loopback only. Stop it first:" >&2
      echo "  ./scripts/local-crawler.sh stop" >&2
      echo "  CRAWL4AI_HOST=$HOST ./scripts/local-crawler.sh start" >&2
      exit 1
    fi
    echo "Crawl4AI is already running at http://$HOST:$PORT"
    return 0
  fi
  if [ ! -x "$PYTHON" ]; then
    echo "Not installed yet. Run: ./scripts/local-crawler.sh install" >&2
    exit 1
  fi
  mkdir -p "$DATA"
  if [ ! -f "$TOKEN_FILE" ]; then
    (umask 077 && openssl rand -hex 32 > "$TOKEN_FILE")
  fi
  if [ "$PUBLIC" = "1" ]; then
    # macOS 15 refuses LAN sockets from the unsigned Python running Crawl4AI,
    # so it stays on loopback and Node fronts it on the public address.
    if ! command -v node >/dev/null 2>&1; then
      echo "Node is required to expose Crawl4AI on the LAN." >&2
      exit 1
    fi
    CRAWL4AI_API_TOKEN="$(cat "$TOKEN_FILE")" CRAWL4AI_PORT="$INTERNAL_PORT" \
      CRAWL4AI_HOST="127.0.0.1" \
      nohup "$PYTHON" "$ROOT/scripts/crawl4ai-server.py" >>"$LOG_FILE" 2>&1 &
    echo $! > "$PID_FILE"
    CRAWL4AI_HOST="$HOST" CRAWL4AI_PORT="$PORT" CRAWL4AI_INTERNAL_PORT="$INTERNAL_PORT" \
      nohup node "$ROOT/scripts/crawl4ai-lan-proxy.mjs" >>"$PROXY_LOG_FILE" 2>&1 &
    echo $! > "$PROXY_PID_FILE"
  else
    CRAWL4AI_API_TOKEN="$(cat "$TOKEN_FILE")" CRAWL4AI_PORT="$PORT" CRAWL4AI_HOST="$HOST" \
      nohup "$PYTHON" "$ROOT/scripts/crawl4ai-server.py" >>"$LOG_FILE" 2>&1 &
    echo $! > "$PID_FILE"
  fi

  for _ in $(seq 1 60); do
    health && break
    sleep 1
  done
  if ! health; then
    echo "Server did not become healthy; see $LOG_FILE" >&2
    [ "$PUBLIC" = "1" ] && echo "LAN proxy log: $PROXY_LOG_FILE" >&2
    exit 1
  fi
  echo "Crawl4AI listening on http://$HOST:$PORT (pid $(cat "$PID_FILE"))"
  [ "$PUBLIC" = "1" ] && echo "LAN proxy pid $(cat "$PROXY_PID_FILE")"
  echo "Token file: $TOKEN_FILE — paste its contents as the API token in"
  echo "Settings → Providers → Crawl4AI (Self-hosted)."
}

stop() {
  stopped=0
  if [ -f "$PROXY_PID_FILE" ] && kill "$(cat "$PROXY_PID_FILE")" 2>/dev/null; then
    rm -f "$PROXY_PID_FILE"
    stopped=1
  fi
  if [ -f "$PID_FILE" ] && kill "$(cat "$PID_FILE")" 2>/dev/null; then
    rm -f "$PID_FILE"
    stopped=1
  fi
  if [ "$stopped" = "1" ]; then
    echo "Stopped."
  else
    echo "No server recorded in $PID_FILE."
  fi
}

status() {
  if health; then
    echo "Crawl4AI is healthy at http://127.0.0.1:$PORT"
  else
    echo "Crawl4AI is not answering on http://127.0.0.1:$PORT"
    exit 1
  fi
}

case "${1:-}" in
  install) install_deps ;;
  start) start ;;
  stop) stop ;;
  status) status ;;
  logs) tail -n 50 -f "$LOG_FILE" ;;
  *) echo "Usage: $0 {install|start|stop|status|logs}" >&2; exit 2 ;;
esac
