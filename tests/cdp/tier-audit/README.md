# The compiled tier, attacked

Scripts of the audit of 7ebedb88. Each runs the browser with the tier off and on and compares, or measures what one of them does.
BROWSER is a release build of app.main, PROBE one of jsprobe.main. Node 24; `npm ci` in tests/cdp for playwright.mjs.

| Script | What it shows |
|---|---|
| `dead-builtin.mjs BROWSER` | a built-in that dies while compiled code names its cell |
| `client.mjs BROWSER [name]` | coverage, debugger commands, stacks, heap limit, profiles, endless loops |
| `inspect.mjs BROWSER [name]` | side-effect checks, object inspection, bindings, virtual time, classes from factories |
| `playwright.mjs BROWSER` | page.coverage, and Playwright's actions in its utility world |
| `coverage-depth.mjs BROWSER` | recursion through forEach before, during and after coverage; it differs |
| `realms.mjs BROWSER [name]` | isolated worlds, frames, document.open, navigation, what is mapped |
| `workers-dialogs.mjs BROWSER [name]` | workers that compile, a dialog and blocking requests over compiled frames |
| `reused-process.mjs BROWSER` | that no code of one page or job is mapped once its process serves the next |
| `stop.mjs BROWSER [ms]` | how long endless loops take to stop |
| `refused-memory.mjs BROWSER` | no permission for executable memory, from the start or later; needs clang |
| `programs.mjs PROBE programs/*.js` | deep recursion, throws, suspended frames, large functions, a full arena |

`refused-memory.mjs` builds `late.c`, which makes chosen mprotect and mmap calls fail, and `mdwe.c`, a launcher that refuses
execute permission as systemd's MemoryDenyWriteExecute does. Nothing changes a system setting.
