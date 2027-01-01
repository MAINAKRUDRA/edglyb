#!/bin/bash
# The unattended campaign: campaign.sh BINARY DIR [START]. Starting it again
# with the same DIR resumes it; campaign.sh stop DIR ends it.
#   TESTING=browser built with testing.patch   adds DIR/stress: collections at
#           exits, early arena resets, constant retirement, one setting by seed
#   PROBE=jsprobe built with testing.patch     adds DIR/direct: functions passed
#           directly between realms, many runtimes on one arena
# It runs from its own copy of these tools, so the checkout may change.
if [ "$1" = stop ]; then touch "$2"/{eval,pages,stress,direct}/STOP 2>/dev/null; exit; fi
src=$(cd "$(dirname "$0")" && pwd)
if pgrep -f "$2/tools/jsfuzz/browser.mjs run" >/dev/null; then echo "$2 is still running" >&2; exit 1; fi
mkdir -p "$2"/{eval,pages,stress,direct} "$2/tools/cdp"; rm -f "$2"/{eval,pages,stress,direct}/STOP
if [ ! -d "$2/tools/jsfuzz" ]; then
  cp -r "$src" "$2/tools/jsfuzz"; cp "$src/../cdp/package.json" "$2/tools/cdp/"; ln -s "$src/../cdp/node_modules" "$2/tools/cdp/node_modules"
fi
here=$2/tools/jsfuzz s=${3:-400000000}
export BROWSER=$1 CHROME=${CHROME-/usr/bin/google-chrome}
export WEIGHTS=${WEIGHTS-'{"lookup":40,"ropes":25,"sets":25,"instance":20,"convert":25,"cases":20,"forms":25,"handlers":18,"nested":15,"chain":15,"later":15,"getters":18,"adds":18,"callbacks":45,"sorts":25,"walks":12,"promises":25,"asyncgen":18,"delegate":18,"privates":25,"proxies":25,"through":25,"apps":40,"syntax":20,"bytes":12,"matches":12,"shorts":40,"reenter":20,"ends":40,"dying":20,"lengths":30}'}
plain=';exit=0;heat=1 exit=0'
# poison=1: the launcher puts words that are no addresses above its arguments, so what reads past them faults.
harsh='gc=61 heat=1 exit=0 poison=1;arena=9 heat=1 exit=100000 saves=0 window=6 trials=1000000 cooldown=1;arena=14 heat=2 exit=0;gc=97 arena=14 heat=1 exit=100000 saves=0 window=6 trials=1000000 cooldown=1 poison=1;gc=61 heat=2 window=1 exit=2000 trials=3 cooldown=40;arena=40 heat=1 exit=0 poison=1;gc=31 arena=12 heat=1;gc=61 exit=0;poison=1 exit=0;poison=1 heat=1 exit=0;poison=1;defect=127 arena=9 heat=1;defect=127 arena=14 heat=1 exit=100000 saves=0 window=6 trials=1000000 cooldown=1'
SETTINGS=$plain nohup node "$here/browser.mjs" run "$s" 5000000 "$2/eval" "${EVAL_JOBS:-3}" >>"$2/eval.log" 2>&1 </dev/null &
TIERS=$plain nohup node "$here/pages.mjs" "$s" 2000000 "$2/pages" 1 >>"$2/pages.log" 2>&1 </dev/null &
# Deep recursion with a collection at every other exit takes too long to be of use.
[ -n "$TESTING" ] && TIERED=$TESTING SETTINGS=seed TIERS=$harsh WEIGHTS=${WEIGHTS%\}},'"depth":0,"handlers":4,"long":0}' \
  nohup node "$here/browser.mjs" run "$((s + 50000000))" 5000000 "$2/stress" "${STRESS_JOBS:-3}" >>"$2/stress.log" 2>&1 </dev/null &
[ -n "$PROBE" ] && env -u WEIGHTS PROBE=$PROBE nohup node "$here/direct.mjs" "$((s / 64))" 40000000 "$2/direct" 1 >>"$2/direct.log" 2>&1 </dev/null &
true
