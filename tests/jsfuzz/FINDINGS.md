# Differential fuzzing of the compiled tier in the real browser

## Now: perf/js-tiers d8f3d3c

**Running unattended** since 31 December, 22:15 UTC: ~/fuzz-runs/d8f3d3c/c, started by

    tests/jsfuzz/campaign.sh ~/builds/blood-browser-d8f3d3c ~/fuzz-runs/d8f3d3c/c 500000000

- eval/: six workers. Every program runs under BLOOD_JS_JIT=0, under baseline with BLOOD_JS_TIER empty, `exit=0`
  and `heat=1 exit=0`, and in node (every third program that needs a page: Chrome).
- pages/: one worker. Loads, reloads, history, popups and isolated worlds over CDP, the three settings in turn.
- It uses its own copy of the tools (c/tools), so the checkout may be rebased. The same command resumes it;
  `touch c/eval/STOP c/pages/STOP` ends it. Do not start it twice.
- Look: `node tests/jsfuzz/browser.mjs stats DIR/eval`, `cat DIR/pages/stats-*.json`; reduce:
  `BROWSER=~/builds/blood-browser-d8f3d3c tests/jsfuzz/triage.sh DIR/eval 3 55` (KIND=compiler for the tier only).
  Statistics call a difference `compiler-notes` when only a message, stack or depth differs, as with C2.
- Expected again: C2, C3 (as a timeout or a heap limit), and the text of built-ins with symbol names (not a bug).

**Build wanted**, on the evaluator: branch `fuzz-testing` in ~/blood-browser, commit aa9e606, one commit on d8f3d3c
(the same as tests/jsfuzz/testing.patch). The browser, and jsprobe (`blood build jsprobe.main`). It adds gc=N,
arena=N and defect=N to BLOOD_JS_TIER, all off by default. Scoped `blood check pkg/engine/js pkg/jsjit` passes;
it has not been built.

### C3. Compiled + makes a rope of any two strings, however short. Open

    (()=>{let s="x";for(let i=0;i<28;i++)s+=s;return s.charCodeAt(9)+" "+s.length})()

| interpreter | baseline | exit=0 | heat=1 exit=0 | node |
|---|---|---|---|---|
| "120 268435456" | RangeError: JavaScript heap limit exceeded | the same RangeError | the same RangeError | "120 268435456" |

    (()=>{let s="x";for(let i=0;i<24;i++)s+=s;let t=0;for(let i=0;i<40;i++){const q=s+i;t+=q.charCodeAt(3)}return t})()

| interpreter | baseline | exit=0 | heat=1 exit=0 | node |
|---|---|---|---|---|
| 4800 in 0.14 s | 4800 in 1.8 s | 4800 in 1.7 s | RangeError: Script execution timed out | 4800 |

Doubling to 2^28 first (C3c) runs 12 to 14 s in baseline and exit=0, far past the 5 s script deadline.
By reading: the interpreter joins short strings and makes ropes of long ones only; plus_routine in baseline.blood
has no minimum length, so n doublings leave a rope with 2^n leaves, which each flattening walks without looking
at the clock. Adding one character at a time (700,000 of them) is not affected. Found by a campaign worker that
stood still for four minutes. Cases: cases/compiler/C3*.js.

### C2. `return f.call(...)` in a strict function is compiled as a tail call. Open

    (()=>{"use strict";let n=0;function f(){n++;return f.call(null)}try{f()}catch(e){}n=0;try{f()}catch(e){}return n})()

| interpreter | baseline | exit=0 | heat=1 exit=0 |
|---:|---:|---:|---:|
| 15998 | 15998 | 31993 | 31993 |

How deep a recursion goes doubles, and the caller is missing from stacks in every setting, the default too:

    (()=>{"use strict";function g(){throw new Error("x")}function f(n){return g.call(null,n)}let s="";for(let i=0;i<9;i++)try{f(3)}catch(e){s=e.stack}return s})()

interpreter "Error: x at g at f at eval" / all three tier settings "Error: x at g at eval" / node as the interpreter.
Cause, by reading: Lower.call_site (baseline.blood:2060) computes the tail mode once and also uses it where it
expands Function.prototype.call; the interpreter's forward_call never slides. Found by seed 411000097.
Cases: tests/jsfuzz/cases/compiler/C2-call-as-tail-call.js and C2b-stack.js.

