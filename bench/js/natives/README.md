# What one call of a built-in costs, and how deep callbacks go

    node ops.mjs > /tmp/ops.js        # or arrays.mjs, or dom.mjs
    python3 run.py /tmp/ops.js interp=BIN:0 tier=BIN:baseline kept=BIN:baseline:exit=0

User instructions of one operation in a page, less those of an empty loop; `label=BIN:MODE:BLOOD_JS_TIER`. Needs perf and
`sysctl kernel.perf_event_paranoid=1`. Counts repeat to about 1%.

    python3 depth.py BIN

The levels each way of recursing through a callback reaches, with the tier off and on, and the error it ends with.
