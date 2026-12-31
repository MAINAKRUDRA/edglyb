#!/bin/bash
# Would the fuzzer notice? BROWSER is the ordinary build, TIERED one built with
# testing.patch, which leaves out one guard for "defect=N" in BLOOD_JS_TIER:
#  1 add overflow, 2 multiply -0, 3 ++ overflow, 4 prototype epoch, 5 array hole,
#  6 uninitialized binding, 7 outer handler lost, 9 handlers in the wrong order,
#  10 missing argument, 11 NaN compare, 12 negative remainder, 13 watched object,
#  22 native return into another realm, 23 native call into another realm,
#  24 own addresses kept after an arena reset, 25 addresses kept when another heap
#  reset the arena, 26 entry while another realm is current. 0 is the control.
#   defects.sh START COUNT DIR [DEFECTS...]
here=$(dirname "$0"); start=$1 count=$2 out=$3; shift 3
for d in ${@:-0 1 2 3 4 5 6 7 9 10 11 12 13 22 23 24 25 26}; do
  export SETTINGS=seed TIERS="defect=$d;defect=$d heat=1 exit=0;defect=$d heat=1 window=4 exit=1000 trials=1000000 arena=40;defect=$d heat=1 arena=9"
  node "$here/browser.mjs" run "$start" "$count" "$out/$d" ${JOBS:-6} >/dev/null
  echo "defect $d: $(node "$here/browser.mjs" stats "$out/$d" | grep results)"
done
