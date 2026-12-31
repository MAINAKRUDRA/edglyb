# Stage 3 — exit costs, cold code and automated pages

The tier remains opt-in. BLOOD_JS_JIT=baseline enables execution,
0 disables it, and profile adds clocks. The separate packet worker
has its own enabled flag; use baselineAttempts, not that flag.

## Controls

Linux x64, Blood 0.0.21, clang 18; builds via ./install.sh build
with BLOOD_QUERY_V2_COLD=0. Old-browser uses the 4a2ba9d binary:
git diff --stat 4a2ba9d 27a0bf3 shows only tiergap.mjs. The same
binary ran twice as old-browser and old-AA. Permission is a fresh
2e0b8e6 build; step is the 9b65c46 browser; split is the first
stage 3 build at 188c74c. All five controls used BLOOD_JS_JIT=0.
One interleaved invocation, seven rotating repeats pinned to 4-11,
40 rounds. Ratios of median times, geometric means across page
kernels, followed by paired per-repeat ratios:

old-AA/old-browser: 0.967×; paired repeats 0.864, 0.937, 0.831, 1.096, 1.109, 0.942, 0.848 (median 0.937).
permission/old-browser: 0.895×; paired repeats 0.697, 1.011, 1.039, 0.949, 0.968, 0.872, 0.827 (median 0.949).
step/permission: 1.108×; paired repeats 0.989, 1.039, 1.044, 0.989, 1.180, 0.962, 1.331 (median 1.039).
split/step: 0.945×; paired repeats 1.037, 0.957, 0.947, 0.986, 0.881, 0.964, 0.925 (median 0.957).
split/old-browser: 0.936×; paired repeats 0.715, 1.004, 1.027, 0.926, 1.007, 0.809, 1.018 (median 1.004).

The earlier 27% regression did not reproduce consistently. The step
build took 0.991× old in this run. Permission alone showed no reliable
loss. The linked step build still had a runtime mode argument despite
inline(always); plain never pushed spare frames or counted tier edges.
Specializing the shared arms by type produced separate machine entries
and changed the step/permission gap, but the paired split/step ratios
overlap A/A. Do not assign a precise effect to code layout or to the
flag alone. The final implementation also has a third, cold entry that
only consults the tier on activation, loop and frame boundaries, not on
ordinary fetches. Cold-only decisions do not enter tier_dispatch.

## Browser profile before the new fast paths

Run tiergap with one engine using BLOOD_JS_JIT=profile, then
python3 bench/js/tiergap/profile.py results.json > sites.csv.
JS-STAGE3-SITES.csv contains all nonzero site deltas in one run.
PC is absolute within the page runtime, opcode is expanded for RARE.
A bounded 4096-site hash table has a separate overflow bucket. Ticks
are timestamp-counter units, not ns. Fenced reads immediately before
native return and at the next launcher bracket driver and interpreter
work, including nested work. Not paired if there was no immediate
reentry; timings include profiling overhead. Don't add inclusive
durations of nested calls. Per-reason totals across the 23 kernels:

| Reason | Exits | Paired | Mean ticks/pair |
|---|---:|---:|---:|
| Return |4075554|232217|262.7|
| Unsupported/call |54754352|53500245|849.3|
| Numeric/control |38724505|38723135|274.9|
| Memory |18643083|18643083|339.0|
| Poll |973744|973744|2036.3|

By frequency (% of all exits, including returns):

* react_update: JFCMP 28.1, SCOPED 26.3, SET_SCOPED 5.9, GET 5.7,
  UN 5.5, RET 4.9, strict inequality 4.3, JF 3.5, ENUM_NEXT 2.7.
* react_mount: JFCMP 23.6, SCOPED 23.3, PUT 14.1, RET 8.6,
  SET_SCOPED 5.4, UN 4.9, GET 4.5, strict inequality 2.5,
  BARE_CALL 2.4.
* try_catch: END_TRY 48.9, RESUME 24.6, TRY 24.6. Two deferred
  handlers now survive ordinary native transfers with the owning depth.
* call_method: remainder 37.2, GET 34.0, INVOKE 11.1 and signed
  right shift 10.8. The new guards include positive integer remainder,
  shifts, strict tagged identity, truth tests, scope spills, prototype
  and polymorphic data hits and recorded shape transitions.

## Policy and limitations

A trial is retired after at least 64 side exits if over 10% of its
native attempts missed. Counters follow the executing function across
native transfers. All PC targets and callee metadata are unpublished
before unmapping; surviving callers and suspended frames hold only VM
PCs. Cooldown is 65536 observed edges or calls. Repeated short trials
(<512 attempts) get a shorter 64-event cooldown between outer entries.
The ordinary interpreter runs the remainder of retired activations.
There is no selection by function body, application or source name.

