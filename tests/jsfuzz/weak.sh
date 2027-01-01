#!/bin/bash
# The campaign on what a collection keeps, for a change of the collector or the interpreter's loop:
#   weak.sh NEW TESTING PROBE MAIN BASEPROBE DIR [START]      weak.sh stop DIR
# NEW plain build; TESTING and PROBE with testing.patch; MAIN and BASEPROBE have the collector to compare with.
# Without testing builds give "" for both.
if [ "$1" = stop ]; then touch "$2"/{probe,weak,stress,worlds,loop,tier}/STOP; exit; fi
new=$1 testing=$2 probe=$3 main=$4 base=$5 out=$6 s=${7:-1}; src=$(cd "$(dirname "$0")" && pwd)
mkdir -p "$out"/{probe,weak,stress,worlds,loop,tier,tools/cdp}; rm -f "$out"/*/STOP
[ -d "$out/tools/jsfuzz" ] || { cp -r "$src" "$out/tools/jsfuzz"; cp "$src/../cdp/package.json" "$out/tools/cdp/"; ln -s "$src/../cdp/node_modules" "$out/tools/cdp/node_modules"; }
t=$out/tools/jsfuzz
bg() { nohup "$@" >>"$out/log" 2>&1 </dev/null & }
late='trials=1000000 cooldown=1'
[ -n "$probe" ] && PROBE=$probe BASEPROBE=$base bg node "$t/weak.mjs" probe "$s" 100000000 "$out/probe" 1
BROWSER=$new BASE=$main bg node "$t/weak.mjs" run "$((s + 1000000000))" 10000000 "$out/weak" 2
[ -n "$testing" ] && BROWSER=$testing TIERS="gc=1 heat=1 exit=0;gc=7 heat=1 exit=0;gc=3 heat=1 exit=100000 saves=0 window=6 $late arena=14;gc=13 heat=2" bg node "$t/weak.mjs" run "$((s + 1100000000))" 10000000 "$out/stress" 1
BROWSER=$new BASE=$main bg node "$t/worlds.mjs" "$((s + 1200000000))" 10000000 "$out/worlds" 1
w='{"lookup":30,"ropes":30,"sets":40,"instance":20,"convert":40,"forms":30,"handlers":25,"chain":20,"later":20,"getters":20,"adds":25,"callbacks":40,"sorts":30,"walks":20,"promises":25,"asyncgen":18,"delegate":25,"privates":25,"proxies":30,"through":30,"apps":40,"syntax":40,"bytes":15,"matches":15,"shorts":40,"ends":30,"lengths":40,"dying":15}'
# The interpreter alone, against that of MAIN.
# Its loop has a window of 256 registers: wide frames, calls, arguments and arithmetic count for more.
WEIGHTS=${w%\}},'"wide":40,"calls":30,"methods":25,"closures":25,"args":25,"numeric":30,"unwind":20,"shapes":20,"long":1}' BROWSER=$main TIERED=$new MODE=0 SETTINGS='heat=64' bg node "$t/browser.mjs" run "$((s + 2000000000))" 5000000 "$out/loop" 2
WEIGHTS=$w BROWSER=$new SETTINGS=';exit=0;heat=1 exit=0' bg node "$t/browser.mjs" run "$((s + 2100000000))" 5000000 "$out/tier" 1
