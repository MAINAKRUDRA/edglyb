# Blood Browser GUI

A lightweight, zero-dependency local GUI and inspector workbench for [Blood Browser](../../README.md). Needs Node.js 22 or newer and an existing `blood-browser` binary. Building the GUI never needs Blood, and building Blood Browser never needs this.

## Quickstart

From the repository root:

```sh
node apps/gui/bin/blood-browser-gui.mjs
```

If `blood-browser` is not on `PATH` or in `out/`, pass it explicitly:

```sh
node apps/gui/bin/blood-browser-gui.mjs --bin /path/to/blood-browser
```

On Windows PowerShell:

```powershell
node apps\gui\bin\blood-browser-gui.mjs --bin .\blood-browser.exe
```

Pass `--app` to open the interface in an app-style desktop window if Edge or Chrome is installed, or `--no-open` to print the local URL without launching a window. Run `--help` for all options.

## Two engine modes

The GUI detects your binary's capabilities automatically (override with `--mode cli` or `--mode cdp`):

| Mode | Platforms | How it works |
| --- | --- | --- |
| **Live CDP** | Linux, macOS, WSL | Launches `blood-browser serve --cdp --port=0` with a random `BLOOD_BROWSER_TOKEN`. Streams live frames via `Page.startScreencast`, forwards mouse/wheel/keyboard input, handles JS dialogs, and shows live console & network events. |
| **CLI Interactive** | Windows x64, Linux, macOS | Runs `blood-browser render` with `--outputs screenshot,markdown,html,text,data`, a read-only hit-map probe, and a per-tab cookie jar. Clicking links, buttons, checkboxes, inputs, and `<select>` menus replays real Blood Browser `--actions` so pages remain interactive even on the experimental Windows CLI build. |

## Features

- **Browser chrome:** Multiple tabs, Back/Forward/Reload/Stop, Home start page, URL omnibox, bookmarks and history in `localStorage`, viewport presets (`1280×720` to `390×844`), dark-mode emulation, JS toggle, and interactive target overlay.
- **Offline HTML Sandbox:** Render literal HTML documents directly with built-in templates for forms, tables, and articles.
- **Inspector drawer (`F12`):**
  - **Markdown** (safe rendered preview or raw, with `--main-only`, `--no-links`, `--no-images`)
  - **HTML** (post-JS DOM markup, optional `--selector` filter)
  - **Text** (plain text, `--main-only`, optional `--selector`)
  - **Links** (live filter, internal/external scope, click to open)
  - **Metadata** (core tags, Open Graph, Twitter cards, JSON-LD, feeds, icons)
  - **Tables** (rendered preview, JSON, CSV)
  - **Extract** (CSS selector JSON `--spec` editor with presets)
  - **Console** (JS `eval` REPL with history; live console stream in CDP mode)
  - **Actions** (visual `--actions` builder & replay with copyable CLI and `curl` snippets)
  - **Network** (live request log in CDP mode)
  - **Timings** (stage timing chart, notes, and `blood-browser doctor` output)
- **Export (`Ctrl+S`):** PNG/JPEG screenshots (full page, quality, transparent, selector), PDF (paper, margins, ranges, landscape, backgrounds, header/footer, and `--tagged-pdf` when supported by the binary), Markdown, HTML, plain text, render JSON bundle, and CLI/`curl` snippets.
- **Design:** Uses the Context.dev blood-red design tokens (`#DC1F3A`, `#000000`, `#FFFFFF`), light/dark themes, and reuses fonts and SVG marks from `apps/web/public` with no duplicated binaries.

## Security model

- Binds strictly to loopback hosts (`127.0.0.1`, `localhost`, `::1`).
- Generates a random per-launch token required on every `/api/*` call (`X-Blood-GUI-Token`), rejects cross-origin requests and unexpected `Host` headers, and serves strict `Content-Security-Policy` headers without `script-src 'unsafe-inline'`.
- Disables `file://` URLs unless `--allow-file` is passed.
- Renders untrusted Markdown, HTML source, metadata, links, tables, and console output via DOM text nodes only (never `innerHTML`).
- Stores per-tab CLI cookie jars inside an ephemeral temp directory deleted on tab close and server shutdown.

> Blood Browser is pre-alpha and has not had a security audit. Only open pages you trust on a machine with secrets.

## Tests

```sh
cd apps/gui
npm test
```

The test suite runs unit tests for argument parsing, security checks, and CLI command formatting, plus end-to-end integration tests against a local `blood-browser` binary when one is found (set `BLOOD_BROWSER_BIN` to point at it explicitly).

## Status

- **CLI Interactive mode:** Verified end-to-end on Windows x64 against `blood-browser 0.1.12` (including compatibility lowering for `fill`/`check` and probing for `@FILE` and `--tagged-pdf`).
- **Live CDP mode:** Implemented against the documented `serve --cdp` protocol in `pkg/app/cdp_*.blood`, but not yet runtime-verified on Linux, macOS, or WSL from this checkout.

## License

Code under `apps/gui/` is released under the repository's [MIT license](../../LICENSE). Fonts and Context.dev brand marks reused from `apps/web/public/` remain under their respective terms in [THIRD-PARTY.md](../../THIRD-PARTY.md).
