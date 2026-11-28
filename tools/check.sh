#!/bin/bash
# Page checks in headless Chrome. Usage:
#   tools/check.sh                 interaction test at 1700 and 500 px wide
#   tools/check.sh shot '#hash'    screenshots: wide.png, and phone.png (390 px at 2x)
# Output goes to $TMPDIR/splits-check.
set -euo pipefail
cd "$(dirname "$0")/.."
CHROME="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
OUT="${TMPDIR:-/tmp}/splits-check"; mkdir -p "$OUT"
./build.sh >/dev/null
run() { "$CHROME" --headless=new --disable-gpu --hide-scrollbars "$@" 2>/dev/null; }

if [ "${1:-}" = shot ]; then
  hash="${2:-}"
  run --window-size=1700,2600 --screenshot="$OUT/wide.png" "file://$PWD/index_standalone.html$hash" >/dev/null
  echo "<!doctype html><body style='margin:0;background:#888'><iframe src='file://$PWD/index_standalone.html$hash' style='width:390px;height:6000px;border:0;display:block'></iframe>" > "$OUT/phone.html"
  run --window-size=390,6000 --force-device-scale-factor=2 --screenshot="$OUT/phone.png" "file://$OUT/phone.html" >/dev/null
  echo "$OUT/wide.png"; echo "$OUT/phone.png"
  exit
fi

# The tail script clicks presets, solver buttons and controls, drags a handle,
# and writes one result per step to the page title. ERR or EXC means a failure.
cat index_standalone.html tools/interaction_tail.html > "$OUT/t.html"
for w in 1700 500; do
  title=$(run --window-size=$w,1200 --virtual-time-budget=3000 --dump-dom "file://$OUT/t.html" | grep -o '<title>[^<]*' | head -1 | sed 's/<title>//')
  echo "== $w px"; echo "$title" | sed 's/ | /\n/g'
  case "$title" in *ERR*|*EXC*|"") echo "FAIL at $w px"; exit 1;; esac
done
echo ok
