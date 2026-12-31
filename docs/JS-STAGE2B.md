# Stage 2b — whole-program measurements

**1.61× geometric mean over 21 kernels**, below the 2.5× goal.
call_fn, closure and alloc cleared their targets. Richards, DeltaBlue
and vdom did not. Eight measured slowdowns: call_method, spread,
try_catch, vdom, search_loop, strings, map_set and json. This is not a
default-on recommendation. Plain interpretation was 3.0% slower by
geometric mean; A/A moved 8.6% in the opposite direction. An earlier
intermediate build measured 9.1% slower. No proof of interpreter parity.

## Standalone

Blood 0.0.21, clang 18, AMD EPYC Linux x64; Node v24.22.1. Same full
factory text including complete Octane bodies. Three pinned invocations
with builds stopped, alternating previous jsbench (stage 2a) and new.
For each, medians of averages across 16 calls, ns per full invocation.
New I and Native tier alternate within one process on the same heap.
The old and new builds also differ by the merged service threading.
A/A is second/first invocation of the old interpreter. Do not equate
small movements with signal. All results agreed with both Node modes.

Native % = (attempts minus side exits) / (attempts plus cold steps).
Calls included. Normal return packets are not side exits. Exits/k uses
the same denominator. Counts cover dispatch, not operations bypassed by
existing native or leaf helpers. Calls and returns are totals across 16
calls (tail reuse counts as a call; slow pushes can return natively).
Compilation cost is the sum of median per-kernel emission and fixup times
divided by static instructions, including warmed callees. Does not
include mapping, metadata, shared templates or cold driver overhead.

| Kernel | Old I | New I | Native tier | × I | Jitless | Node | Native % | Exits/k | Calls | Returns |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
|prop_mono|2064238|2178285|317615|6.86|855410|121638|99.98|0.21|0|0|
|prop_poly|1597397|1579145|186881|8.45|580706|53109|99.97|0.30|0|0|
|call_fn|4094268|3702357|849923|4.36|1295059|69155|99.93|0.67|1275000|640000|
|call_method|2357842|2239586|2431393|0.92|1295010|156561|87.43|125.72|531038|640000|
|closure|1358913|1452633|468190|3.10|418941|96171|97.17|28.33|318752|320000|
|alloc|2143548|2312522|803978|2.88|1304412|98521|99.98|0.18|0|0|
|array_iter|610622|604828|117681|5.14|562844|189345|99.96|0.45|0|0|
|array_hof|1009800|1018829|1003243|1.02|361260|203065|66.95|330.45|0|0|
|spread|5044220|5206908|6011520|0.87|1418413|320177|71.53|284.68|48000|48000|
|try_catch|1328452|1780731|2931579|0.61|1113895|906503|78.80|212.00|319112|314992|
|vdom|2009608|2242261|2655257|0.84|1159681|550455|79.13|208.74|100576|100960|
|richards|2560335|2642664|1109996|2.38|1182496|167314|97.76|22.36|556197|647552|
|deltablue|4112267|4457865|3397342|1.31|2200337|337812|94.15|58.45|1545056|1808048|
|search_regex|17798588|17203510|16405386|1.05|5270448|2078879|79.25|207.54|16|0|
|search_includes|18206048|18681715|17561804|1.06|6733522|2514153|79.13|208.65|16|0|
|search_loop|10664883|11049554|12515230|0.88|5695063|2438704|84.49|155.15|16|0|
|strings|1986929|2071537|3680655|0.56|1829151|922748|54.43|455.72|0|0|
|map_set|915667|815517|1303196|0.63|393370|394383|74.10|258.97|0|0|
|json|838102|800391|904680|0.88|445240|532111|76.47|235.29|0|0|
|num_loop|1834392|2032189|449836|4.52|1703249|106288|99.87|1.31|0|0|
|num_dense|1433743|1485099|1405703|1.06|563898|379984|45.67|543.27|0|0|

Geometric mean speedup 1.610×. Plain interpreter time ratio new/old 1.030, A/A second/first 0.914.
2598 static ops; 72.6 bytes/op, 220.2 ns/op.

## Implementation and limits

* Inspected f86f8b3 and 81ced91; did not adopt parallel roots. Use a
  repr(C) record and bounded spare capacity on the live vector during
  native execution. Reestablish its length and top before any operation
  that can collect. Existing root scan reads new_target in those records.
