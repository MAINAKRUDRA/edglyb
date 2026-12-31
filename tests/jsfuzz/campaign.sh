#!/bin/bash
# The unattended campaign: campaign.sh BINARY DIR [START]. Starting it again
# resumes; touch DIR/eval/STOP DIR/pages/STOP ends it.
# It runs from its own copy of these tools, so the checkout may change.
src=$(cd "$(dirname "$0")" && pwd); mkdir -p "$2/eval" "$2/pages" "$2/tools/cdp"
if [ ! -d "$2/tools/jsfuzz" ]; then
  cp -r "$src" "$2/tools/jsfuzz"; cp "$src/../cdp/package.json" "$2/tools/cdp/"; ln -s "$src/../cdp/node_modules" "$2/tools/cdp/node_modules"
fi
here=$2/tools/jsfuzz; rm -f "$2/eval/STOP" "$2/pages/STOP"
export BROWSER=$1 CHROME=${CHROME-/usr/bin/google-chrome} SETTINGS=';exit=0;heat=1 exit=0' TIERS=';exit=0;heat=1 exit=0'
export WEIGHTS=${WEIGHTS-'{"lookup":40,"ropes":25,"sets":25,"instance":20,"convert":25,"cases":20,"forms":25,"handlers":18,"nested":15,"chain":15,"later":15}'}
s=${3:-400000000}
nohup node "$here/browser.mjs" run "$s" 5000000 "$2/eval" "${EVAL_JOBS:-6}" >>"$2/eval.log" 2>&1 </dev/null &
nohup node "$here/pages.mjs" "$s" 2000000 "$2/pages" "${PAGE_JOBS:-1}" >>"$2/pages.log" 2>&1 </dev/null &
