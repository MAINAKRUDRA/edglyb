# Stage 2a — bench results, Linux x64

The native array iterator reached 5.17× interpreter speed, up from
0.68×, with 0.45 side exits per thousand attempts instead of 374.
The handler control record, dense NEXT, interned-string comparisons
and sign check on zero products removed the per-row exits. This is
not a general 90% result: only five kernels clear 90% excluding calls.
Compiled callees, prototype loads, TOP fast paths, transitions, bump
allocation, general typeof and boolean equality are not delivered.
They need more work; in particular this entry only sees one register
window, not an allocator, epoch, frame table or nested callbacks.
No object shapes, allocators, dispatch, frames or call path were edited.

One warmed execution of each non-React factory, no setup counts.
Richards and DeltaBlue use the full pinned fixture bodies. The private
counting interpreter includes JS frames pushed in its dispatch loop.
A builtin entering a fresh interpreter, e.g. a map callback, bypasses
it. Fused helpers do not fetch bytecodes either. Thus this is a dispatch
census, not a complete trace of reentrant execution. Bucket 126 is
expanded to its subopcode; four RARE SWITCH (133) fetches in DeltaBlue.

Coverage estimate = successful native attempts including RET divided
by counted interpreter fetches excluding call/construct/invoke forms.
The complement includes interpreted callees and permanent handoffs,
not just guard misses. Before is ec0eb8e. Exits/k includes calls but
not RET, per 1000 attempted native instructions. This explains why
search_loop can have both high non-call coverage and many exits.
Ratios are interpreter or node --jitless time divided by baseline time.
After: medians of three pinned runs of ten calls, three warmups. Setup
and mapping excluded. Checksums matched. Small cells are noisy.
Size and compile cost use all 21 entry functions, not their callees.
The shared per-reason return blocks, cold edge stubs, compact slot
displacements and reserved buffers reduced size but missed 50 B and
500 ns targets. Further work: move duplicate FP conversions out of
line and measure repeated compilation with reusable assembler storage.
Do not infer browser performance from the bench.

## Dynamic profile: 7036578 fetches
|opcode|count|%|
|---|---:|---:|
|GET|1093177|15.54|
|MOV|874259|12.42|
|ADD|619054|8.80|
|JFCMP|422594|6.01|
|LOAD|363234|5.16|
|SCOPED|337441|4.80|
|INVOKE|337166|4.79|
|LOOP_LT|298818|4.25|
|JMP|295905|4.21|
|RET|226810|3.22|
|XOR|220497|3.13|
|INDEX|193995|2.76|
|OR|173391|2.46|
|STEP_LOCAL|172733|2.45|
|PUT|134359|1.91|
|AND|120669|1.71|
|BARE_CALL|114325|1.62|
|JT|96083|1.37|
|TOP|85626|1.22|
|JF|82749|1.18|
|GE|69245|0.98|
|END_TRY|63687|0.91|
|CALL|62289|0.89|
|RECORD|48009|0.68|
|FINALLY|44000|0.63|

## Coverage and timing

|kernel|fetches|before %|after %|exits/k|interpreter ns|baseline ns|jitless ns|vs I|vs J|B/op|ns/op|
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
|prop_mono|760285|99.98|99.98|0.21|3397003|566231|1567450|6.00|2.77|78.9|1440.3|
|prop_poly|520285|99.97|99.97|0.30|2330619|344582|1352910|6.76|3.93|70.7|1215.8|
|call_fn|700004|25.78|25.78|200.78|5169869|5182876|2144158|1.00|0.41|52.2|1649.0|
|call_method|431192|0.00|53.37|241.34|3497954|5078192|1885564|0.69|0.37|70.8|743.0|
|closure|150005|34.60|34.60|307.97|2347899|3349388|836143|0.70|0.25|54.2|1271.9|
|alloc|460005|86.94|86.94|130.60|5106060|3159764|2128039|1.62|0.67|67.2|1344.9|
|array_iter|220076|62.59|99.96|0.45|896950|173460|1031387|5.17|5.95|79.5|1286.8|
|array_hof|94|1.22|60.98|468.09|2058259|1992300|813332|1.03|0.41|45.2|677.1|
|spread|234009|0.01|0.01|382.35|8762314|8179404|2359430|1.07|0.29|35.7|699.0|
|try_catch|382510|0.00|0.00|200.00|2164703|2170462|2082720|1.00|0.96|52.6|859.3|
|vdom|216551|0.04|0.04|229.17|3482568|3964235|2929174|0.88|0.74|64.4|791.0|
|richards|547095|0.00|0.00|500.00|4054454|3640663|2014040|1.11|0.55|18.0|3356.3|
|deltablue|626521|0.00|0.00|500.00|6987053|6709584|3985747|1.04|0.59|18.0|2383.0|
|search_regex|527|0.00|1.27|666.67|40916945|38914734|13917550|1.05|0.36|30.6|886.1|
|search_includes|523|0.00|0.85|714.29|38731020|40156364|20306298|0.96|0.51|34.4|1114.0|
|search_loop|931523|91.14|99.94|154.99|20077972|20874270|15935274|0.96|0.76|57.8|521.6|
|strings|172255|0.01|63.24|455.72|3480408|6004247|2439571|0.58|0.41|73.5|578.4|
|map_set|83082|0.00|79.44|232.84|1471259|1417175|921561|1.04|0.65|51.8|426.6|
|json|17|73.33|73.33|352.94|2131208|1513103|797056|1.41|0.53|68.2|967.6|
|num_loop|600006|99.87|99.87|1.31|3001837|582251|3272523|5.16|5.62|74.7|2586.7|
|num_dense|13|30.00|30.00|769.23|2724477|2504309|1876664|1.09|0.75|38.5|2125.5|