* Merged 2e0b8e6. Typed RunGenerated is declared on the engine side so
  jsjit need not import js.Value. The service reaches dispatch and nested
  callbacks except explicit Off scopes. A page dispatch owns mappings
  until outer return. jsbench pins across the batch. No native return
  pointers in JS data. See JS-TIERS.md for guards and ABI.
* Kept one dispatch loop with a step mode, rather than a second partial
  interpreter. Generic specialization had very slow build turnaround.
  A large Runtime cache record exceeded Blood access analysis in the
  browser build, so the final cache uses packed vectors. The old runtime
  base and pc mirrors were unused. Checkpoints exclude executable state.
* Initially call_fn returned through the interpreter on every strict tail
  call. Sliding the private argument window handles this without growing
  the stack. The first closure implementation still exited on allocation,
  naming and own INVOKE. Inline bump paths cut unsupported exits from
  ~45,000 to ~78 per invocation. NEW specializes ordinary constructors
  with guarded spill prototype and a six-word receiver. Other shapes,
  unusual arguments/receivers, derived constructors, coverage, cross-world
  and resumable entries have interpreter paths.
* Native coverage alone does not determine speed: DeltaBlue spends ~58
  side exits/k and executes many full frame transitions. The string and
  handler workloads leave much more frequently. Next measure exit cost
  by site, specialize high-frequency misses and consider declining
  unprofitable activations. Do not tune against individual kernel bodies.
* 440/440 engine/js and jsjit tests; 20 differential cases plus 21/21
  whole workloads in sampled forced-collection mode. test262 sample,
  Off provider: 43,091/43,125 passed and 743 skipped. Same 34 failures
  by path and mode as before. Probe built separately with --no-build;
  it predates the last generated-only constructor/closure additions.
  The sample is not a conformance claim for opt-in generated code.

Reproduce with the commands in JS-TIERS.md. For the timing table save
three all.py JSONL files per binary as OLD.1 ... OLD.3 and NEW.1 ...
NEW.3 and run python3 bench/js/report.py OLD NEW 3.

## Browser: Chrome stable 151.0.7922.108, pinned cores 4–11

Base: prior browser without service threading. Plain: new binary with BLOOD_JS_JIT=0. Candidate: same new binary with BLOOD_JS_JIT=baseline. Three rotating repeats. All checksums agree. The earlier packet-worker enabled flag is false: new baselineCalls on call_fn was 31,317,712 in repeat one.

base: 22.50× Chrome, 1.89× Chrome jitless, 1.000× base time, 0.789× plain time.

plain: 28.52× Chrome, 2.39× Chrome jitless, 1.268× base time, 1.000× plain time.

candidate: 13.93× Chrome, 1.17× Chrome jitless, 0.619× base time, 0.488× plain time.

The plain browser regressed materially. This comparison includes permission threading and binary layout changes, not just frames. Do not infer interpreter neutrality from the standalone A/A spread. Both JS smoke modes passed 54/54 and blood check passed.

## Steady state, ms per kernel call (median of repeats)
| kernel | base | plain | candidate | chrome | chrome-jitless | checksums |
|---|---:|---:|---:|---:|---:|---|
| prop_mono | 2.65 | 2.93 | 0.3213 | 0.0600 | 1.69 | agree |
| prop_poly | 2.27 | 2.45 | 0.2241 | 0.0707 | 0.8455 | agree |
| call_fn | 5.16 | 4.94 | 0.9209 | 0.0513 | 1.78 | agree |
| call_method | 2.96 | 3.24 | 3.01 | 0.0725 | 1.95 | agree |
| closure | 1.93 | 2.02 | 0.6175 | 0.0761 | 0.6788 | agree |
| alloc | 2.71 | 3.22 | 0.6862 | 0.0127 | 1.58 | agree |
| array_iter | 0.8325 | 0.9186 | 0.1376 | 0.0260 | 0.6893 | agree |
| array_hof | 1.18 | 1.51 | 1.58 | 0.2018 | 0.5233 | agree |
| spread | 5.52 | 6.40 | 9.65 | 0.2520 | 1.80 | agree |
| try_catch | 1.87 | 2.28 | 3.87 | 1.02 | 1.63 | agree |
| vdom | 1.93 | 3.04 | 4.14 | 0.1571 | 1.20 | agree |
| richards | 2.59 | 3.59 | 1.58 | 0.0504 | 1.68 | agree |
| deltablue | 4.82 | 6.03 | 4.30 | 0.0492 | 2.58 | agree |
| search_regex | 18.1 | 33.2 | 19.0 | 1.99 | 10.4 | agree |
| search_includes | 18.4 | 32.1 | 25.6 | 2.76 | 10.4 | agree |
| search_loop | 13.3 | 21.6 | 25.8 | 2.71 | 6.44 | agree |
| strings | 2.80 | 3.01 | 6.52 | 1.12 | 2.09 | agree |
| map_set | 0.9455 | 1.38 | 2.06 | 0.0792 | 0.3909 | agree |
| json | 0.8660 | 1.03 | 1.11 | 0.3963 | 0.4176 | agree |
| react_update | 28.6 | 33.0 | 67.5 | 1.06 | 9.24 | agree |
| react_mount | 10.2 | 19.0 | 36.4 | 1.94 | 5.49 | agree |
| num_loop | 2.31 | 3.02 | 0.5868 | 0.0987 | 2.56 | agree |
| num_dense | 1.68 | 2.63 | 2.78 | 0.3984 | 0.8841 | agree |

