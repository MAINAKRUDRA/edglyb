# Built-ins that call back, as bytecode

With the tier on (`BLOOD_JS_JIT=baseline` or `opt`) the built-ins below run from JavaScript that ships in the
engine, so the tier compiles their loop and calls the callback like any function. With it off they are the natives
they always were.

`Array.prototype`: forEach, map, filter, some, every, find, findIndex, findLast, findLastIndex, reduce, reduceRight,
flatMap, sort, toSorted. `Map.prototype.forEach`, `Set.prototype.forEach`.

`pkg/engine/js/selfhost.blood` has the texts, their little language (a table at its top), the interpreter's side of
its instructions and what compiled code does for them. A name like `$element` is an instruction chosen when the text is
compiled, never a lookup, so a page can't intercept it. The compiler refuses a text that names anything else.

## How a native becomes a closure

A realm gets natives only. Their cells have room for a closure (`Def.text`). On its third call, or the first with 64
elements or more, `selfhost` parses and compiles the text and rewrites the cell: same object, same properties and
shape facts, class function instead of native. `Func.first_site` is NIL for the functions of a text, which have no
property sites. By that the rest of the engine leaves them out of error stacks, `caller`, script lists and coverage,
prints `[native code]`, and never lets one take its caller's frame in a tail call.

## When the native still runs

Each text begins with `$native()`. It hands the call to the native

- where the tier is off or can't run: a native up the stack that provides `RunGenerated.Off`, coverage, another realm;
- while the function itself was retired and waits;
- when the callback isn't a compiled function of the realm, or one not seen yet: bound, native, async, refused or given
  up by the tier. The loop would leave compiled code for each element, which costs more than the native.

`$sort()` also wants an ordinary array of 32 to 1,000,000 elements and a comparator the native has no shortcut for: not
`x - y`, nor `x.k - y.k` while the first two are small integers. A sort looks at its comparator again between runs, and
`$finish` lets the native go on from its state.

## What compiled code needed

- `baseline.blood`: one line sends instructions from SH_NATIVE on to `selfhost_lower`, which is in selfhost.blood and uses
  the operations of `Lower`; ten names there are open to the package for that.
- The call stub (`bench/js/abi/native.s`): a callee with first_site -1 is pushed although the site is a tail call, and
  mode 4 gives arrow functions of modules an undefined receiver. `tier_driver.blood` has one line for that mode.
- `break` and `continue` that pass no handler or scope are a jump (`jump_out` in bytecode.blood).

## What a callback costs

In user instructions, from the loop, through entry, body and return, to the next element. forEach with an empty callback:
238. The hand-written loop: 272, of which 67 are the loop without the call. The native took 514. No driver takes part.

## Left native

- Typed arrays: their data isn't in the JS heap, so every element leaves compiled code; the hand-written loop is
  slower there than the native.
- Array.from with a function: mostly called on `{ length }`, a Set or a NodeList, whose elements leave too.
- replace, JSON.parse revivers, promise reactions, listeners, accessors: they enter through `enter_directly` in
  call.blood, one function in place of apply, execute and push_frame for a compiled function of the realm.

## Checks

    blood test pkg/engine/js pkg/jsjit
    node bench/js/selfhost-test.mjs jsbench [gc]          # against the natives and node, also under forced collection
    node bench/js/callbacks.mjs base=OLD new=NEW          # ns per callback, the method and the loop
    node bench/js/tiergap/instructions.mjs --engines F    # instructions per kernel call
    BLOOD_JS_JIT=baseline jsbench realm 400               # median and fastest ns, heap bytes of an empty realm

A test262 file calls a method once or twice, which doesn't reach the text. Add a harness file that calls each method
on 70 elements twice.
