# Differential fuzzing of the compiled tier in the real browser

## Now: two pull requests from main e620d27

### PR 1181, hit testing by an index, b12ede6: no wrong hit, one change it doesn't mention

hits.mjs makes a page and 8 to 17 steps, and asks after each step what is at about 100 points, before and after a forced layout: elementFromPoint,
elementsFromPoint and caretPositionFromPoint of the document, shadow roots and frames; between steps DOM.getNodeForLocation, mouse moves,
presses and wheels of DevTools with :hover, focus and selection, Playwright's click, visibility by IntersectionObserver, going back. Every
third page has up to 700 siblings in scrollers, turned and pinned boxes, and steps that only scroll, turn or restack.

10,400 pages with 129,964 steps against main, and no wrong hit:

- 1,110 of them, 13,820 steps, asked right after each change and then left two frames before the next: **0 differences**. This is how hits.mjs runs now.
- The 9,290 before had no such pause, and a page that depends on whether a frame came between two steps (content-visibility: auto, scrolling that is
  adjusted, focus on what was hidden, a transition on the real clock) can differ because b12ede6 is quicker. 64 pages did. 28 are the caret below. The
  other seeds of the two long runs were run again 6 or 7 times: both sides give the same answers, or the difference goes with stopped animations or the pause.
  Seed 100819 still differs 1 time in 6, in what is read right after going back, before the first frame.
- **The caret after a press beside text.** main takes the nearest text, also that of a closed `<details>`, which nobody sees; b12ede6 doesn't, and Chrome
  doesn't either. All 28 such pages are equal without details, and the 7,018 pages made without details have none. Better than main, but the commit
  (66e19f57) only says that it is faster. cases/pages/caret-in-closed-details.json.

Answers before and after a forced layout differ on as many pages with b12ede6 as with main (96 and 95 of 10,400): see "Old" below.

### PR 1182, frames that nobody hears, b2afbb1: as it says

frames.mjs makes scripts of 5 to 10 moments and compares what a page sees in which order, over 15 runs where it differs. 1,091 scripts, 4,377 runs, about
9,800 frames each on main and b2afbb1. Stamps never go back, no two frames
with callbacks share a tick, and no stamp is ahead of the clock. In two scripts a callback runs in the tick of a ResizeObserver or an
IntersectionObserver, on main and b2afbb1 alike.

11 scripts have another order. In those that hold (8 of 11), a callback comes a tick earlier and so before something that isn't a frame's: a
`resize` of DevTools, `selectionchange`, or the first `scroll` of a smooth scroll that began in the same task. In the others both orders are seen on main
too, or didn't come back in 22 runs. Of 6,470 callbacks 389 came more than 8 ms earlier than on main and 146 later; those of main waited 3.8 ms, those of b2afbb1 3.2.

One effect to know: a callback asked for after `resize` can run in the tick of that event, 21 of 25 times and never on main or in Chrome, when the
engine had just made a frame of its own. It isn't a second frame: DevTools' own task fires this `resize`. cases/pages/callback-after-resize.mjs.

### Old, on main as well

- A page hides a frame: elementFromPoint of the document in it answers from the layout before. cases/pages/hidden-frame-keeps-its-layout.html.
- Emulation.setDeviceMetricsOverride fires `resize` twice, Chrome once.
- On 167 first views 52 pages are like Chrome's at every point; 3.6% of 46,364 answers differ, and 42% of the 3,340 places of the caret.

## Before: programs at the edges of an instruction's numbers, on the trunk 7ebedb8

edges.mjs, 20,011 programs, each in main and in 7ebedb8 with the tier off, and in 7ebedb8 at defaults and with heat=1 exit=0. Every
difference comes from a method call whose window is at register 254 or 255, in functions with about 236 to 251 variables and temporaries.
cfc6445 has all of C9, C10 and C11 too.

### C10. A method with one argument gets an old one. Open, in the interpreter, since b19d707

    (0,eval)("(o=>{let "+Array.from({length:244},(_,i)=>"v"+i)+",r;for(let k=0;k<4;k++)r=o.m(k);return r})")({m(x){for(;0;);return x}})

