# A baseline for register bytecode

Linux x86-64 experiment, **opt-in**. Run the browser with
`BLOOD_JS_JIT=baseline` (0 for interpreter). This is separate from the
packet worker. Use Blood.getJitStats: baselineAttempts, baselineCalls and
baselineCompileNs are cumulative; enabled refers to the old worker.
Do not enable on untrusted pages without independent validation of the
emitter, guards and lifetime protocol.

    blood build jsbench.main -o /tmp/jsbench
    taskset -c 4-11 /tmp/jsbench baseline file.js 20
    node bench/js/baseline-test.mjs /tmp/jsbench
    (cd bench/js && python3 -c 'import run; run.fetch(True)')
    taskset -c 4-11 python3 bench/js/all.py /tmp/jsbench 1 gc
    taskset -c 4-11 python3 bench/js/all.py /tmp/jsbench 16
    /tmp/jsbench codegen file.js setup.js sizes   # code size by opcode, compile time, hash of all code
    python3 bench/js/encodings.py
    python3 bench/js/abi/templates.py

The file evaluates to a repeatable zero-argument function. Setup, three
plain warmups and three generated-mode warmups precede paired calls.
The expected result stays rooted across the generated call. SameValue
distinguishes signed zero and accepts NaN. Whole factories are unchanged;
all.py adds both Node modes. GC mode forces full collection at the first
three exits of each eligible entry and every 4096th thereafter, never
inside a no-GC boundary. Output after the checksum: interpreter and tier
ns/call; total compile ns (emission/fixups only), static instructions and
code bytes; attempts; exits for RET, unsupported/call, numeric/control,
memory and fuel; reserved cold field (zero, no per-fetch charge); native pushes including tail
reuse; native pops. Counts cover timed calls, compilation includes warmup.
Shared stubs and mapping costs are not in per-function code metrics.

## Execution

RunGenerated is in the jsjit namespace on the engine side of the package
boundary because its signatures need js.Value and js.Frame. The browser, jsprobe and jsbench
privileged roots declare typed indirect entry and provide Generated.
The page root checks platform and mapping policy. Off never publishes or
executes. As in the permission merge, stored native callbacks may install
Off locally. Synchronous entries which retain the permission share the
cache, with a new return floor. Leaf, scalar, array and other existing
helpers that bypass dispatch are not generated dispatches.

dispatch selects the ordinary loop or a cold specialization that checks
only at entry, calls, returns and backedges. The driver starts when a
published target exists. All variants share the same dispatch_mode arms.
A step reads the predecoded descriptor instead of fetching code again. In step mode the second fetch instead saves the live
PC and yields EMPTY, including after a push, return or taken jump. Actual
throws pass through the original unwind_frames handler search. Coverage
recording uses ordinary dispatch. Interpreter-only and cold cases include
resumable functions, cross-realm activations and switch tables. Merely
having other realms or a CDP session is not a veto.

Three observed calls/backedges trigger compilation, including OSR at a
loop latch. A high side-exit rate retires a trial; see JS-STAGE3.md. Heat, PC targets and function metadata
live in the Runtime, not JS objects. The outer dispatch owns mappings
through nested calls and releases on return or throw; the benchmark pins
across a batch. The backing tables and cooldowns, but never executable
addresses, can be reused on the next outer entry. Runtime.trade swaps the tier with its owner; checkpoints start
empty. Publication is private RW then RX, never RWX. The compiler accepts
VM-produced code, not arbitrary supplied bytecode. Register slots are
verified against the function window. The index of every object, string or
scope taken from a register is checked against the heap's length before it
is used. Words at a fixed offset inside a cell whose shape or class was
just compared need no check of their own, nor does a cell's own list.
Bump allocation checks
the whole reservation before writing and updates handed at exit. Guards
for lazy closures, scope slots, array holes and frozen stores, shape,
prototype epoch and constructor prototype data slots precede commit.

## SysV contract

Entry receives full stack (RDI, RSI), heap (RDX, RCX), fuel R8, mutable
control R9 (length at rsp+8), frame suffix above the return floor
(rsp+16/+24), function descriptors (+32/+40) and trusted PC targets
(+48/+56). All lengths are elements. The launcher rebases RDI using
control[11] and jumps to control[12]. The legacy Code.run probe is not
this ABI. Result RAX: absolute PC in high 32, reason in bits 24..31,
remaining fuel below. Debt goes in as zero and is preserved on exit.
No slice borrow survives a poll, callback, exception or collection.

Runtime.tier is packed to fit the Blood access-analysis budget. Rows:
control, descriptors, absolute indexed code targets, heat, mapping/size
pairs, predecoded exits and installed function IDs. Control word 0
sums attempts on release; 1/2 and 42/43 are two deferred handlers
(owner depth and PC+1, saved environment), published before slow paths;
3..7 are relative frame depth, top, stack limit, handler depth and global;
8 call mode, 9/10 native calls/returns, 11/12 entry base/target, 13 exit
PC, 14 epoch, 15 realm, 16/17 call/return stubs, 18/19 bump and end.
20..24 exit totals, 25 reserved, 26 stress, 27 pin, 28 realm, 29..31
bytes/time/instructions, 32..34 launcher and shared templates. 35 is
the lease flag, 36/37 are profiling stamps, 38..41 functions compiled,
entries, retirements and retired attempts. From 44 on, four words per
function hold attempts, entries, misses and mapping index.

