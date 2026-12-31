# Differential fuzzing of the compiled tier in the real browser

## Now: perf/js-tiers cf816c4, new driver and retirement rule

**Running unattended** since 31 December, 23:26 UTC: ~/fuzz-runs/cf816c4/a, started by

    TESTING=~/builds/blood-browser-cf816c4 EVAL_JOBS=4 STRESS_JOBS=2 tests/jsfuzz/campaign.sh \
      ~/builds/blood-browser-cf816c4 ~/fuzz-runs/cf816c4/a 1000000000

eval (4 workers): default, `exit=0`, `heat=1 exit=0`. stress (2): one of eight settings with constant or frequent
retirement; until the testing build is there it runs the plain binary, which ignores gc= and arena=. pages (1).
The campaigns 45fbf03/a and d8f3d3c/d are stopped; `campaign.sh` with their directory resumes them.

**Build wanted:** branch `fuzz-testing`, commit 50e9be6, one commit on cf816c4: browser and jsprobe. gc=N now switches on the
driver's own collections at exits (the first 200 of a heap, then every Nth). New planted defect 27: entry without comparing
the generation. When it is there: `campaign.sh stop DIR`, then a new directory with TESTING= and PROBE= set to it.

**The trunk's own check fails:** `blood check pkg/engine/js` refuses js.Willing in selfhost_tests.blood:13, whose
`enter` still has the two parameters (metadata, targets) the new driver dropped. The application is not affected.

### C6. A page with a few hundred functions crashes. Open, serious

    (()=>{function hot(a){let s=0;for(let i=0;i<9;i++)s+=a;return s}let t=0;for(let i=0;i<200;i++)t=hot(1);const f=[];for(let i=0;i<400;i++)f.push(new Function("h","return h("+i+")"));for(const g of f)t+=g(hot);return t})()

| interpreter | baseline | exit=0 | heat=1 exit=0 | 45fbf03 |
|---|---|---|---|---|
| 718209 | process ends | process ends | 718209 | right |

blood trap: bounds_check in engine:js.tier_calls at tier_driver.blood:598: index ... out of bounds
By reading: tier_dispatch asks tier_calls about the caller below the function it enters (line 444). The table of descriptors
grows only when a function is compiled (tier_room), so a caller that never was, with a number past its end, reads outside.
tier_callable, just above, does compare with TW_FUNCS. `heat=1` hides it, as every caller is compiled first.
Found by seed 1000004298. Cases: cases/compiler/C6-many-functions-crash.js and C6b-found.js.

### Still there on cf816c4

C2, C3 and C5 in all three settings; at heat 64 the cases need more repetitions than they have (C5 with 200 of them: "sorted 1,2,3"
by default). C4 is steady now: 5333 every time where the interpreter stops at 320. Apart from C2 to C6 the campaign has found
nothing in its first 13,000 programs, and 230 of 236 probe runs were equal; the other six ran out of time in a setting
that gives a function up at every exit, since made milder.

## Before: perf/js-tiers 45fbf03, built-ins as bytecode

**Stopped**, ran from 23:06 to 23:25 UTC: ~/fuzz-runs/45fbf03/a, four eval workers and one page worker,
three tier settings each, started by

    EVAL_JOBS=4 tests/jsfuzz/campaign.sh ~/builds/blood-browser-45fbf03 ~/fuzz-runs/45fbf03/a 900000000

It has three new kinds (callbacks, sorts, walks) with a third of the weight. ~/fuzz-runs/d8f3d3c/d is stopped too. `~/fuzz-runs/look.sh DIR` prints what either has done and found. 

### C5. A method called without a receiver works on an object left in the caller's frame. Open, serious

    (()=>{const sort=[].sort,keep=[3,1,2];function use(a){return a.length}function run(){use(keep);try{sort();return "sorted"}catch(e){return e.name}}let r;for(let i=0;i<9;i++)r=run();return r+" "+keep.join()})()

| interpreter | baseline | exit=0 | heat=1 exit=0 | node |
|---|---|---|---|---|
| TypeError 3,1,2 | sorted 1,2,3 | sorted 1,2,3 | sorted 1,2,3 | TypeError 3,1,2 |

`sort` has no receiver, yet the array of an unrelated earlier call gets sorted. d8f3d3c is right.
By reading: selfhost_native (selfhost.blood) hands the call to the native with its arguments at frame.args, and the
native reads the receiver from the slot before them. Compiled code passes the undefined of a BARE_CALL in a register and never
writes that slot. It takes a compiled caller, a method already turned into bytecode, and a call the text
gives back: no callback, a native, bound, async or Proxy one, or a sort below 32 elements. `m.call(undefined, f)` is
right. A bound callback is shown the foreign elements: C5b. Found by seeds 800000583, 800000612 and 810000646.
Cases: cases/compiler/C5-detached-method.js, C5b-detached-callback.js.

### C4. Recursion through a callback ends at another depth, and not always the same. To decide

    cases/compiler/C4-depth-through-callbacks.js: a function that calls itself through a.map, a.forEach and so on

interpreter: RangeError at depth 320 every time / tier: 320, 619 or 5333, changing from call to call in one program as
methods and callbacks become compiled / node: several thousand. No wrong value otherwise. It follows from the
design (a frame in place of a native entry), but a page can see it. Statistics call such programs `compiler-depth`,
or `compiler-notes` when only the recorded depth differs.

### Checked and equal in all three settings

