# Edglyb Browser

**A focused browser workspace for business owners and employees.**

![Edglyb — Edge AI Lab](apps/desktop/assets/brand-banner.webp)

Edglyb combines a Chromium-based desktop browser with a separate automation engine for research and AI workflows. The desktop app is an early preview, not a production-audited enterprise browser.

## Desktop workspace

- Black-and-silver interface with tabs, address/search bar, back/forward, reload, keyboard shortcuts and page error recovery.
- Business shortcuts for email, calendar, documents, Notion, LinkedIn and GitHub.
- Local bookmarks, browsing history, search preferences and optional session restoration.
- Download save dialogs and progress; downloads never launch automatically.
- Website permission prompts, isolated web content, HTTPS indicators and cookie/cache clearing.
- Visible-text extraction and PNG page captures.
- Local AI business briefs through Ollama, with confirmation before page text is shared.
- Repeatable research across up to five URLs using a separately selected trusted automation executable; Markdown export.

### Run from source

Install Node.js 24 or newer, then:

```sh
git clone https://github.com/MAINAKRUDRA/edglyb.git
cd edglyb/apps/desktop
npm ci
npm start
```

The desktop app uses Electron/Chromium for everyday browsing. The lightweight automation engine below is a separate program and is not bundled in the desktop installer.

### Check and package

```sh
npm test
npm run test:smoke
npm run dist
```

Linux CI can run the smoke test with `EDGLYB_HEADLESS=1 npm run test:smoke` or under Xvfb. Packaged previews are produced by the **Edglyb Desktop** workflow for Windows, macOS and Linux. Builds are unsigned until platform signing is configured; no automatic updater is enabled. Do not treat an Actions artifact as an audited public release.

## Local AI and automation

1. Run Ollama on this computer and install a model such as `llama3.2:3b`.
2. Set the exact installed model name in Edglyb **Settings**.
3. Open a page → **AI workspace** → **Summarize with local AI**. Confirm before visible text is sent to `127.0.0.1:11434`.
4. For multi-source research, select your trusted built automation executable and enter complete URLs. Edglyb runs its `markdown` command without sharing desktop cookies.

AI output is advisory and may be inaccurate. The model cannot click, submit forms or execute code. Extraction and research results are displayed as text, never injected as HTML. No cloud account, paid API or model download is configured automatically.

## Automation engine

The existing Blood-language engine supports CLI browsing, Markdown extraction, screenshots, CDP, WebDriver and MCP. It originated in [Blood Browser by Context.dev](https://github.com/context-dot-dev/blood-browser). Original source identifiers, `.blood` files, environment variables, package names and executable compatibility remain intact to keep its build and protocol clients working. These are technical compatibility names, not the Edglyb desktop product name.

- [Engine architecture](docs/ARCHITECTURE.md)
- [Engine compatibility and limitations](docs/SUPPORT.md)
- [Original engine documentation and installation](docs/UPSTREAM-README.md)
- [Desktop architecture, controls and limitations](apps/desktop/README.md)
- [Implementation audit and remaining work](docs/EDGLYB-STATUS.md)

Upstream installers still install upstream engine builds. Edglyb does not relabel their performance claims or downloads as independently tested Edglyb releases.

## Attribution

The engine and existing documentation derive from Blood Browser. Keep [LICENSE](LICENSE), [THIRD-PARTY.md](THIRD-PARTY.md) and [UNICODE-LICENSE.txt](UNICODE-LICENSE.txt) with their applicable code and assets. Edglyb is a separate project; no affiliation or endorsement is implied.