The attempts word counts **blocks entered, not bytecodes**: one when a call
enters the function (at the bytecode after the copied arguments, which every
call passes) and one at each loop back-edge. A retirement rule must compare
exits with blocks: at about 700 instructions an exit and 110 saved per
bytecode, a function is worth keeping up to roughly two exits per block.
Blocks alone can't tell a loop of five bytecodes from one of a hundred, so
no ratio suits both; `BLOCK_LENGTHS` in baseline.blood makes each block add
its length instead, at the same cost, which fits a rule in bytecodes.
With `BLOOD_JS_JIT=profile` the word counts every bytecode as it used to,
since the profile divides by it and subtracts exits from it.

Words 1/2 and 42/43, the waiting handlers: the low half of the first word
is the TRY's position plus one (21 bits), then how many handlers of
`rt.handlers` to drop before this one is pushed (10 bits), then whether it
is a FINALLY. The upper half is the owner's depth; with depth zero the word
is only a number of handlers to drop, for an END_TRY whose TRY the
interpreter ran. Only baseline_publish_handler reads the format; the driver
still passes any nonzero word to it, 42 first.
Descriptors use eight words: start/regs, first_site/prefix, realm/mode,
constructor shape, spill offset, prototype, new object header, reserved.

Frame is repr(C), 56 bytes. Offsets 0..36 by four: window, args, handler,
pc, base, func, dst, argc, flags, realm. Boxed new_target at 40,
caller_realm at 48 and first_site at 52. During a synchronous borrow up
to four spare vector slots are exposed. Depth is explicit in control;
on exit truncate to live depth before anything can observe roots. GC
continues to scan frame.new_target directly, without a second root list.
A full suffix exits rather than growing under a live pointer.

CALL, BARE_CALL and INVOKE validate kind, realm, fuel, capacity and
published metadata. Copy the available argument prefix and initialize
the fixed registers. Method hits reload the function; a miss runs the
ordinary arm. Sloppy nullish substitution uses the realm global; boxing
exits. Modes in a descriptor: 1 strict, 2 sloppy, 3 arrow (global), 4 arrow
of a module (undefined); 0 can't be called from compiled code. Eligible
strict tail calls slide arguments and initialized prefix
down to the current private window. NEW handles warmed ordinary
constructors with an own data prototype and six-word instance shape;
other constructors exit. RET checks flags and handler depth, substitutes
the receiver for a primitive ordinary constructor result, and resolves
the caller PC through the trusted table. No native return address lives
in the JS stack or frame. See bench/js/abi for annotated reference
assembly; templates.py checks the fixed bytes against clang/objdump.
The runtime emits and publishes code in Blood without an external tool.

## What an instruction compiles to

pkg/jsjit/x64.blood is the only place that knows encodings; the compiler
uses its named operations. bench/js/encodings.py assembles every form with
clang and generates x64.tsv and x64_forms_tests.blood from it.

* The usual case is inline. Tags are compared in memory (`cmp dword
  [rdi+slot*8+4],tag`), which takes no register and no shift.
* Slow paths follow the function and jump back in. Longer ones are
  routines behind the code, called with values in RAX and RSI: ToBoolean,
  equality, conversion to double and int32, boxing, addition with ropes,
  typeof, property lookup, extending an array, Map and Set probes. A set
  carry flag means no and nothing changed; the instruction then leaves.
  Constants (EMPTY, UNDEFINED, the int tag ...) sit behind the routines.
* Each bytecode stands alone. Any of them can be entered after an exit, so
  nothing learned about a register survives to the next one.
* A site compiles to the shapes it has seen. The values in the activation
  that made the function hot, followed through MOV, GET, SCOPED and TOP,
  give guesses for sites that have seen none and for callees that are
  built-ins; the code compares before relying on one.

### Lookup table

lookup.blood keeps facts about pairs of shape and key in a cell of raw words
in the heap: offsets, addresses on prototypes with their epoch, transitions,
own and inherited presence, and the steps of a for-in walk. Every property
instruction falls back to it, so a site that was empty when its function was
compiled, or has more shapes than an inline cache holds, no longer leaves
each time: the first exit adds the entry (`learn`, called by the single-step
dispatch) and all sites use it from then on.

### What still leaves

Native functions without an inline form (all of the DOM, string methods:
their text is outside the heap), DOM getters and setters, `delete` of a
property that exists, typed array elements (their bytes are outside the
heap), text that has to be compared or converted, growth of a list, class
construction, generators and async functions.

A callee whose first_site is -1 is a built-in with internal text (JS-SELFHOST.md): a tail site pushes a frame for
it, so error stacks keep the caller. Instructions from 144 on are its own and are lowered in selfhost.blood.

## Still needed

Persistent code ownership across page turns, tighter memory budgets,
adaptive fallback for high exit rates, more polymorphic sites, and
effect-bearing stored callbacks. Before optimizing, measure dispatch
bypasses separately and add deoptimization maps and explicit safepoints
against this same frame/stack representation. Stage 2a's historical
census and limitations are in JS-STAGE2A.md.
