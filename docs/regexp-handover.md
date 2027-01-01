# Handover: regular expressions, 1 January 2027

Branch `perf/js-regexp-general`, cut from origin/main e620d27. Written so that somebody can go on without the
conversation. "Candidate" below is the tree up to de7c085 apart from one identifier and two tests; it was built and
measured. The three commits marked WRITTEN were never built into the engine.

| commit | state |
|---|---|
| e580587 benchmark | done |
| 6ae94ba compact matcher | done and tested together with de7c085; not checked on its own |
| de7c085 String methods over positions | done and tested as the candidate; since then `rx_native` was renamed `rx_is_own` (the trunk has a function of that name) and two unit tests changed, see below |
| f3a9d57 head search under case masks | written; passes the standalone matcher check; never in an engine build |
| c4ee51f `rx_test` | written; the type check was cut off after 500 s, so it may not even compile |
| 00f9783 benchmark row 27, `replace class runs` | done |
| 4f1208c main's scan for that row, called again | written; not type checked, not run |
| tools, this file | done |

`wip/js-regexp-on-trunk` (local branch) is the same work on the tier trunk 7993f32, never built. `wip/regexp-steps` has
the history before it was regrouped.

## A regression to remove first

**The candidate is slower than main at replacing many short runs of one class**, `text.replace(/[a-c]+/g, '-')`: 2.7 times in
instructions (91,296 against 33,809), 2.7 times in time. None of the 27 rows showed it; I found it at the very end and added row 27.
Every hit pays about 700 instructions, mostly for setting up the matcher, where main had a scan for patterns that are a single
loop, which I had dropped without measuring it. Smaller relatives: `long.replace(/\./g, '')` with 257 hits is 1.03 times main, and
`'a b  c d   e f g h'.replace(/\s+/g, ' ')` 1.14 times. 4f1208c calls main's scan again and is unproven. The general cure is to
keep what a search sets up (two arrays, the prologue) across the hits of one global operation instead of per hit; it would help
match, matchAll, split and replaceAll on texts with many hits as well.

## Measured: candidate against main

Counted, so these repeat to 0.1% (A/A 1.000 everywhere):

| | main | candidate | ratio |
|---|---:|---:|---:|
| app flow, G instructions | 20.87 | 19.56 | 0.938 |
| search_regex, M instructions per call | 329.6 | 235.1 | 0.713 |
| search_includes | 410.3 | 410.3 | 1.000 |
| search_loop | 262.0 | 261.9 | 1.000 |
| regexp.py, 27 rows, geometric mean | 6123 | 3050 | 0.498 |

Cycles are much noisier here. Flow: main 8.67 to 9.81 G and, listed again, 6.95 to 9.65 G; candidate 8.60 to 9.06 G: lower,
by an amount this box can't state. search_regex: 0.60 to 0.80 of main in quiet runs, with A/A at 1.01 and 1.49. regexp.py:
0.464 as a geometric mean with A/A 0.92, and single rows mean nothing (A/A 0.56 to 1.34). Count cycles again on the larger box.

One `re.test(text)`, /harbor/i on strings of 7 to 14 characters, instructions, without the 840 to 880 of the loop and the call
around it:

| | main, miss | main, hit | candidate, miss | candidate, hit |
|---|---:|---:|---:|---:|
| protocol and frames | 1,495 | 1,530 | 390 | 410 |
| matcher | 374 | 635 | 320 | 535 |
| legacy properties | 0 | 874, with two substrings allocated | 0 | 100, nothing allocated |
| total | 1,869 | 3,036 | 712 | 1,045 |

On main `quick_rx` spends 439 of the protocol, 282 of them in `ordinary_exec`, then gives up because a folded literal is not
"linear", and the native route asks `ordinary_exec` again (285). On the candidate the protocol is `quick_rx` itself 173 (limits,
stack window), the cell 40, `exec` 56, the program 58, the realm's notes 23, the text 36. The matcher is `rx_find` 62, `compact`
176, the two-byte search 78. So the property reads around `exec` are one header compare and one look each at shape, list and slot.

**The budget of a couple of hundred is not met by anything measured.** f3a9d57 and c4ee51f are meant to get there; my
estimate from the instructions written is 200 to 250 for a miss. It is an estimate.

