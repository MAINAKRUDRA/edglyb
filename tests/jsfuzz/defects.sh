#!/bin/bash
# Would the fuzzer notice? BROWSER is the ordinary build, TIERED one built with
# defects.patch, whose BLOOD_JS_JIT=defectN compiles with one guard missing:
# 1 add overflow, 2 multiply -0, 3 ++ overflow, 4 prototype epoch, 5 array hole,
# 6 uninitialized binding, 7 outer handler lost, 8 retired callee still published,
# 9 handlers published in the wrong order, 10 missing argument, 11 NaN compare,
# 12 negative remainder, 13 watched object. 0 is the control.
#   defects.sh START COUNT DIR [DEFECTS...]
here=$(dirname "$0"); start=$1 count=$2 out=$3; shift 3
for d in ${@:-0 1 2 3 4 5 6 7 8 9 10 11 12 13}; do
  MODE=defect$d node "$here/browser.mjs" run "$start" "$count" "$out/$d" ${JOBS:-6} >/dev/null
  echo "defect $d: $(node "$here/browser.mjs" stats "$out/$d" | grep results)"
done
