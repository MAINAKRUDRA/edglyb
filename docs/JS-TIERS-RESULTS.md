# Blood JS baseline spike — 31 Dec 2026

Branch boat/blood-browser-js-compiled-tier-f-m7mt, starting at 4a2ba9d.
Bench only, no browser enablement or native worker modification. No new C.
The pure x64 emitter and compiler, W^X publisher, typed indirect entry,
slow operation adapters and exit protocol are described in docs/JS-TIERS.md.

Commits:
e469fb2 Add a pure x64 leaf assembler and Linux W^X code service
0628394 Lower register bytecode to guarded SysV leaf code with resumable exits
b7e8acf Run warmed script functions through both tiers in jsbench
99eb195 Guard updates and null comparisons and reuse the dense iterator step
66223f0 Resume after method and native calls and compare rooted results with SameValue

## Same-process comparison

AMD EPYC x86-64 Linux, Blood 0.0.21, clang 18, Node v24.22.1.
Median of three invocations, each 40 interleaved calls after 3 interpreter
warmups. Node uses the same factory text, 20 warmups and 40 timed calls.
Wall time per whole kernel call, not per inner turn. No compilation or
mapping in the timed calls. Dynamic counting on. Pinned to 4-11 with
builds stopped. Every checksum matched. Short times are noisy on this VM.
The Node hot tier remains substantially faster across the board.

|kernel|checksum|interpreter ns|baseline ns|speedup|jitless ns|node ns|side exits/k|compile ns/op|bytes/op|
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
|prop_mono|60720000|3557722|628833|5.66×|1489309|45699|0.206|1207.1|109.7|
|prop_poly|19980000|2455405|385936|6.36×|1121374|45655|0.301|1432.7|101.2|
|array_iter|9560420|1012683|1488908|0.68×|865735|59708|374.089|934.3|88.9|
|num_loop|840003|2944100|680402|4.33×|2992130|109675|1.305|2897.3|103.4|
|richards_fill|12|2719894|460326|5.91×|1765998|84905|0.305|982.1|102.3|
|richards_walk|400|782082|120668|6.48×|284987|43063|0.773|908.6|86.3|
|reverse|840003|4096951|823263|4.98×|2955951|108295|0.783|2938.9|94.7|
|reverse_props|60720000|2556558|489268|5.23×|1285248|57857|0.262|1088.3|102.1|

Geomean speedup across the eight: 4.25

Side exits exclude normal returns. Denominator is attempted native bytecodes,
not interpreted helper instructions. Compile cost divides one emission/fixup
time by number of decoded bytecodes; small functions are dominated by fixed
costs. Code size excludes PC table. Empty raw exit + re-entry (dependent loop
of 10M indirect round trips, including loop overhead) median 1.69 ns,
range 1.59–1.95 ns. This is a lower bound, NOT a JS operation, a GC or a full
slow-path measurement.

Raw 40-call exit totals (one invocation, all times ns):

    kernel result interp_ns compiled_ns compile_ns static bytes dynamic ret unsupported numeric memory poll jitless_ns node_ns
    prop_mono 60720000 3261740 587885 34816 29 3181 30411400 40 0 0 0 6260 1467281 92357
    prop_poly 19980000 2455405 421290 32952 23 2328 20811400 40 0 0 0 6260 1208319 62656
    array_iter 9560420 968538 1468319 29897 32 2846 8803040 40 2400800 889200 0 3124 744322 23105
    num_loop 840003 2943724 619528 29646 11 1137 24000240 40 0 80 0 31250 2992130 109243
    richards_fill 12 2675705 460326 35357 36 3682 25785040 40 40 0 0 7812 1765998 84905
    richards_walk 400 945326 121296 18695 19 1639 8080200 40 0 0 0 6250 284987 39824
    reverse 840003 4271776 893307 23705 12 1136 40000240 40 0 80 0 31250 3018872 115340
    reverse_props 60720000 2556558 486533 31079 29 2960 24014560 40 0 40 0 6255 1307393 118780

## What changed during measurement

* Tested an indirect op with two mutable slices in a standalone Blood package,
  then a generated integer loop with a counter. The direct JS representation
  needs an ABI annotation: a bare struct was refused, repr(C) hit an engine
  view-escape diagnostic, repr(transparent) worked. No copy of the window.
  The typed op is at the bench root, not in jsjit (dependency direction).
* prop_mono, prop_poly, array_iter, num_loop come from the tiergap factories.
  Richards repeats WorkerTask's 4-element fill and Packet.addTo's link walk,
  not the full scheduler. Reverse changes the numeric loop to a descending
  while; reverse_props uses renamed fields, descending indices and do/while.
* First pinned 20-call run: reverse_props only 1.47x, fill only 1.59x.
  80,000+ unsupported exits per invocation for AS_NUM and UPDATE. Compiling
  those individual operations fixed both. The walk originally handed off
  after 11 bytecodes because of the comparison-to-null sentinel. It now
  runs through RET, including the special document.all guard. No source or
  multi-instruction matching.