Times of regexp.py (median of 5 rounds of 3, taskset 4-7), and instructions. "main" here is ef36262; no regexp source
changed between it and e620d27.

| row | main ns | branch ns | jitless ns | node ns | branch/jitless | main instr | branch instr | ratio |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| literal | 182 | 154 | 78 | 71 | 1.97 | 2455 | 2017 | 0.822 |
| literal /i | 324 | 176 | 181 | 98 | 0.97 | 3912 | 2181 | 0.557 |
| classes | 194 | 172 | 356 | 243 | 0.48 | 2516 | 2382 | 0.947 |
| digits | 198 | 191 | 349 | 82 | 0.55 | 2530 | 2390 | 0.945 |
| alternation | 335 | 186 | 124 | 108 | 1.50 | 3923 | 2386 | 0.608 |
| line anchor | 323 | 182 | 119 | 97 | 1.52 | 3866 | 2346 | 0.607 |
| bounded repeat | 185 | 167 | 217 | 170 | 0.77 | 2531 | 2389 | 0.944 |
| word:number | 3160 | 171 | 6292 | 1553 | 0.03 | 42401 | 2423 | 0.057 |
| lazy | 309 | 174 | 299 | 233 | 0.58 | 3773 | 2226 | 0.590 |
| exec captures | 364 | 201 | 202 | 113 | 1.00 | 3999 | 2743 | 0.686 |
| exec named groups | 443 | 228 | 245 | 143 | 0.93 | 4733 | 2861 | 0.604 |
| back reference | 363 | 188 | 387 | 81 | 0.49 | 4434 | 2600 | 0.586 |
| lookahead | 324 | 172 | 170 | 102 | 1.01 | 3920 | 2288 | 0.584 |
| lookbehind | 314 | 187 | 236 | 181 | 0.79 | 4030 | 2405 | 0.597 |
| unicode property | 308 | 167 | 815 | 229 | 0.21 | 3820 | 2300 | 0.602 |
| sticky | 256 | 163 | 116 | 45 | 1.41 | 3343 | 2182 | 0.653 |
| global test | 578 | 322 | 767 | 115 | 0.42 | 7313 | 4313 | 0.590 |
| global match | 876 | 265 | 157 | 151 | 1.68 | 12292 | 3251 | 0.264 |
| split | 1886 | 342 | 793 | 194 | 0.43 | 17095 | 4171 | 0.244 |
| replace string | 516 | 277 | 158 | 149 | 1.76 | 5906 | 3028 | 0.513 |
| replace function | 1413 | 442 | 796 | 211 | 0.55 | 12909 | 5319 | 0.412 |
| matchAll | 2029 | 586 | 575 | 323 | 1.02 | 26876 | 7813 | 0.291 |
| replaceAll | 1181 | 308 | 209 | 203 | 1.47 | 12961 | 3040 | 0.235 |
| inner literal | 6549 | 1195 | 9729 | 2922 | 0.12 | 88213 | 23178 | 0.263 |
| suffix | 217 | 158 | 116 | 54 | 1.36 | 2902 | 2034 | 0.701 |
| literal /i in helper | 360 | 235 | 195 | 92 | 1.21 | 4517 | 2789 | 0.617 |
| global exec loop | 514 | 326 | 328 | 196 | 0.99 | 5904 | 3967 | 0.672 |
| geometric mean | 504 | 235 | 327 | 162 | 0.72 | 6123 | 3050 | 0.498 |

Targets: geometric mean at most 1.0 of jitless: met, 0.72. No row slower than main: met by these 27 rows in
instructions (worst 0.947), **not met** by row 27 above.
Every row at most 1.3 of jitless: **not met** by literal, alternation, line anchor, sticky, global match, replace string,
replaceAll and suffix in this run. For the rows that only call test, 840 to 940 instructions are the interpreter's loop and
call, which node does in about half the time, so they can't get there from the regexp side alone.

