#!/bin/sh
# Start the AgentRouter proxy, then DeepSeek Harness.
#
# The proxy reads its key from proxy/.key (run scripts/setup.sh first).
# DeepSeek Harness launch, in order of preference:
#   1) DSH_DIR=/path/to/deepseek-harness  -> source checkout (corepack pnpm dsh web)
#   2) a global `dsh` on PATH             -> `dsh web`   (npm i -g @deepseek-ai/dsh)
#   3) neither                            -> proxy starts, prints the dsh command
set -e
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
KEY_FILE="$ROOT/proxy/.key"
PORT="${PORT:-8788}"

if [ ! -f "$KEY_FILE" ] || [ ! -s "$KEY_FILE" ]; then
  echo "No key found at proxy/.key. Run: sh scripts/setup.sh"
  exit 1
fi

# Start the proxy in the background if it is not already listening.
if lsof -nP -iTCP:"$PORT" -sTCP:LISTEN >/dev/null 2>&1; then
  echo "Proxy already listening on port $PORT."
else
  AR_KEY="$(cat "$KEY_FILE")" PORT="$PORT" nohup node "$ROOT/proxy/proxy.mjs" > "$ROOT/proxy.log" 2>&1 &
  echo "Started proxy on http://127.0.0.1:$PORT (logs: proxy.log)"
fi

# Start DeepSeek Harness.
if [ -n "$DSH_DIR" ] && [ -d "$DSH_DIR" ]; then
  echo "Launching DeepSeek Harness from $DSH_DIR ..."
  cd "$DSH_DIR"
  [ -d "$DSH_DIR/.shim-bin" ] && PATH="$DSH_DIR/.shim-bin:$PATH"
  export PATH
  COREPACK_ENABLE_DOWNLOAD_PROMPT=0 corepack pnpm dsh web
elif command -v dsh >/dev/null 2>&1; then
  echo "Launching DeepSeek Harness (global dsh: $(command -v dsh)) ..."
  dsh web
else
  echo
  echo "Proxy is up. DeepSeek Harness is not installed. Install it with:"
  echo "  npm i -g @deepseek-ai/dsh"
  echo "then run:  dsh web"
  echo "Then open the http://127.0.0.1:3080/?token=... URL it prints."
fi