## First call, ms (median of repeats)
| kernel | base | plain | candidate | chrome | chrome-jitless |
|---|---:|---:|---:|---:|---:|
| prop_mono | 3.10 | 3.50 | 0.4000 | 1.56 | 1.62 |
| prop_poly | 1.70 | 2.50 | 1.40 | 0.9850 | 1.17 |
| call_fn | 5.40 | 4.40 | 1.10 | 2.46 | 2.37 |
| call_method | 3.60 | 4.00 | 3.70 | 2.06 | 1.67 |
| closure | 2.00 | 1.70 | 0.8000 | 8.93 | 1.74 |
| alloc | 3.50 | 4.50 | 2.40 | 3.69 | 5.63 |
| array_iter | 0.9000 | 1.00 | 0.2000 | 1.25 | 1.25 |
| array_hof | 1.70 | 1.80 | 1.60 | 0.8800 | 0.9100 |
| spread | 7.20 | 8.60 | 10.5 | 7.99 | 6.53 |
| try_catch | 2.40 | 2.90 | 4.10 | 2.04 | 2.12 |
| vdom | 3.30 | 4.10 | 6.30 | 2.16 | 1.93 |
| richards | 3.70 | 4.40 | 4.90 | 1.95 | 1.91 |
| deltablue | 4.40 | 6.60 | 6.90 | 3.73 | 3.50 |
| search_regex | 19.1 | 33.8 | 20.9 | 9.51 | 13.4 |
| search_includes | 21.9 | 32.5 | 18.7 | 13.3 | 12.9 |
| search_loop | 10.7 | 20.3 | 21.7 | 9.71 | 15.3 |
| strings | 3.90 | 4.20 | 7.20 | 6.23 | 4.27 |
| map_set | 1.50 | 2.10 | 2.60 | 0.9250 | 0.6950 |
| json | 0.8000 | 1.40 | 1.40 | 1.26 | 0.9400 |
| react_update | 23.1 | 31.3 | 76.8 | 9.92 | 14.5 |
| react_mount | 16.5 | 22.1 | 49.1 | 14.7 | 14.6 |
| num_loop | 2.00 | 3.30 | 0.7000 | 3.09 | 4.58 |
| num_dense | 1.80 | 3.00 | 3.20 | 0.7850 | 1.05 |

## Steady state: geometric mean of time relative to chrome (lower is better)
| group | kernels | base | plain | candidate | chrome | chrome-jitless |
|---|---:|---:|---:|---:|---:|---:|
| page | 16 | 22.5 | 28.5 | 13.9 | 1.00 | 11.9 |
| builtin | 3 | 4.03 | 4.95 | 7.53 | 1.00 | 2.13 |
| react | 2 | 11.9 | 17.4 | 34.5 | 1.00 | 4.96 |
| numeric | 2 | 9.94 | 14.2 | 6.44 | 1.00 | 7.59 |

## First call: geometric mean of time relative to chrome (lower is better)
| group | kernels | base | plain | candidate | chrome | chrome-jitless |
|---|---:|---:|---:|---:|---:|---:|
| page | 16 | 1.28 | 1.58 | 1.01 | 1.00 | 0.9504 |
| builtin | 3 | 0.8624 | 1.19 | 1.53 | 1.00 | 0.7255 |
| react | 2 | 1.62 | 2.18 | 5.08 | 1.00 | 1.20 |
| numeric | 2 | 1.22 | 2.02 | 0.9617 | 1.00 | 1.41 |