### Hazard H1, by reading, not reproduced: a dead constructor's cell in the lookup table

LOOK_INSTANCE entries are keyed by the cell index of the constructor and guarded by its shape's epoch only. When
the constructor is collected and another function takes its cell, the epoch has not moved, so the entry would
answer for the new one (also when that has its own Symbol.hasInstance). Five probes with dying constructors
(cases/probes/inst-*.js; WeakRefs confirm 360 of 360 died) never hit a reused cell in time. The comment in
lookup.blood argues this for the keys of absent properties, not for constructors. The stress build will show it.

### Checked and equal in all three settings

Numeric strings as keys, for-in over elements and changes during the walk, more pairs of shape and key than the
table holds, 7,000 nested handlers, switch on doubles, ToInt32 of large doubles, built-ins on edge values,
resets of the 32 MB arena under suspended callers, and the script deadline in eight runaway loops.

## Earlier: b4c0964 and 217dcc0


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

## Correction to the first report

The `web` kind of the first 360,322 programs declared `class Far` inside an iframe's eval, where it does not
become a global, so each of those programs ended at that line in every mode. The 11,826 programs without a
node reference therefore said almost nothing about realms. Fixed; programs that end early are now counted
by kind (`ended` in the statistics), and programs that need a page are compared with Chrome.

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

### E2. Reflect.construct and class extends lose the new target when the constructor is another window's

    let f=document.createElement('iframe');document.body.append(f);let K=f.contentWindow.eval('(function(){})');
    class B extends K{} Object.getPrototypeOf(new B)===B.prototype

interpreter: false / tier: false / Chrome 151: true
pkg/engine/web/html_proxy.blood:332 answers the bridge's construct trap with rt.construct(obj, args), which
has no new target. tests/jsfuzz/cases/engine/E2-new-target-other-window.js lists nine combinations.

### E4. instanceof with a bound function ignores the target's Symbol.hasInstance for primitives

    function Q(){} Object.setPrototypeOf(Q,{[Symbol.hasInstance](){return true},__proto__:Function.prototype}); 5 instanceof Function.prototype.bind.call(Q)

interpreter: false / tier: false / node: true. Objects on the left are right. OrdinaryHasInstance unwraps a bound
function before it looks at the left side. cases/engine/E4-instanceof-bound.js.

### E3. The window of a removed frame goes blank

    let f=document.createElement('iframe');document.body.append(f);let w=f.contentWindow;
    f.onload=()=>{f.remove();typeof w.z}; f.srcdoc='<script>var z=1</'+'script>'

interpreter: "undefined" / tier: "undefined" / Chrome 151: "number"
Only after the frame has navigated. cases/engine/E3-removed-frame.js.

## Differences that are not Blood's

- for-in through a Proxy in the prototype chain: Blood goes on to the objects behind it, V8 stops. The
  specification leaves chains with exotic objects to the engine.
- Object.freeze on a typed array with elements: both throw TypeError, but node has already made named
  properties non-writable. The specification visits element 0 first, so Blood is right.
- Object.defineProperty(globalThis, "x", {}) inside a node vm context loses the value. Every node
  difference is therefore confirmed in a fresh process as an ordinary script.
- Programs that swallow a stack overflow depend on its depth; they are recognized by running node again on
  half the stack, and compared only between the two Blood modes.

## Runs on 217dcc0 (previous trunk)

116,735 programs through eval (seed-chosen BLOOD_JS_TIER), 4,075 without Chrome, about 1,650 page scenarios with
isolated worlds, popups, reloads and history, and 108 + 93 + 8 probe runs: no tier difference. 74 to 624 MB of
code went through the 32 MB arena in the two filling probes. Of the planted defects, addresses kept after a reset
were noticed in 100 of 300 programs, and after another heap's reset in 11 of 300. Realm mix-ups in the call and
return stubs cannot be reached from a page (frames are separate heaps, ShadowRealm wraps functions, worlds cannot
exchange them); tests/jsfuzz/direct.mjs reaches them in the test262 host and still needs a build of jsprobe.
