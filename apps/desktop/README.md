# Edglyb desktop

A business browsing workspace, built around isolated Electron `WebContentsView` instances. Node.js is disabled in websites; the trusted local toolbar has a narrow context-isolated IPC bridge. Every command checks the sender and frame. External navigations are limited to HTTP and HTTPS; page popups become isolated tabs. Certificate errors are not bypassed.

## Development

Use Node 24+: `npm ci`, `npm test`, `npm start`. For integration tests use `npm run test:smoke`; on a Linux host without a display use `EDGLYB_HEADLESS=1 npm run test:smoke`. Production always requests Chromium sandboxing. The test-only `EDGLYB_TEST_NO_SANDBOX=1` flag belongs to the test launcher and is never a packaged-app default.

The packaged Linux runtime can be checked with `EDGLYB_TEST_BINARY="$PWD/dist/linux-unpacked/edglyb-desktop" npm run test:package`. This uses a temporary profile and a test-only debugging port; it does not enable debugging in normal app launches.

`npm run pack` creates a local unpacked bundle. `npm run dist` builds the platform installer without publishing. Windows uses NSIS; Linux uses AppImage; macOS uses DMG. Platform signing, notarization and update delivery are not yet configured.

## Workspace controls

| Action | Shortcut |
| --- | --- |
| New tab | Ctrl/Cmd+T |
| Close tab | Ctrl/Cmd+W |
| Focus address | Ctrl/Cmd+L |
| Reload | Ctrl/Cmd+R |
| Bookmark | Ctrl/Cmd+D |

Preferences and bounded history/bookmarks are saved atomically to `workspace.json` in Electron's Edglyb user-data directory. Cookies use a separate persistent website partition. Session restoration is opt-in. History can be cleared separately from cookies/cache. Download records are session-only; native dialogs choose the destination. Files do not execute automatically.

The avatar button opens local profiles. A new profile has its own workspace file and Chromium cookie/storage partition. Switching profiles restarts Edglyb in that profile, separating tabs, history, bookmarks, preferences and website sign-ins. Profiles are local; Google account sign-in inside a website does not provide Chrome Sync, password synchronization or multi-device profile management.

## AI and research

Ollama is optional and must be installed/run separately on `127.0.0.1:11434`; no cloud model key is stored. A native dialog confirms each summary request, which sends at most 24,000 characters of visible page text. The model has no tools or execution privileges. Page text is untrusted content. Never rely on model output without checking its sources.

The automation executable is selected explicitly with a native file dialog. It runs with this user's OS permissions, so select only a trusted build. Research is sequential, bounded to five HTTP(S) URLs, 45 seconds per URL and 2 MB process output. It executes `markdown URL` without a shell. Research has separate sessions from the desktop browser. The executable is not bundled or automatically downloaded.

## Current limitations

This is a development preview. It lacks enterprise SSO, administrative policies, centrally managed updates, profile switching, sync, password management, extension installation, incognito mode and malware-download reputation services. Electron does not provide all Chrome security services. Banking, DRM playback, conferencing, platform accessibility and arbitrary external websites have not been broadly certified. Permission prompts are per request; there is no persistent site-permission manager yet. No claim of Chrome parity, complete engine rebranding or production security is made.

The original engine uses Blood-language sources and compatibility names. Renaming those identifiers requires a separate compiler, packaging and protocol migration; licenses must retain their original attribution.