main: 3. 7ebedb8, tier off or on: 0, and no error. An INVOKE with its window at 254 has its argument in register 256. hot_run writes it with
`regs[(window + 2) & 255] = regs[given & 255]`, to register 0, and the callee copies it from `rt.stack[args]`, register 256, which
still has the argument of an earlier call. Window 254 has to leave, or write to rt.stack. Register 0 is the completion value of a script:
after `7; var x = f()` at these sizes it is undefined (also for a call at window 255, that is C9's line for `this`).
cases/compiler/C10-argument-in-register-256.js.

### C11. `g.call(x, k)` in compiled code writes its result to another register. Open, in the tier, since 781fa66 at the latest

    f=(0,eval)("((g,k)=>{let "+Array.from({length:247},(_,i)=>"v"+i)+";return g.call(0,k)})");
    b=0;for(k=0;k<300;k++)b+=f(x=>{for(;0;);return x},k)!==k;b

main and the tier off: 0. At defaults: 145 of 300 wrong, and no error. call_site lets a window of 255 pass, and for Function.prototype.call it hands on
`window+1`: `c.transfer(0,window+1,d.a,argc-1,0)`. transfer packs that into 8 bits, `window | (dst<<8)`, and 256 runs into the
destination. It has to refuse 255 there. cases/compiler/C11-call-in-register-255.js.

### By family

The widths: a short instruction has three operands of 8 bits; where one doesn't fit, or for a jump, the wide form has three of 32. The right
operand of a binary operator is a register below 128, a small integer from 128 on (less than 128 in the short form), a constant with bit 30,
another register with bit 31. LOAD has a constant's number in 16 bits before it goes wide.

| family | widths | programs | differences |
| --- | --- | --- | --- |
| registers, 114 to 132, 236 to 266, 500 to 516, 1,012 to 1,026 variables in 8 kinds of functions | 8 bits; 7 for a right operand; the loop's 256 registers | 8,400 | 168, all with method calls |
| the same without method calls | | 4,074 | 0 |
| arguments to 65,540, by spread and in 18 ways of calling; parameters to 300 | count in 8 bits; spread makes a list | 3,020 | 0 |
| arguments and parameters written out to 65,540 | wide CALL; ARG with 8 bits, then wide | 420 | 0 |
| constants, names, sites, members, cases, parts, patterns, 42 kinds, to 4,098 | constants 16 bits, sites and closures 8, then wide; switch tables 32 | 1,623 | 0 |
| 37 of them from 65,534 to 65,540 | the same | 185 | 0 |
| jumps over up to 65,536 statements, about 131,000 instructions | 32 bits always; the tier refuses functions over 65,536 words | 312 | 0 |
| nesting to 300 | scope level 8 bits, 7 when written | 722 | 0 |
| handlers, 3 to 3,000 in one function | 32 bits | 186 | 0 |
| text, arrays, objects, to 4,294,967,296 | no operands | 1,069 | 0 |

A file for --script may have 1 MiB; 107 programs are larger and ran as the script of a page.

Main and 7ebedb8 both refuse a function with more than 384 nested expressions or statements, which is about 190 blocks or loops, when it is first
called ("Statement nesting limit"). So blocks and loops are tested to 190 only; functions, parentheses and arrays to 300. Node has no such limit at 300.

`forEach` on an array of 16,777,216 holes runs into the 5 s limit with the tier, and takes 3.3 s without it.

### C8b. C8 for a constructor without super()

The ReferenceError names where compiled code left last. Known, beside C8, in accept-known.txt and cases/known.txt.

## Before: the candidate t8, cfc64450, on the trunk 7ebedb8

Nothing that 7ebedb8 doesn't have. C9 is in both.

### C9. A call from a function with about 245 variables loses its receiver. Open, in the interpreter, since b19d707

    (0,eval)("(s=>{let "+Array.from({length:248},(_,i)=>"v"+i)+";return s.at(v0)})")("a")

main and 781fa66: "a". e082f91, 7ebedb8 and cfc6445 with the tier off: TypeError, Cannot convert null or undefined. `hot_run` sees 256
registers. A CALL whose window begins at register 255 has its receiver in register 256, which it reads as `regs[(b + 1) & 255]`, register 0
(pkg/engine/js/hot.blood, the arm of CALL). It has to leave at b == 255. A sloppy callee in script gets `window` for `this`, with no error, and
`regs[(window + 1) & 255] = this` and `window + 2` beside it write to registers 0 and 1. cases/compiler/C9-receiver-in-register-256.js.

### Point 1, short paths of DOM reads with several worlds: no difference

reads.mjs: 17,526 scenarios with 606,771 steps, each on cfc6445 with the tier off and on and on 7ebedb8. In 1,093 of them a world
finds foreign marks, on both binaries: only where the page hands over an object without a prototype, which passes as it is (dom_world.blood
says so). Of the first 64 scenarios 53 are like Chrome's as well. Thirteen steps written by hand, with onclick, click() inside a hot
loop, history.state, patched prototypes and lists that change, are equal in Chrome, main, 7ebedb8 and cfc6445 in four settings.

The short path does run there: `input.labels` gives one list from the second read on, as it does without worlds; 7ebedb8 gives a new one at
each read in a page with worlds. Chrome gives the same one from the first read on. Old, and main's.

### Point 2, built-ins called from what the stub left: no difference

23,713 programs of the kind `built` and others, cfc6445 with the tier against 7ebedb8 without; 4,000 with the tier off on both; 5,960 in
jsprobe with several realms (C4 twice). By hand: results into the registers of receivers and arguments, throws, the last frames
of the stack, loops of 1 to 40 built-ins that are polled at each, endless loops and a full heap, built-ins of another realm.
With `exit=0` the driver always takes the way that learns, so settings for this need a price: `exit=2 window=4 saves=100000`.
In a loop of 6 million calls that is 11.6 instead of 14.9 G instructions:u, so the new way ran.

By reading: 255 stands for no argument in the packed word, and is also the number of register 254 plus one. It can't meet, as INVOKE wants
its window below 255, above all variables.

### The trunk in the background

31,354 programs on 7ebedb8 against main: C8, and C4 for callbacks of bound functions and proxies. Seed 20006053 ends at the heap limit
since e082f91 with a string of 402,653,184 characters; the limit is 400 MB, and plain forms are equal.

## Before: the candidate 7ebedb8, d8808a1 with the fix for C7

accept.sh against main: accepted, 0 differences in 14,500 + 9,500 programs, 165 ways, 1,400 graphs and 160 pages, 271 s. All 95
recorded cases pass or are known; C7, C7b and C7c pass. The programs aimed at d8808a1 go on with it in ~/fuzz-runs/t8/a.

## Before: the candidate t7, d8808a1

accept.sh d8808a1 against e082f91, after a repair of its own rule (see below): accepted, 0 differences; 14,500 + 9,500 programs,
165 ways, 1,400 graphs, 160 pages in 387 s on a busy machine. C7 is in both.

### C8. A derived constructor that returns a primitive: the TypeError names the wrong place. Open, small, not new

    let m=[];class K extends Object{constructor(){super();0;return 0}}
    for(let i=0;i<4;i++)try{new K}catch(e){m.push(/eval:(\d+:\d+)/.exec(e.stack)[1])}m.join()

tier off: 1:47, the return. heat=1 exit=0: 1:33, where compiled code left the last time, at super(). Since 781fa66 at the
latest; main has one place for both. Only `stack` shows it. cases/compiler/C8-position-of-a-bad-return.js.

### What was run on it

New kinds of programs in kinds-calls.mjs, each with changes of prototypes in the middle:

- making: functions, classes, with fields, derived from functions, classes, Array, null, bound functions and proxies, 0 to 140 names,
  returning objects and primitives, new.target, Reflect.construct with another newTarget, `prototype` replaced, made a primitive, frozen;
  classes evaluated again; called with and without `new`
- tails: chains of one to four functions with 0 to 14 arguments for 0 to 12 parameters and up to 200 locals, in try, finally,
  switch and loops, through call, apply, methods, spread; what the stack says is hashed and compared
- literals: computed keys with accessors, methods, spread, __proto__ and duplicates, 26 kinds of prototypes, every property
  descriptor and function name compared
- keys: 23 ways to make a key, 25 kinds of objects and 7 of the page, keys appended to after use, captured, aliased by arguments
- mixed: nested -, *, /, % on ints, doubles, limits and objects, used as index, case, key and divisor

They count for accept.sh from now on, so its programs are others than before (HASH=1: 28fbd41c).

89,369 programs, one setting of the tier each, by seed: 66,003 against main with the tier off and 23,366, with more realms,
frames and shared prototypes, against d8808a1 itself with the tier off. At 87,062 of them 19,225 had making, 13,018 tails,
15,412 literals, 14,660 keys and 10,991 mixed. Differences: about 100 times C8 and nothing else of the compiler's, but for the two kinds below that the trunk has too.
15,960 programs in jsprobe, where functions pass directly between realms: 21 times depth through callbacks (C4); 92 end at the
time limit and say nothing. 1,198 scenarios of whole pages with 13,275 steps: no difference.

Seed 6009140 ends at the heap limit with the tier and not without, on 781fa66 and e082f91 as well: strings of 400 million characters,
converted to numbers. main's interpreter runs into the same limit with `for(...)try{z=i-g;g+=1.25+g}catch{}`. Not a finding.

The new kinds on 64c8981 with a planted defect: 45, a tail call that pushes a frame, in 3 of 400 programs, by the hash of the
stacks; 41 and 42 in none, they stay with the recorded cases. 53 to 56 wait for a testing build.

Recorded cases on d8808a1, also with poison=1: only C7.

Sixteen programs written by hand for the same places (every prototype by every key, 0 to 260 names over collections, private
methods, 30,000 tail calls, polyfills between calls) are equal in five settings.

The setting `heat=1 window=2 exit=20000 trials=2 cooldown=20` runs some programs into the 5 s limit, on 781fa66, e082f91 and
d8808a1 alike; it isn't counted any more.

testing.patch is for d8808a1 now (branch fuzz-testing-d8808a1 = 3da5ddd), with defects 53 to 56 for what this candidate adds.

accept.sh counted a way that is less deep with the tier than without it even where BASE has the same (`[].forEach.call` in a
listener, 160 for 213, part of C7). It doesn't now.

## Before: the trunk e082f91

### C7. `f.call(...)` takes a native frame again. Open, with W8

    (()=>{let d=0;function f(n){d=n;return f.call(null, n + 1)}try{f(1)}catch{}return d})()

main and 781fa66: 15,997. e082f91: 321 with the tier off, and 319 in a listener at the default settings, where nothing is
compiled. `hot_native` (pkg/engine/js/hot.blood:540) looks for Function.prototype.call only when the function has no quick
number, and it has one, `Q_CALL`; so the call goes through the native path. The ways of calling that lose depth, of 165:
f.call (sloppy, strict, in tail position, without arguments, of a method, of an arrow), `Parent.call(this)` in a
constructor (5,333 to 332), `super.method.call` (7,999 to 160), and `[].forEach.call(list, f)` in a listener (213 to 160).
f.apply, Reflect.*, bound functions, new, super, getters, proxies, conversions, iterators, generators and async functions
go as deep as before. cases/compiler/C7*.js; not in known.txt, so regress.sh fails until it is fixed.

### The acceptance run

`tests/jsfuzz/accept.sh CANDIDATE BASE [MINUTES]` works on ordinary browser binaries and needs node 22 and tests/cdp
installed. By default, on this box with 8 cores and nothing else running:

| candidate, base | result | time |
| --- | --- | --- |
| 781fa66, main | accepted: 14,500 + 9,500 programs, 165 ways, 1,400 graphs, 160 pages; 8 times C4 | 317 s |
| e082f91, main | not accepted: 79 programs and 9 ways, all C7 (each recurses through `.call`) | 319 s and 63 s to shorten |

Two runs make the same programs (HASH=1 prints their hash). It reported the planted defects 9, 31, 34, 50, 51 and 52 in a
run of one or one and a half minutes, and not 22, which needs `exit=0`: this is a gate for a trunk, not a
replacement for the campaigns on a testing build.

### What a collection keeps: no difference

Graphs of weak maps, WeakRefs, registries and DOM trees against a model of what has to live, on 64c8981 (e082f91 with
testing.patch) and on the plain build: 161,680 in jsprobe, 12,666 in eval, 5,489 with two worlds through playwright
(the first run on the plain build had the same seeds, so it adds none). One
in jsprobe hit its time limit on the full machine and passed three times alone. With gc=1 heat=1 exit=0, 41 of 117 stress
runs don't end in time and prove nothing; the 348 in the other three settings are fine.

All planted collector defects are noticed: 46 and 51 by everything, 47 by 2 wrong answers of 2,000 in jsprobe only, 48 and
50 by eval, 49 and 52 only by the pages with two worlds.

### The interpreter's new loop against main's

About 133,000 different programs with the tier off by now, and the 14,500 of the acceptance run: only depths, and every
program that differs recurses through `.call`. Goes on in ~/fuzz-runs/e082f91/b.

Seed 2010088645 is undecided: main, e082f91 and d8808a1 agree and node differs, in how often a patched next() of the array iterator
is called (600 and 216) by a proxy's traps. The plain ways to call it are equal. Seed 2010054709 is a comparator that contradicts itself.

### Planted defects on 781fa66 (94d2a15): 18 of 20 noticed

41, 42 and 45 only by the recorded cases, 29 by the cases. Not noticed: 26 and 27, guards that no program can reach.

## Before: the trunk 781fa66

**Running unattended** since 1 January, 01:48 UTC: ~/fuzz-runs/781fa66/a (3 eval, 3 stress, 1 pages), first seed 1600000000. Until the
testing build is there stress uses the plain browser. ~/fuzz-runs/take-testing-781.sh waits up to 24 hours for blood-browser-94d2a15*
and jsprobe-94d2a15* in ~/builds, runs regress.sh and the planted defects on them and gives them to stress and direct; results then are
in ~/fuzz-runs/781fa66/{regress-testing,defects-cases,defects,defects-direct,testing}.txt.

- C2 and C3 are fixed: regress.sh on the plain build says cases 81, failing 0, also with poison=1 in three settings, and their five
  cases passed by themselves. They are off cases/known.txt, which keeps C4 and E1 to E5.
- recheck of the 187 tier differences that cf816c4/a and b and 69e870d/a had recorded: 34 are equal now, 2 differ from node only, 151
  still differ between the modes: 150 in notes only, and one in a recursion through a callback (C4).
- 69e870d/a ended with 85,563 programs in eval, 61,970 under stress, 4,873 page scenarios and 28,800 in jsprobe: C2, C3 and C4 only.
- 781fa66/first, about 7,400 programs in eval and 10,000 under stress with the new kinds (plain build): C4 only.
- The testing patch is `fuzz-testing`, commit **94d2a15**, directly on 781fa66: blood check of engine, jsjit, app and test262 passes,
  blood test of pkg/engine/js and pkg/jsjit 461 of 461.

### P1. Most callbacks of the host are never compiled

Not a wrong answer but a large cost. Natives of the host run under `provide { jsjit.RunGenerated.Off }` (gen_dom.blood and the other
gen_*.blood, bind.blood, peer_dispatch in html_proxy.blood); only modules with `direct` in NativeMod keep the provider. So script that
such a native calls is interpreted until the native returns, however hot. `node tests/jsfuzz/reach.mjs BROWSER` runs one loop of 2 x
3,000,000 turns through each way in and counts instructions; on 781fa66, millions, tier off and on:

| Way in | off | on |
|---|---:|---:|
| the script itself, setTimeout, queueMicrotask, promise, requestAnimationFrame, load of a frame, Resize- and IntersectionObserver, NodeList.forEach | 2,980 | 558 |
| MessageChannel, window.postMessage | 2,979 | 2,979 |
| dispatchEvent, element.click(), AbortController.abort() | 2,980 | 2,980 |
| MutationObserver, connectedCallback, attributeChangedCallback | 2,980 | 2,980 |
| a script element added by script, ReadableStream pull, URLSearchParams.forEach | 2,980 | 2,980 |
| a function of another window | 2,986 | 2,986 |

MessageChannel is how React's scheduler runs its work. Shortest:

    const m = new MessageChannel; m.port1.onmessage = () => { f(); }; m.port2.postMessage(1)      // f hot: never compiled

It probably also explains the page scenarios where a step timed out in Blood and not in Chrome (seven of the ten engine differences of
69e870d/a pages). The one looked into, 1300000213, makes some 450,000 nested dispatches by count of its source, and its listeners are
interpreted in both modes. Such pages count as slow from now on. For the fuzzer it means that listeners and functions of frames were
compared interpreted in both modes: no evidence about the tier.

### The two defects nobody noticed

- **27, generation compared before an entry.** It takes another window that fills the arena while compiled code of this one waits in a
  step that the driver runs itself (a getter, a callback of a native, a conversion) and then goes on from. The kind `reenter` does
  that, with arena=9, 14 or 40. But nothing shows it today, because of P1: the other window is reached only through the bridge, and there
  it compiles nothing (3 publications against 64 for the same code in the page itself). Keep the guard: once the bridge keeps the
  provider it is the only thing between this window and addresses that are gone. `reenter` is in the campaign for that day.
- **26, entry only in the function's own realm.** By reading, every change of frame sets the current realm to that of the function, so
  the guard never turns anything away. Programs that would show it: functions of two realms in one runtime that call each other
  directly, return and throw through each other, which only the test262 host has (direct.mjs).
- To test both readings, `defect=126` and `defect=127` leave nothing out and trap in `guard_was_needed` when the guard turns an entry
  away. 126 is in the settings of direct, 127 in those of stress; neither has run yet, they need the new build.

New in testing.patch as well, not run yet: 41 facts about dead constructors stay (H1), 42 short ropes inside longer ones (C3), 43 and 44
pop without its flag and its hole check, 45 f.call(...) as a tail call (C2).

New kinds: `reenter`, `ends` (push and pop on frozen, sealed, fixed, holey, subclassed arrays and array-likes), `dying` (instanceof with
constructors that die), `lengths` (strings around 12, 256, 512 and 1,024 units). V8 lets pop() on an empty frozen array pass, where the
specification throws as Blood does; `ends` avoids it.

Of the node differences of 69e870d/a three were reduced and none is a bug: how often a comparator is called, one that contradicts itself,
the text of a message. A fourth is equal now; the one in jsprobe (20334603) was not reduced.

## Before: the trunk 69e870d

**Stopped**, ran from 1 January, 01:25 UTC: ~/fuzz-runs/69e870d/a, started by

    TESTING=~/builds/blood-browser-04c1b20-testing PROBE=~/builds/jsprobe-04c1b20-testing EVAL_JOBS=3 STRESS_JOBS=3 \
      tests/jsfuzz/campaign.sh ~/builds/blood-browser-69e870d ~/fuzz-runs/69e870d/a 1300000000

### Triage at 01:07 UTC: nothing new in the tier

45,411 programs in the three settings, 21,241 under stress, 2,280 page scenarios, 10,400 in jsprobe. Recorded cases on the testing
build: cases 90, failing 0.

| Differences | What they are |
|---:|---|
| 39 | C4: only the recorded recursion depth differs (30 in eval, 9 in jsprobe; with and without gc=, arena= and poison=1) |
| 3 | C3: the heap limit, in the tier only |
| 5 | slow, not wrong: programs with up to 200 functions in an arena of 14 or 40. Given time all five give the interpreter's answer (11, 12, 11, 32 and 96 s). Such timeouts count as slow from now on |

No difference with gc= has another cause than C4.

Of the two slow programs 1300019186 is C3 and slow only when compiled early. **1300028817 is slow at defaults too**, 21,850 M
instructions against 419 M, with the right answer, and it is C3 as well: a loop that doubles a string after it has become warm.
The rule of retirement has no part in it, flattening happens in one exit. The shortest, now cases/compiler/C3d-warm-function.js:

    (()=>{function twice(g,n){for(let i=0;i<n;i++)g+=g;return g}for(let i=0;i<9;i++)twice(1,20);const g=twice("foo",27);return g.length+g.slice(0,5)})()

interpreter "402653184foofo", 63 M instructions / baseline and exit=0: RangeError: JavaScript heap limit exceeded, 21,803 M.

Two small things in the engine, in both modes, seen in page 1300002082: after history.back() a restored text field has its caret at
the start, in Chrome at the end; and the navigation entry says `navigate`, in Chrome `back_forward`. Not reduced, no case.

### Planted defects on 69e870d (04c1b20): 16 of 18 noticed

| N | Guard left out | Noticed |
|---:|---|---:|
| 0 | none, the control | 0 of 600 in value |
| 1, 9 | overflow of +, order of handlers | 7 and 124 of 600 |
| 22, 23 | realm checks of the two stubs, in jsprobe | 47 and 119 of 240 |
| 24, 25 | addresses after a reset, own and another heap's | 240 and 5 of 600 |
| 26 | entry only in the function's own realm, in jsprobe | none of 240 |
| 27 | generation compared before an entry | none of 600, nor of 300 with realms, frames and arena |
| 29 | C5 put back | none of 600, 5 of 300 with `callbacks` alone |
| 31, 32, 33 | epochs of inline caches: hit, added property, getter | 13, 7 and 2 of 600 |
| 34, 35, 36 | epochs in the lookup table: read, add, instanceof | 43, 20 and 4 of 600 |
| 37 | the same for for-in | none of 600, 19 of 300 with `lookup` alone |
| 38, 40 | watched object in an add, >>> above int32 | 14 and 3 of 600 |

27 may be covered by tier_current, which asks the same before a turn; another heap would have to reset the arena during a
side exit. Detached calls, which show 29, have three times their weight again.

What the move showed:

- regress.sh: cases 80, failing 0, also with poison=1 added to each of the three tier settings. C5 is off cases/known.txt and
  C6 off traps.txt, so either would count as new.
- recheck of the 100 tier differences that cf816c4/a and b recorded: eight of `callbacks` (C5) and three traps (C6) are gone.
  Left are four programs that reach the heap limit only in the tier (C3) and 85 that differ in notes only (C2 and C4).
- The testing patch is `fuzz-testing`, commit 04c1b20, directly on the trunk: blood check passes, blood test of
  pkg/engine/js and pkg/jsjit 460 of 460. To do with its build: defects.sh, with the new defect 29 (C5 put back).

New kind for W7's short arrays: `shorts` (slice, concat, spread, at, indexOf, includes around lengths 32, 48 and 4,096).

## Now: perf/js-tiers cf816c4, new driver and retirement rule

**Stopped**, ran from 1 January, 00:10 UTC: ~/fuzz-runs/cf816c4/b, started by

    TESTING=~/builds/blood-browser-50e9be6-testing PROBE=~/builds/jsprobe-50e9be6-testing EVAL_JOBS=3 STRESS_JOBS=3 \
      tests/jsfuzz/campaign.sh ~/builds/blood-browser-cf816c4 ~/fuzz-runs/cf816c4/b 1100000000

| Part | Binary | Settings | Workers |
|---|---|---|---:|
| eval | blood-browser-cf816c4 | default, `exit=0`, `heat=1 exit=0` | 3 |
| stress | blood-browser-50e9be6-testing | one of eight with gc=, arena= and frequent retirement | 3 |
| pages | blood-browser-cf816c4 | the three in turn; listeners, observers, modules and real input are new | 1 |
| direct | jsprobe-50e9be6-testing | ten, functions passed directly between realms | 1 |

Known traps are told by their text (tests/jsfuzz/traps.txt) and counted as `trap-C6`, apart from findings; look.sh doesn't
list them. C6 ends about every fifth page scenario, so pages say less than they could until it is fixed.
pages-0 beside it holds the first 60 scenarios, whose module scene had a mistake of mine. cf816c4/a, before it, ran 39,000
programs (default settings) and 29,800 under retirement: C2 to C6, nothing else.

**For acceptance: `tests/jsfuzz/regress.sh BROWSER [JSPROBE]`**, commit f411c29. 80 recorded cases, 90 with jsprobe, four settings
each, about 10 to 20 seconds. What is known to fail is in cases/known.txt. cf816c4: failing 2 (C6). main e620d27: failing 0.

Two smaller checks need tests/cdp/node_modules: `node tests/jsfuzz/steady.mjs` prints the exits and native calls per call of each
built-in that runs as bytecode once all is compiled. 45fbf03 and cf816c4 give the same table to two decimals: 51 native
calls for 50 elements and no side exit, except filter and flatMap (5) and sort and toSorted (7.9 and 6.9).
`node tests/jsfuzz/repeat.mjs START COUNT TIER` runs a program with the stack in three places and compares the counts; they
are equal in 50 of 50 programs on both. Neither sees the stray read of selfhost_published in cf816c4: the words it found led
down the right way every time. Only poison finds that kind.

## Invariants a wrong build breaks without changing an answer

Ordered by what they would have caught for how little work. Names are those of tier_driver.blood.

1. **Run twice, count the same.** One program, one binary, two sizes of the environment block (which move the stack):
   calls, exits by kind, functions compiled and retired have to be equal. Code that reads words it doesn't own, as
   selfhost_published did, branches on what lies there. Blood.getJitStats has most of the counts; see below for a trial.
2. **Hand-backs by reason.** selfhost_native should count why it went to the native: tier off, given up, callback
   unsuitable, sort too short, and "descriptor says not compiled". A hot `a.map(x => x + 1)` with a compiled callback has
   exactly two hand-backs before the change and none after. Needs one row of counters from W7.
3. **Poison.** W1's words above the launcher's arguments. The same for what a call leaves behind: fill the registers of a popped
   frame, and the slot of the receiver that a bare call doesn't write, with a value that traps when used. C5 would have
   trapped in the first program.
4. **Cost.** The tier may not take more than eight times the interpreter's time where it takes over 1.2 s. In the campaign since
   1 January (`slower` in look.sh); C3 was visible this way in programs with right answers.
5. **Settings bound the counts.** With exit=0 nothing is retired. With heat=1 exit=0 a function is compiled once per
   generation. Publications between two resets times their sizes are at most the arena.
6. **Accounts.** Native calls equal native returns plus the frames that exits found open. Handlers pushed equal handlers
   popped plus published ones, and `rt.handlers` has its old length when dispatch returns. A debug setting can assert
   both at each return of tier_dispatch.
7. **Every index into the control row** compared with the count it belongs to, in the testing build: a trap says which.

"""
## What the generators produce, and what they still do not

Added on 1 January: promise chains, combinators, thenables and subclasses; async generators, `for await`, async methods and
arrows; delegation, generator methods, iterators used by spread, destructuring and collections; private methods, accessors,
statics, `#x in o`, mixins, super getters; reactive proxies with every trap, Reflect receivers, revoked proxies, apply and
construct traps; exceptions through up to three nested built-in texts, natives, getters and constructors, with cleanup on the way;
nine application pieces (reducer, emitter, virtual DOM diff, memo and currying, parser, table queries, bundled module, heap,
deep copy); modern syntax; typed arrays and DataView; regular expressions. In pages: delegated, captured, once, passive and
aborted listeners, listener objects, removal during dispatch, custom events, MutationObserver, custom elements, TreeWalker
filters, fetch, module scripts with a cycle, live bindings and dynamic import, and real clicks and typing over CDP.

Still missing: source of real libraries (a bundle run as a program); modules with top-level await; workers and
structured clone; Intl and Date formatting with callbacks; ResizeObserver, IntersectionObserver and animation callbacks as compared
values (their timing differs, so they only run as noise); drag, clipboard and form submission; IndexedDB and WebSocket
callbacks; WebAssembly calling compiled imports; functions of more than a few hundred lines, and pages that live for hours.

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

C2 (the missing caller in stacks; the doubled depth is gone), C3 and C5. The cases now repeat enough for a heat of 64. C4 is steady now: 5333 every time where the interpreter stops at 320. Apart from C2 to C6 the campaign has found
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

All confirmed on main e620d27 on 1 January. Issue drafts with the shortest programs are in ~/issues, E1.md to E5.md. Two
corrections to what follows: E3 depends on when the reference was taken, not on the removal alone, and its related case about
listeners is probably Chrome's peculiarity.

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