Commands:

    python3 bench/js/regexp.py base=MAIN same=MAIN cand=NEW --rounds 5
    python3 bench/js/regexp/ops.py MAIN,NEW 're.test(miss)' 're.test(hit)' 's.charCodeAt(0)'
    bench/js/regexp/starts.sh NEW && python3 bench/js/regexp/calls.py NEW 're.test(miss)' [FUNCTION DEPTH]
    python3 bench/js/regexp/kernels.py 20 search_regex,search_includes,search_loop main=BROWSER same=BROWSER new=BROWSER
    bench/js/regexp/flow.sh ~/reactapp 4 main=BROWSER new=BROWSER same=BROWSER

## Tests: last results, and on what

| test | candidate | with f3a9d57 | with c4ee51f |
|---|---|---|---|
| tests/regexp/run.sh matrix | 44,129/44,129 | **53,619/53,619** (new cases) | not affected |
| run.sh fuzz 42 100000 | 120,041 cases at 60000 | 200,041, no trap or width disagreement, 5 budget | not affected |
| run.sh 20000 (random grammar) | 10 known differences from V8, the same as main | the same 10 | not affected |
| tests/regexp/methods.mjs | 100,090/100,090 against node, 100,090/100,090 against main | **to do** | **to do** |
| tests/regexp/builtins.mjs | 2,720/2,720 | **to do** | **to do** |
| test262 sample (test262.py) | 44,407 of 44,441, 743 skipped; the 34 failures are main's, all in language/. RegExp 3,792/3,792, the six String directories 676/676, RegExpStringIterator 34/34, annexB RegExp 126/126 | **to do** | **to do** |
| blood test pkg/engine/js pkg/jsjit | 447 of 448, see below | **to do** | **to do** |
| tests/smoke/smoke.mjs BIN --js | 69/69 | **to do** | **to do** |
| full cold application build | passed (29.5 minutes here) | **to do** | **to do** |

The one unit test that failed was mine and wrong: "regexp methods over positions agree with the standard's steps" ran the same
cases twice and the first of them, which matches nothing, shows what RegExp.lastMatch was before. Node does the same. It now
matches something first. **That fix has not been run.** Nor has the test added after it, "regexp iterators, notes and groups
survive a collection at every step", the only one that forces collections through the new code.
Something I can't explain: an earlier `blood test pkg/engine/js -k regexp` reported 39 of 39 with the faulty test in the tree.

Left to prove, in this order:

1. `blood check js.quick_rx js.rx_test js.rx_call`, then `blood build jsbench.main` and `jsprobe.main`.
2. `ops.py` and `calls.py` on re.test: what f3a9d57 and c4ee51f really bring. Drop or repair them if they don't.
3. The column of "to do" above, on the final commit; `methods.mjs` also against a build of main.
4. `regexp.py --rows 27` against main: at most 1.0.
5. That 6ae94ba checks on its own, if the commits stay separate. When the WRITTEN commits are proven, fold them into the
   matcher and the methods commit and take this file out.
6. kernels.py and flow.sh against main, and the tiergap suite in time with main listed twice. I never ran the suite on this
   branch against the current main.
7. **The measurement on the trunk was not made**: the flow on 7993f32 and on `wip/js-regexp-on-trunk`, BLOOD_JS_JIT=baseline, no
   BLOOD_JS_TIER, in instructions and cycles, to see how much of the 9 percent goes. A whole merge conflicts with unrelated
   changes of main, so apply the commits; `bench/js/regexp/trunk.py` threads the service and lists what is done by hand.

Binaries on this box (they don't travel): `~/b/base` jsbench of main ef36262; `~/b/main/{bin/blood-browser,jsprobe}` of main
e620d27; `~/b/cand/{bin/blood-browser,jsbench,jsprobe}` the candidate.

Pull request #872 (a753b8c): superseded. It no longer applies to main itself (regexp_native), nor to this branch (also
regexp_scan). One idea in it is not here: `'abc'.replace('b', 'x')`, a text for a pattern and a replacement without `$`, appends
the replacement in one piece instead of unit by unit (`rx_plain_replace`). That is worth taking on its own.

## Design

**Compiling.** `regexp_compile` turns the tree into instructions once per pattern and flags, kept in a cache of 512, and notes what
a search may rely on: the least width, a literal prefix, the set of first units, a text or a character every match contains, the one
start an end anchor leaves, a table for each choice that one unit settles, loops that never have to give back (`whole`), and with
f3a9d57 the head.

**Choosing.** `rx_find` in `regexp_direct` decides per search:

