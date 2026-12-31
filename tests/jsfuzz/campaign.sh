#!/bin/bash
# The unattended campaign: campaign.sh BINARY DIR [START]. Starting it again
# resumes; touch DIR/eval/STOP DIR/pages/STOP ends it.
here=$(cd "$(dirname "$0")" && pwd); mkdir -p "$2/eval" "$2/pages"; rm -f "$2/eval/STOP" "$2/pages/STOP"
export BROWSER=$1 CHROME=${CHROME-/usr/bin/google-chrome} SETTINGS=';exit=0;heat=1 exit=0' TIERS=';exit=0;heat=1 exit=0'
s=${3:-400000000}
nohup node "$here/browser.mjs" run "$s" 5000000 "$2/eval" "${EVAL_JOBS:-6}" >>"$2/eval.log" 2>&1 </dev/null &
nohup node "$here/pages.mjs" "$s" 2000000 "$2/pages" "${PAGE_JOBS:-1}" >>"$2/pages.log" 2>&1 </dev/null &
