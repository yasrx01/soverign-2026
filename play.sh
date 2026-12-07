#!/usr/bin/env bash
cd "$(dirname "$0")"
PORT="${1:-8080}"
(sleep 1; xdg-open "http://localhost:$PORT" >/dev/null 2>&1) &
exec python3 -m http.server "$PORT"
