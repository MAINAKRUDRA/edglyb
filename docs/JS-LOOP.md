# The interpreter loop

Everything the compiled tier doesn't run goes through it: every platform but Linux x86-64, cold code, what the tier
refuses or gives up. `hot_run` in `pkg/engine/js/hot.blood` executes the frequent instructions; `interpret_all` in
`interpreter.blood` (`dispatch_mode` when this was measured) knows every instruction and every case, and executes what
`hot_run` hands back. `interpret` starts an activation in the first and goes on in the second.

## Where the instructions went

`dispatch_mode` spent 88 to 153 machine instructions per bytecode, depending on the kernel, not counting its helpers.
From its machine code, for a MOV of 59:

- 43 before any arm began. Three operands were decoded whether the instruction had them or not, narrow and wide form in
  one path; a range test sent the binary operators and JFCMP one way and a jump table the rest another.
- Every register operand loaded the length and the pointer of `rt.stack` again, and compared. A store also looked whether
  the vector is borrowed (`cap == 0`).
- A binary operator chose twice: the arm, then `match k`. GET read four fields of its Site through four checks.
- pc, frame, operands and `base` lived in the machine's stack: one function of 39 KB had more live values than registers.

## What `hot_run` does about it

- The registers of the frame are one slice of 256 values, `regs`, checked when a frame begins or comes back. An operand of
  one byte is inside it by construction, so the compiler drops the check. A bad index elsewhere is a trap as before.
- The first byte with the wide bit selects the arm, 256 ways and one jump. An arm decodes the operands it has.
- It holds little else. The other vectors are read from `rt` where they are used: as local slices they were loop
  variables, stored and loaded on every turn. Fuel and `top` stay in `rt` too.
- An arm changes nothing before it knows that it can finish. Otherwise it returns the pc, and `interpret_all` starts the
  instruction from its operands.
- A call that `interpret_all` makes without a native frame is made without one here, or left to it. A page has 640 native
  frames and 16,000 of scripts: `f.call()` went through `native_window` once, which takes two, and a recursion over a
  list of 1,000 links ended in a RangeError. `depth_tests.blood` has the depth that each way of calling has to reach.
- Whatever needs the whole runtime is out of line: `hot_call` (tail calls, getters without a frame), `hot_native`,
  `hot_make` (cells, and the instructions that are only a call of `slow_op`), `hot_plus`, `hot_index`.
- The usual call is written out in its arm. As a function it was never inlined, and handing it the eleven values cost half
  of the call.
- Most callbacks end in `hot_run` and never enter `interpret_all`.
- With the tier on, calls, returns and back edges ask `heat_event && tier_check` in the same places and words as
  `interpret_all`. Instructions that go to `slow_op` are left to it then: see Stack.

## Things the compiler does

- **A change to one arm moves all others by 1 to 10%.** The arms share one allocation of registers. Refreshing `regs` in
  twenty more arms made every opcode 10% dearer. Inlining the double arithmetic cost 0.5% of the app, moving it all out of
  line 1.5%, folding four checks of the callee into one word 0.4%. Measure the whole table after each change.
- `@inline(always)` holds for one-liners. Larger functions, and those in another shard of the browser build, stay calls.
- A tag test against a constant becomes two 64-bit immediates. The tags pass through `black_box` once per entry, which
  leaves a shift and a compare.
- A type parameter doesn't specialize the loop in the browser: it has one body for all types, with the test at run time.
- jsbench and the browser compile the same source to different code. Trust the browser.

## Measuring

Wall time can't resolve this; user instructions repeat to 0.1%. Report cycles beside them, pinned and interleaved: the
loop runs at more instructions per cycle than the rest of the engine, so it saves fewer cycles than instructions.

    bench/js/loop/measure.py old=PATH new=PATH            # instructions per kernel call
    bench/js/loop/measure.py old=PATH new=PATH --ops      # and per single operation (ops.js)
    bench/js/loop/trace.py JSBENCH script.js              # the machine code each bytecode executes

`measure.py --count ADDRESS` counts bytecodes with a hardware breakpoint on the fetch of an unmodified build.

## Stack

A native that calls back into a script holds the frames of `interpret_all` (3.3 kB) and `hot_run` (0.6 kB) if an
instruction of that activation was handed back before. `tests/smoke/smoke.mjs --js` recurses through every kind of native
with three quarters of the usual stack; run it with the tier on as well.

## Memory: when callbacks ask for a full collection

Scripts called by natives (events, callbacks, every DevTools call) leave garbage that only a full collection can take.
`leave` in heap.blood asks for one once they have allocated as much as is live, and 8 MB at least: the rule that growth of
the heap follows too (`gc_at`). Before it was a quarter of what is live, which on a page with 25 MB alive marked them for
every 8 MB allocated.

It is a choice of memory against time. On the reporter's app flow at default settings: 5 collections for 8, the
collector's share of all cycles 6.4% for 10.0%, the heap 61 MB at its peak for 42, and the largest process 212 MB for 186.
