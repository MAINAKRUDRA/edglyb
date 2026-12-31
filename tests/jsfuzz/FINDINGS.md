# Differential fuzzing of the compiled tier in the real browser

Compiler under test: origin/perf/wip-jit b4c0964, branch `fuzz` rebased onto it, full browser build
(Blood 0.0.21, Linux x64), reference node 24.22.1. Tooling: tests/jsfuzz (browser.mjs, programs.mjs).

## How to run

    BROWSER=/path/blood-browser node tests/jsfuzz/browser.mjs run START COUNT DIR JOBS   # resumes; touch DIR/STOP ends it
    node tests/jsfuzz/browser.mjs stats DIR
    BROWSER=... tests/jsfuzz/triage.sh DIR 3 55      # reduce, deduplicate, print
    BROWSER=... node tests/jsfuzz/browser.mjs check FILE
    BROWSER=... node tests/jsfuzz/coverage.mjs START COUNT   # what the tier did, by Blood.getJitStats

## Switches

- Early tier-up: nothing needed. Three calls or back edges compile a function (tier_ready), and every
  sampled program enters compiled code.
- Collections at exits: control word 26 does it, but only bench/js/baseline.blood sets it, and release_tier
  clears it. The browser has no switch.
- Recompilation: after retirement a function waits 65,536 events, so few small programs recompile.
- What the compiler's author should add: tests/jsfuzz/stress.patch, 12 lines. `fn stress() -> bool` on
  jsjit.RunGenerated (false in Off), true for BLOOD_JS_JIT=stress in pkg/app/main.blood; in tier_dispatch
  collect at the first 6 exits and every 61st when it is on, retire after 12 misses rather than 64, and
  wait 40 events rather than 65,539 before compiling again. With it a program compiles 219 functions and
  retires 217, against 6 and 4 (Blood.getJitStats, 80 programs). It costs the ordinary modes nothing
  measurable: instructions:u for 200,000 property reads, interpreter 74.0M without and 73.4M with it,
  tier 24.51M and 24.52M.

## Would it notice a bug? Planted defects

A binary built with tests/jsfuzz/defects.patch drops one guard at a time (BLOOD_JS_JIT=defectN);
tests/jsfuzz/defects.sh counts the programs that notice. Control (0): none of 1,400.

| N | Guard dropped | Programs that noticed |
|---:|---|---|
| 1 | int32 overflow of + and - | 6 of 400 |
| 2 | -0 from multiplication | 3 of 400 |
| 3 | int32 overflow of ++ and -- | 1 of 1,500 |
| 4 | prototype epoch | 3 of 1,500 |
| 5 | array hole | 3 of 150 |
| 6 | uninitialized captured binding | 0 of 1,500, then 5 of 50 with the `early` kind |
| 7 | older pending handler after END_TRY | 0 of 1,500, then 52 of 1,000 with the `nested` kind |
| 8 | descriptor of a retired callee | none; equivalent, the call stub also checks the target |
| 9 | order of the two pending handlers | 41 of 400 |
| 10 | missing argument | 42 of 400 |
| 11 | NaN in comparisons | 84 of 400 |
| 12 | negative remainder | 3 of 400 |
| 13 | watched object in a shape transition | none of 3,000, and not provoked by hand either |

6 and 7 were blind spots of the first 200,000 programs; the kinds early, nested and chain were added for
them and run separately. 13 is still open: either another guard covers it or the pattern is missing.

## Findings: compiled tier against interpreter

None in 360,322 programs per mode, 69,610 of them also under stress. 36 hand-written probes
(tests/jsfuzz/cases/probes) and 8 runaway loops (the script deadline holds) are equal too. Not counted as a bug: seed 10015722 ends with "Page memory limit
exceeded" only with the tier on. The program sits on the limit (E1 below) and the tier's per-page tables
take about 2% more memory (776 MB against 759 MB at 170,000 evals), so it crosses first. Seed 51017251
differs only under stress: a forced collection notices the heap limit while a string is at its largest.

C1 of the older report (text of `new 0`) no longer differs: 14 kinds of non-constructor and 8 kinds of
non-callable give the same name, message and stack in both modes.

## Findings: interpreter against node

### E1. Code from eval and new Function is never released

    let z=1; for (let i=0;i<220000;i++) eval('z'); 'v'

interpreter: RangeError: Page memory limit exceeded / tier: the same / node: "v" (51 MB)
About 4.3 KB stays per evaluation: 245 MB after 50,000 and 458 MB after 100,000. The same with
(0,eval)('1') and new Function('return 1'). eval('1') that reads no binding is cached and stays at 34 MB.

## Differences that are not Blood's

- Object.freeze on a typed array with elements: both throw TypeError, but node has already made named
  properties non-writable. The specification visits element 0 first, so Blood is right.
- Object.defineProperty(globalThis, "x", {}) inside a node vm context loses the value. Every node
  difference is therefore confirmed in a fresh process as an ordinary script.
- Programs that swallow a stack overflow depend on its depth; they are recognized by running node again on
  half the stack, and compared only between the two Blood modes.