The permission reaches internal calls. Web-native stored callbacks
with a local Off provider still interpret. Isolated worlds, CDP,
worker and frame presence are not vetoes. A cache lease is single-realm:
the activation, function unit and target must match it. Callee metadata
and method epoch/shape checks enforce this during native transfers.
World-specific DOM wrappers and node methods retain the interpreter's
realm and binding checks. Recording coverage bypasses the tier so hits
remain observable. Resumed, async and generator frames stay interpreted;
checkpoint copies exclude all executable state. Checkpointing itself
does not disable later compilation. Switch tables still decline, as
do functions over 65536 code words, large code pools and code-budget
exhaustion. No new native switch, DOM, super, accessor or general
computed-key implementation. String concatenation and complex spread
still rely on ordinary helpers. Never-slower is a goal, not a guarantee.

## Reporter application (Playwright)

Checked out scarabcoder/blood-browser-repo at 33db830, ran npm ci and
added a CDP session and Blood.getJitStats read after stopping the form
timer, before browser.close. Saved text was checked as in the original.
Five alternating cold launches after a warmup, pinned to 4-11,
`node bench.mjs --browser main=/tmp/new0 --browser jit=/tmp/newbaseline --runs 5 --out /tmp/rep4.json`.
Both wrappers exec the same binary with BLOOD_JS_JIT set to 0 or baseline.

| version | plain boot/form/total ms | tier boot/form/total ms |
|---|---:|---:|
| worlds fix, before table reuse |598 / 1318 / 1900|732 / 2682 / 3486|
| also reuse storage and backoff |888 / 1954 / 2831|875 / 2015 / 2896|

All ten measured saves succeeded in each comparison. In the second,
plain stats were zero; baseline median post-form counters: 44,066,423
attempts, 762,013 native calls, 5,691 functions compiled, 95 retirements
and 41.63 ms emission. Before table reuse ~17,467 compilations and
~46.9M attempts. Compare within each pair: host conditions changed
substantially. The final paired median total is still 2.3% slower,
not evidence of an application speedup. The last call-position packing
change for compiler headroom came after this app build.

## Reproduction and checks

* Full builds, no C shim. In addition to regular builds, validate the
  actual application with BLOOD_QUERY_V2_COLD=1 ./install.sh build
  --update-mode off --prefix DIR. The tier cache adds rows to the
  existing vector, not types to Runtime. Packed call positions reuse
  Vec<u64> instead of Vec<(u32,u32)>.
* blood test pkg/engine/js pkg/jsjit: 440 passed. blood check passed.
  jsbench: 29 differential cases plus all 21 non-React scripts with
  sampled exit collections. 107 encoder forms and both templates checked.
  The differential run preceded the cross-turn table-reuse change;
  the standalone warm batch pins its lease throughout.
* Built jsprobe.main separately, used tests/test262/run.py --no-build,
  --jobs 5 --batch 32 and the same paths as stage 2b. Compared
  (path,mode) failures, not just totals: identical 34 failures, 43,091
  passes, 743 skipped with both BLOOD_JS_JIT=0 and baseline. This selects
  tier policy, not unconditional compilation of cold bytecodes. This
  test preceded the final call-position representation change.

## Seven-repeat final browser comparison

Full application cold build succeeded (BLOOD_QUERY_V2_COLD=1,
./install.sh build --update-mode off --prefix /tmp/cold3).
Both plain and opt-in JS smoke runs passed 54/54. The five engines
ran in a single rotating invocation on cores 4–11, 40 rounds, Chrome
151.0.7922.108 stable. All 805 cells completed; all checksums agreed.
Use the same tiergap command for the control and final sets, with
--engines FILE --repeats 7 --ref chrome --out OUT, then
python3 bench/js/tiergap/compare.py OUT. Set BLOOD_JS_JIT=0 for
old-browser and plain; use baseline on the identical new executable
for the third column. Chrome-jitless uses --js-flags=--jitless.

Times are ms per call. B/P is baseline/plain; P/O is plain/old;
smaller is better. Exits/k counts side exits (not normal RET) per
1000 native bytecode attempts, not per 1000 JS operations. There is no
per-fetch counter in the cold interpreter; the old baselineCold field
is reserved and zero. Retired is the sum over all repetitions. Bytes
exclude the shared stubs, maps and data; ns is emission and fixups,
not publication. CDP deltas include the kernel preparation, warm-up
and batches, not only steady state. No primary timing uses TSC mode.

plain/old-browser: 1.014×; paired repeats 0.990, 1.029, 0.993, 0.935, 1.058, 0.994, 1.077 (median 0.994).
baseline/plain: 0.469×; paired repeats 0.464, 0.469, 0.450, 0.467, 0.473, 0.492, 0.484 (median 0.469).

| Group | Engine | × Chrome | × jitless | first × Chrome |
|---|---|---:|---:|---:|
|page|old-browser|23.321|1.620|1.225|
|page|plain|23.647|1.643|1.201|
|page|baseline|11.096|0.771|0.834|
|builtin|old-browser|3.758|1.666|1.149|
|builtin|plain|3.967|1.759|1.166|
|builtin|baseline|3.845|1.705|1.095|
|react|old-browser|11.288|1.624|1.202|
|react|plain|11.941|1.718|1.211|
|react|baseline|11.153|1.604|1.253|
|numeric|old-browser|10.645|1.163|0.909|
|numeric|plain|10.445|1.141|0.929|
|numeric|baseline|4.668|0.510|0.417|