* array_iter was 2.55 ms compiled vs 1.06 interpreted initially. Reusing the
  guarded iterator step in the driver instead of always taking generic NEXT
  helped but did not make it faster. There are 20,000 rows/call, ~60,020
  unsupported exits (NEXT and cleanup handler push/pop, plus setup/end),
  22,230 numeric/control misses (string comparisons and zero multiplies)
  and ~78 polls. At ~374 exits/k vs <=1.31 elsewhere, transition and driver
  costs dominate. Need cheap handler state and guarded native iterator and
  string comparisons; don't erase cleanup or assume the iterator is built-in.
* Deliberate limits: ordinary warmed functions returning repeatable checksums,
  one realm, Linux x64, no persistent code cache. Other hooks and resumable
  functions stay on normal browser dispatch. Not every operation has a safe
  one-step adapter: complex transfers, uncommon ops and some calls finish
  in run_frames; switch tables refuse compilation. No edits to dispatch,
  frame/call, heap, object or recognizer code. A shared single-step entry
  in the interpreter would eliminate duplication. Future work in JS-TIERS.
  Byte encoding is deliberately narrow; many fixed register sequences are
  emitted directly, not a general-purpose assembler.

## Commands

    blood build jsbench.main -o /tmp/finalbench
    node bench/js/baseline-test.mjs /tmp/finalbench
    taskset -c 4-11 /tmp/finalbench transition
    taskset -c 4-11 node bench/js/baseline.mjs /tmp/finalbench 40
    BLOOD_QUERY_V2_COLD=0 ./install.sh build --prefix /tmp/base
    BLOOD_QUERY_V2_COLD=0 ./install.sh build --prefix /tmp/candidate
    npm ci --prefix tests/cdp
    (cd bench/js && python3 -c 'import run; run.fetch(True)')
    taskset -c 4-11 node bench/js/tiergap/tiergap.mjs --engines /tmp/engines.json --ref chrome --out /tmp/tiers.json
    blood check
    blood test pkg/jsjit
    blood test pkg/engine/js
    node tests/smoke/smoke.mjs /tmp/candidate/bin/blood-browser --js
    blood build jsprobe.main -o out/jsprobe
    python3 tests/test262/run.py --no-build --report "$1" --jobs 5 --batch 32 language/expressions language/statements/for language/statements/if language/statements/while built-ins/RegExp built-ins/Array/prototype/map built-ins/Array/prototype/sort built-ins/Array/prototype/filter built-ins/Function built-ins/Object language/statements/class

## Verification

Blood check passed; engine/js 434/434, jsjit 5/5, JS smoke 54/54.
All 14 executable differential cases passed. test262 both builds
43091/43125, 743 skipped. Compared failure sets by (path,mode):
identical 34 existing failures, no differences in directory counts.
The first cold probe build timed out inside the test runner; prebuilt
each probe separately and used --no-build. After a platform restart
I resumed unfinished builds. Used a separate --db for the final bench.
Base was built in a detached worktree at 4a2ba9d. Chrome stable
151.0.7922.108 was already installed. No page executes baseline code.

Identical test262 summaries:

    .: 43091/43125 passed; 743 skipped
    built-ins: 12512/12512 passed; 2 skipped
    built-ins/Array: 1020/1020 passed; 0 skipped
    built-ins/Array/prototype/filter: 480/480 passed; 0 skipped
    built-ins/Array/prototype/map: 429/429 passed; 0 skipped
    built-ins/Array/prototype/sort: 111/111 passed; 0 skipped
    built-ins/Function: 893/893 passed; 0 skipped
    built-ins/Object: 6807/6807 passed; 2 skipped
    built-ins/RegExp: 3792/3792 passed; 0 skipped
    language: 30579/30613 passed; 741 skipped
    language/expressions: 20811/20824 passed; 739 skipped
    language/statements: 9768/9789 passed; 2 skipped
    language/statements/class: 8807/8828 passed; 2 skipped
    language/statements/for: 764/764 passed; 0 skipped
    language/statements/if: 125/125 passed; 0 skipped
    language/statements/while: 72/72 passed; 0 skipped