Names, lengths, property lists, [native code], `new`, caller and arguments of all 16 methods before and after they
change; stacks when the first, second or last callback throws, at 3, 40 and 70 elements; `caller` inside callbacks;
12 sorts of callback (undefined, class, async, generator, bound, native, Proxy ...) on 8 methods; sorts with 11
comparators at 2 to 1,000 elements with the same number of comparisons; sorts whose comparator is given up half way;
callbacks and methods of another window; lengths, holes, getters and prototypes changed during a loop. Then about
1,500 generated programs in the default settings, and 1,196 under constant retirement, with nothing but C4 and C5.

## Before: perf/js-tiers d8f3d3c

**Stopped** at 23:25 UTC, ran since 22:51, all in ~/fuzz-runs/d8f3d3c/d, started by

    TESTING=~/builds/blood-browser-aa9e606-testing PROBE=~/builds/jsprobe-aa9e606-testing \
      tests/jsfuzz/campaign.sh ~/builds/blood-browser-d8f3d3c ~/fuzz-runs/d8f3d3c/d 700000000

| Part | Binary | What | Workers |
|---|---|---|---:|
| eval | blood-browser-d8f3d3c | interpreter, then default, `exit=0`, `heat=1 exit=0`; node, or Chrome for a third of the page programs | 3 |
| stress | blood-browser-aa9e606-testing | interpreter of d8f3d3c, then one of eight settings with gc=, arena= and constant retirement, by seed | 3 |
| pages | blood-browser-d8f3d3c | loads, reloads, history, popups, isolated worlds over CDP; the three settings in turn | 1 |
| direct | jsprobe-aa9e606-testing | functions passed directly between realms, 40 runtimes on one arena, ten settings; node | 1 |

- `~/fuzz-runs/look.sh DIR` prints counts and every difference with its seed and setting.
- `tests/jsfuzz/campaign.sh stop DIR` ends it; the start command resumes it and refuses to run twice.
- It uses its own copy of the tools (DIR/tools), so the checkout may be rebased.
- Reduce: `BROWSER=... tests/jsfuzz/triage.sh DIR/eval 3 55`; for stress add `TIERED=` the testing build and
  `SETTINGS=seed TIERS=` the setting printed.
- Until they are fixed C2 (`compiler-notes`) and C3 (heap limit or timeout in the tier only) will come again.
- Finished: d8f3d3c/a, b and c, about 125,000 programs. c alone 93,900 with C2 once and C3 once, nothing else.

Two timeouts of the setting arena=3 (seeds 750002002 and 750002442) are only slow: they end right after 17 and 8 s.

### Planted defects in the rewritten lowering (aa9e606)

| N | Guard left out | Noticed at first | With the kinds added for it |
|---:|---|---:|---:|
| 0 | none, the control | 1 of 1,000, a timeout of the slowest setting | 0 of 1,000 |
| 1 | overflow of int32 + | 15 of 1,000 | |
| 9 | order of the waiting handlers | 165 of 1,000 | |
| 22 | realm check in the return stub | 0 from a page; 89 of 400 in `direct` | |
| 23 | realm check in the call stub | 0 from a page; 205 of 400 in `direct` | |
| 24 | own addresses forgotten at an arena reset | 317 of 1,000 | |
| 25 | addresses forgotten when another heap reset it | 9 of 1,000 | |
| 26 | entry only in the function's own realm | 0 of 400 in `direct`; it seems never to be needed | |
| 31 | epoch of a prototype hit in an inline cache | 9 of 1,000 | 12 of 300 (`getters`) |
| 32 | epoch of an added property, inline cache | 0 of 1,000 | 134 of 300 (`adds`) |
| 33 | epoch of an inlined getter | 0 of 1,000 | 46 of 400 (`getters`) |
| 34 | epoch in lookup table reads | 49 of 1,000 | |
| 35 | epoch in lookup table adds | 3 of 1,000 | |
| 36 | epoch in lookup table instanceof | 3 of 1,000 | |
| 37 | epoch in lookup table for-in | 4 of 1,000 | |
| 38 | watched object in a lookup table add | 0 of 1,000 | 120 of 300 (`adds`) |
| 40 | >>> above int32 | 1 of 1,000 | |

The control's one is subtracted from no row; 33 also had only that one. Defect 13 of the first study is the same
guard as 38, so that gap is closed. Campaigns a, b and c ran without `getters` and `adds`; d has them.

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
lookup.blood argues this for the keys of absent properties, not for constructors. With the testing build and a
collection at every exit (gc=1) four thousand short-lived constructors still give no wrong answer.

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

### E5. Array methods on another window's array make arrays of that window

    [].map.call(frame.contentWindow.Array.from([1]), x=>x) instanceof Array

interpreter: false / tier: false / Chrome 151: true. Also filter, slice, concat, flatMap and splice. ArraySpeciesCreate
ignores a constructor that is the Array of another realm. cases/engine/E5-species-other-window.js.

### E3. The window of a removed frame goes blank

    let f=document.createElement('iframe');document.body.append(f);let w=f.contentWindow;
    f.onload=()=>{f.remove();typeof w.z}; f.srcdoc='<script>var z=1</'+'script>'

interpreter: "undefined" / tier: "undefined" / Chrome 151: "number"
Only after the frame has navigated. cases/engine/E3-removed-frame.js. Related, without navigation: a handler on an element made by
the removed frame's document runs on click() in Blood and not in Chrome (seed 700007631, cases/engine/E3b-*.js).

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