| Kernel | Old | Plain | Baseline | Chrome | Jitless | B/P | P/O | Exits/k | B/op | ns/op | Retired |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
|prop_mono|3.4182|3.5167|0.5253|0.0730|1.8957|0.149|1.029|0.21|84.1|426.6|14|
|prop_poly|2.4889|2.5688|0.3264|0.0755|1.4700|0.127|1.032|0.34|81.2|449.8|7|
|call_fn|5.7750|5.9286|1.4200|0.0600|3.2105|0.240|1.027|0.67|78.2|405.0|7|
|call_method|3.6417|3.6750|1.9263|0.0973|2.4454|0.524|1.009|3.50|89.3|585.7|148|
|closure|2.2474|2.1737|0.7742|0.0799|0.9986|0.356|0.967|4.44|79.7|458.3|28|
|alloc|3.2333|3.3333|1.1813|0.0155|2.7525|0.354|1.031|0.20|85.1|589.6|7|
|array_iter|1.0359|1.0372|0.2046|0.0299|1.3470|0.197|1.001|0.45|86.9|398.1|7|
|array_hof|1.6100|1.7200|1.6360|0.2301|0.9694|0.951|1.068|223.40|82.9|404.4|21|
|spread|7.2250|7.3800|7.4000|0.4827|3.9259|1.003|1.021|68.33|69.9|521.0|67|
|try_catch|2.4933|2.5733|1.1742|1.2400|2.5050|0.456|1.032|4.01|78.1|385.2|7|
|vdom|3.1600|3.1900|3.6222|0.2045|1.6898|1.135|1.009|131.79|83.2|491.0|204|
|richards|3.8091|3.9200|1.1250|0.0755|2.5059|0.287|1.029|1.57|83.9|314.6|60|
|deltablue|6.4571|6.6667|4.4222|0.0778|4.5164|0.663|1.032|3.35|86.9|317.8|259|
|search_regex|32.1000|29.7000|28.8000|3.0165|13.9588|0.970|0.925|77.21|85.4|518.9|14|
|search_includes|33.6000|33.3500|34.7000|4.1619|13.4517|1.040|0.993|77.20|85.5|544.5|14|
|search_loop|20.3000|20.8000|20.4000|3.5322|10.6262|0.981|1.025|77.84|86.3|610.1|350|
|strings|3.5300|3.9200|3.6600|1.9580|3.5215|0.934|1.110|318.88|83.8|414.1|52|
|map_set|1.4421|1.5095|1.5333|0.1128|0.6129|1.016|1.047|202.63|79.3|430.9|129|
|json|1.2100|1.2242|1.1758|0.5254|0.6169|0.960|1.012|83.92|84.6|366.1|15|
|react_update|36.0500|37.3000|32.3500|1.3991|18.4533|0.867|1.035|17.72|85.3|208.4|322|
|react_mount|16.0250|17.3333|17.4333|3.2407|11.8767|1.006|1.082|25.10|86.2|215.8|140|
|num_loop|3.3231|3.2429|0.6169|0.1361|4.5581|0.190|0.976|1.31|82.7|519.6|7|
|num_dense|2.4684|2.4353|2.5571|0.5320|1.3315|1.050|0.987|260.93|83.5|421.8|14|

Weighted: 85.2 bytes and 275.5 ns per static bytecode.

The plain change is within the 2% target on the point estimate but
the host does not resolve a 2% difference reliably. Baseline is 2.13×
plain on page code. It beats the 0.8× jitless goal but misses 9×
Chrome. React as a group is 1.07× faster, not 2×. Six kernels have
slower medians, led by vdom (+13.5%); all six are inside their
individual observed A/A min–max bands. Those bands are wide (e.g.
vdom 0.586–1.344), not proof of no regression. Keep opt-in.

A follow-up one-repeat profile of the same two React programs showed
the bottleneck shifting. Including RET packets, update: RET 47.0%,
BARE_CALL 34.0%, UN 13.9%, EXIT 3.9%, JFCMP 1.0%. Mount: RET 53.8%,
BARE_CALL 22.5%, DEL 10.3%, UN 8.7%, EXIT 2.8%, CALL 1.6%.
Investigate interpreted callees under retired parents, native call
boundaries and DOM callbacks next. Costs of some built-ins still
include full fallback; strict cost parity has not been demonstrated.

Final cold binary reporter confirmation after packing, identical
five-run protocol: plain 586/1194/1781 ms vs baseline 598/1320/1883
ms (boot/form/total), +5.7% total. CDP medians: 44,066,423 attempts,
762,012 native calls, 5,691 functions compiled, 30,296,101 compile ns,
95 retirements. Plain reported zero for all five. Both comparisons
after reuse show a remaining form regression, despite confirmed entry.