624 static bytecodes: 58.4 bytes and 939.0 ns per bytecode.

## Per-kernel raw opcode counts (decimal opcode, RARE expanded)

    prop_mono 0:120040 1:83 2:120000 12:80000 25:40000 30:160040 31:40000 32:40000 43:1 82:80040 117:40 118:40000 127:40041
    prop_poly 0:120040 1:83 2:40000 12:40000 25:40000 30:80040 32:40000 43:1 82:80040 117:40 118:40000 127:40041
    call_fn 0:80000 1:80003 2:59999 3:20001 11:80000 25:19999 26:40000 43:40001 82:80000 115:80000 117:40000 127:80001
    call_method 0:41021 1:21711 2:42000 4:26680 6:23000 9:6680 12:20000 25:20666 26:1000 30:74380 31:21332 32:20000 36:1 41:21000 42:1000 43:27347 45:1332 82:1000 114:20000 117:1020 118:20000 127:20022
    closure 0:20000 1:3 2:5000 11:5000 12:5000 30:5000 40:15000 41:5000 43:10001 45:5000 66:5000 67:5000 82:10000 83:10000 84:5000 111:15000 114:10000 115:5000 116:5000 117:5000 127:1
    alloc 0:140000 1:20003 2:80000 12:20000 30:120000 36:20000 43:1 116:40000 117:20000 127:1
    array_iter 0:20000 1:13 2:6670 3:13330 4:6670 12:1 25:26670 30:46670 43:1 55:20000 56:10 57:20010 77:20010 79:20000 82:10 117:10 127:20001
    array_hof 1:7 2:4 12:4 25:4 30:12 40:12 41:12 43:1 48:1 64:5 66:4 67:4 82:13 83:5 84:1 127:5
    spread 0:48000 1:30006 2:3000 12:3000 29:6000 30:18000 32:6000 35:3000 36:9000 37:12000 38:3000 39:9000 43:3001 45:6000 55:3000 56:3000 57:9000 58:3000 59:3000 61:15000 69:3000 72:3000 74:3000 75:3000 79:3000 80:3000 82:6000 112:3000 114:3000 115:3000 116:3001 117:3000 127:1
    try_catch 0:40313 1:60942 2:20000 3:313 11:20000 12:1 13:20000 25:19687 30:626 42:313 43:19688 44:313 54:20000 55:39687 74:313 75:313 79:20000 80:20000 82:20000 115:20000 117:20000 127:20001
    vdom 0:27983 1:27982 2:9 4:3 6:3 12:3 22:2703 24:9912 25:5406 26:4 27:2707 30:39695 32:18015 36:7 37:8 38:4 40:4 41:3619 43:6311 45:16 46:4 69:4 74:4 75:3613 76:7212 82:6322 83:4 84:4 113:12618 115:6314 116:8 117:6306 127:29744
    richards 0:11692 1:17082 2:931 9:999 11:12669 12:4731 13:497 14:10115 15:10671 25:21921 26:10671 27:10671 30:166748 31:50687 32:4252 33:942 41:5342 42:30 43:40488 45:10902 66:5186 67:5186 74:17476 75:41316 114:35123 115:1 118:936 127:49830
    deltablue 0:27536 1:31113 2:2788 3:233 4:2487 5:33 14:302 15:1823 18:708 20:1205 24:106 25:44432 26:5074 27:2335 30:172191 31:22340 32:207 33:203 41:5154 42:2284 43:79960 45:4294 66:311 67:311 74:3611 75:37226 85:2 114:110279 115:7 117:244 118:15427 127:52291 133:4
    search_regex 0:50 1:56 2:50 12:50 30:105 32:50 40:2 41:53 42:1 43:1 75:52 82:2 83:1 84:1 114:1 115:1 117:50 127:1
    search_includes 0:50 1:54 2:50 12:50 30:105 32:50 40:2 41:53 43:1 75:51 82:2 83:1 84:1 114:1 115:1 117:50 127:1
    search_loop 0:139023 1:40056 2:50 12:50 21:69245 25:52370 26:20000 27:72370 30:182548 32:52420 36:1 40:1 41:52 43:1 75:51 82:40002 114:144261 115:1 117:50 118:52370 127:66601
    strings 0:21000 1:33003 2:33500 4:3000 6:6000 11:3000 25:250 26:6000 30:18500 32:9000 41:18000 43:1 60:6000 82:6000 114:6000 117:3000 127:1
    map_set 0:17510 1:1029 2:5001 12:500 25:4500 27:8000 30:8509 32:4000 41:4000 42:2 43:1 55:1000 56:501 57:1501 72:500 75:2 77:501 79:1000 80:500 82:8008 114:8500 117:8 118:4000 127:4009
    json 0:1 1:1 2:2 12:1 30:5 32:1 41:1 43:1 75:2 82:1 114:1
    num_loop 1:3 2:200000 6:1 13:200000 43:1 117:200000 127:1
    num_dense 1:1 6:1 30:3 40:3 41:3 43:1 82:1