## Browser regression control: three repeats, 40 rounds, pinned 4–11
Steady state ratios of time (lower better); not a measurement of native tier benefit.
chrome [20.367, 18.387]
chrome-jitless [1.62, 1.462]
Largest absolute percentage changes, candidate vs base, not attributed to the tier:
vdom -25.72
prop_poly -23.02
num_dense -19.89
num_loop -17.54
try_catch -16.45
## Steady state, ms per kernel call (median of repeats)
| kernel | base | candidate | chrome | chrome-jitless | checksums |
|---|---:|---:|---:|---:|---|
| prop_mono | 3.36 | 3.26 | 0.0601 | 1.92 | agree |
| prop_poly | 1.08 | 0.8311 | 0.0655 | 1.25 | agree |
| call_fn | 5.32 | 5.16 | 0.0521 | 2.95 | agree |
| call_method | 3.40 | 3.16 | 0.0842 | 2.59 | agree |
| closure | 2.01 | 2.08 | 0.0865 | 0.9488 | agree |
| alloc | 3.27 | 3.09 | 0.0139 | 2.91 | agree |
| array_iter | 0.9318 | 0.8880 | 0.0295 | 1.04 | agree |
| array_hof | 1.55 | 1.47 | 0.2893 | 0.8722 | agree |
| spread | 7.24 | 6.84 | 0.4515 | 3.03 | agree |
| try_catch | 2.45 | 2.04 | 1.39 | 2.18 | agree |
| vdom | 3.38 | 2.51 | 0.2553 | 1.44 | agree |
| richards | 3.46 | 3.26 | 0.0650 | 2.33 | agree |
| deltablue | 6.15 | 5.87 | 0.1142 | 3.96 | agree |
| search_regex | 35.1 | 29.5 | 4.80 | 15.5 | agree |
| search_includes | 32.5 | 28.6 | 4.89 | 14.1 | agree |
| search_loop | 22.1 | 18.5 | 4.61 | 10.0 | agree |
| strings | 3.49 | 3.55 | 2.25 | 3.62 | agree |
| map_set | 1.38 | 1.35 | 0.1178 | 0.4772 | agree |
| json | 1.21 | 1.18 | 0.6826 | 0.6501 | agree |
| react_update | 36.8 | 40.0 | 2.09 | 19.7 | agree |
| react_mount | 19.9 | 17.8 | 3.56 | 11.3 | agree |
| num_loop | 3.89 | 3.21 | 0.1243 | 3.43 | agree |
| num_dense | 2.54 | 2.03 | 0.5332 | 1.06 | agree |

## First call, ms (median of repeats)
| kernel | base | candidate | chrome | chrome-jitless |
|---|---:|---:|---:|---:|
| prop_mono | 3.40 | 3.40 | 1.04 | 2.25 |
| prop_poly | 1.40 | 2.20 | 0.9600 | 1.32 |
| call_fn | 5.10 | 4.50 | 1.98 | 6.19 |
| call_method | 3.90 | 3.80 | 2.06 | 2.20 |
| closure | 2.10 | 2.20 | 5.92 | 3.19 |
| alloc | 4.90 | 4.20 | 10.0 | 8.96 |
| array_iter | 1.00 | 1.00 | 1.55 | 1.31 |
| array_hof | 1.80 | 1.70 | 1.59 | 1.04 |
| spread | 9.50 | 8.40 | 10.1 | 5.54 |
| try_catch | 2.50 | 2.10 | 4.77 | 2.98 |
| vdom | 4.40 | 4.10 | 2.82 | 2.16 |
| richards | 3.60 | 3.70 | 8.41 | 3.08 |
| deltablue | 6.70 | 5.60 | 10.8 | 6.79 |
| search_regex | 37.2 | 30.9 | 28.4 | 26.4 |
| search_includes | 37.3 | 30.1 | 45.5 | 26.6 |
| search_loop | 19.0 | 22.0 | 28.0 | 20.2 |
| strings | 3.90 | 4.30 | 15.3 | 7.15 |
| map_set | 2.30 | 1.70 | 0.9800 | 0.8650 |
| json | 1.50 | 1.40 | 1.07 | 1.72 |
| react_update | 54.0 | 54.4 | 26.3 | 27.9 |
| react_mount | 23.5 | 25.5 | 39.5 | 22.0 |
| num_loop | 9.50 | 4.50 | 7.95 | 6.32 |
| num_dense | 3.00 | 2.40 | 2.00 | 1.10 |

## Steady state: geometric mean of time relative to chrome (lower is better)
| group | kernels | base | candidate | chrome | chrome-jitless |
|---|---:|---:|---:|---:|---:|
| page | 16 | 20.4 | 18.4 | 1.00 | 12.6 |
| builtin | 3 | 3.18 | 3.16 | 1.00 | 1.84 |
| react | 2 | 9.89 | 9.76 | 1.00 | 5.47 |
| numeric | 2 | 12.2 | 9.92 | 1.00 | 7.42 |

## First call: geometric mean of time relative to chrome (lower is better)
| group | kernels | base | candidate | chrome | chrome-jitless |
|---|---:|---:|---:|---:|---:|
| page | 16 | 0.9502 | 0.9131 | 1.00 | 0.8416 |
| builtin | 3 | 0.9420 | 0.8599 | 1.00 | 0.8719 |
| react | 2 | 1.10 | 1.15 | 1.00 | 0.7666 |
| numeric | 2 | 1.34 | 0.8252 | 1.00 | 0.6636 |


