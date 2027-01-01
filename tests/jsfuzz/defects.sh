#!/bin/bash
# Would the fuzzer notice? BROWSER is the ordinary build, TIERED one built with
# testing.patch, which leaves out one guard for "defect=N" in BLOOD_JS_TIER:
#  1 add overflow, 2 multiply -0, 3 ++ overflow, 4 prototype epoch, 5 array hole,
#  (2 to 7 and 10 to 13 were for the lowering before d8f3d3c)
#  31 prototype hit in an inline cache without its epoch, 32 the same for an added
#  property, 33 for a getter, 34 lookup table read, 35 table add, 36 table
#  instanceof, 37 table for-in, 38 watched object in a table add, 40 >>> above int32,
#  6 uninitialized binding, 7 outer handler lost, 9 handlers in the wrong order,
#  10 missing argument, 11 NaN compare, 12 negative remainder, 13 watched object,
#  22 native return into another realm, 23 native call into another realm,
#  24 own addresses kept after an arena reset, 25 addresses kept when another heap
#  reset the arena, 26 entry while another realm is current, 27 entry
#  without comparing the generation, 29 a built-in text hands its native whatever lies
#  before the arguments (C5). 0 is the control.
#   defects.sh START COUNT DIR [DEFECTS...]
export WEIGHTS=${WEIGHTS-'{"lookup":40,"ropes":25,"sets":25,"instance":20,"convert":25,"cases":20,"forms":25,"handlers":18,"nested":15,"chain":15,"later":15,"getters":15,"adds":15,"callbacks":30,"sorts":10}'}
here=$(dirname "$0"); start=$1 count=$2 out=$3; shift 3
for d in ${@:-0 1 9 24 25 27 29 31 32 33 34 35 36 37 38 40}; do
  export SETTINGS=seed TIERS="defect=$d heat=3;defect=$d heat=1 exit=0;defect=$d heat=1 exit=100000 saves=0 window=6 trials=1000000 cooldown=1 arena=40;defect=$d heat=1 arena=9"
  node "$here/browser.mjs" run "$start" "$count" "$out/$d" ${JOBS:-4} >/dev/null
  echo "defect $d: $(node "$here/browser.mjs" stats "$out/$d" | grep results)"
done