1. The pattern is only a head, Latin-1 text, not sticky: `find_literal`, no matcher.
2. `compact` (regexp_compact): every instruction but string sets, `\k` with several groups and folded back references; up to nine
   groups; UTF-16 text unless the pattern reads code points (u, v). No allocation: fixed room for 64 choices and 12 registers, a
   step limit of 2000 + 8 per unit. Old values are logged only while there is a choice to come back to.
3. When it stops, or doesn't know the pattern: `search` (regexp_exec), a growing stack, from the start that was reached.
4. When that has used the same allowance: the ordered simulation (`frontier`) if the pattern could be lowered to at most 255
   instructions, linear in the text, captures by replaying the winning start; else the same machine remembering its states. Back
   references never remember. Everything ends at 100 million steps.

**First characters.** One first byte is sought 32 at a time, two with the library's search, other sets with a 32-wide class scan; a literal prefix or a
required inner text a search for its first and last unit. Failed leading loops rule out the starts inside them.

**The head (f3a9d57).** For as long as every unit is one value under one mask (a literal; "h or H" is 0x48 under 0xDF; é likewise), the
compiler keeps values and masks, the first eight of each as words. `find_head` looks for the first unit 32 places at a time while 32
bytes are left, filtered by the last unit, then eight places at a time inside one 64-bit word, and compares up to eight units with one
AND and one compare. For /harbor/i on 5 to 20 characters that is one to two words and no set-up. It is the compiled form chosen once
per pattern that was asked for; patterns with more than a head seek by it.

**Not being noticed.** `regexp_direct` may skip what scripts could watch only while RegExp.prototype and the constructor's species are
as they were made. A realm notes, in hidden slots of its statics object, the shapes and slot values it verified once
(`rx_inspect`); `rx_intact` compares all of them, `rx_exec_same` only shape, list and the slot of exec, which is all test and exec
depend on. Values are compared and not just the shape because writing a property keeps the shape. A new getter is a new accessor
cell, and the note keeps the old cells alive, so an address can't come back. If anything differs, `regexp_methods` follows the standard.

**What I would do next for /harbor/i on short strings,** after proving the two commits:

- What is left is protocol. `quick_rx` spends about 45, counted in the source, on limits that the caller knows (fuel, heap, depth, realm), and generated code
  can check those once per loop.
- A filter over an array asks the same questions 68,000 times. Compiled code can test the realm's note and the expression's header once
  before the loop and again only after something that could write.
- If verification of candidates shows up, choose the rarest unit of the head instead of the first.
- On a hit, the legacy properties are three to four writes; that is the least that keeps RegExp.lastMatch right.

## Tried and dropped

- Comparing the whole prototype with the library's slice `eq` as it was: it compares by 16 words and the rest one by one, and there were
  exactly 16 left, 154 instructions. `rx_inspect` rounds the count so that one is left.
- The library's byte search for short literals: 143 instructions before it looks at anything.
- A cloned expression inside each matchAll iterator: replaced by a position in the iterator; a clone is only made if the prototype
  changes half way.
- Main's scan for replace with a single class loop: dropped by mistake, see the regression above.
- Sampling with perf: samples land many instructions late on these hosts and piled up on page faults. Callgrind counts exactly.
- Builds with `--symbols`: more than 30 GB. `starts.sh` recovers function starts from call targets instead.
- Builds on this box: the compiler peaks at 22 to 26 GB. Cold mode with BLOOD_JOBS=4 MALLOC_ARENA_MAX=2 took 22 to 30 minutes when
  nothing else ran; a warm store, full parallelism or jemalloc took from 13 minutes to not finishing.
- Merging the branch into the trunk: conflicts in files of other areas, because the trunk left main earlier.

## W7

Nothing is agreed. No other session could be reached from this box (the list of agents was empty). My proposal: whoever goes on with this
branch owns `quick_rx`, `rx_test` and everything below. `rx_test(rt, re, text)` is the seam: two values in, TRUE, FALSE or
EMPTY out, no frame, no stack window, no script. Generated code or a built-in in bytecode calls that and leaves `quick_rx` to the
interpreter. It takes fuel from nobody, so the caller charges for the call (`quick_rx` takes 4).
