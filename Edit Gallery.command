#!/bin/zsh
set -eu
cd "${0:A:h}"
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
for bin in "$HOME"/.nvm/versions/node/v24.*/bin(Nn); do
  export PATH="$bin:$PATH"
done
for port in 8734 8735 8736 8737 8738; do
  url="http://127.0.0.1:$port/"
  if [[ "$(curl -fsS "${url}studio-version" 2>/dev/null || true)" == publish-v4 ]]; then
    open "$url"
    exit
  fi
  if ! curl -sS -o /dev/null "$url" 2>/dev/null; then
    export INK_PORT="$port"
    break
  fi
done
node studio/server.mjs &
studio_pid=$!
trap 'kill "$studio_pid" 2>/dev/null || true' EXIT
for attempt in {1..40}; do
  if curl -fsS "$url" 2>/dev/null | grep -q '墨光 Studio'; then
    open "$url"
    break
  fi
  sleep 0.25
done
echo 'Keep this window open while editing. Press Control-C to stop.'
wait "$studio_pid"
