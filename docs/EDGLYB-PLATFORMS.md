# Desktop platform support

Edglyb uses shared Electron application code for Windows, Linux and macOS: browsing, search, profiles, bookmarks, history, research spaces, local AI and the local business workspace. This does not imply every operating system, hardware architecture or live FounderOS integration is supported.

| Platform | Package | Update installation | Verification |
| --- | --- | --- | --- |
| Windows x64 | NSIS .exe | Automatic, version 0.1.4+ | CI packaging; interactive Windows upgrade not yet verified |
| Linux x64 | AppImage | Manual | CI packaging and packaged runtime smoke test |
| macOS | DMG, architecture of the macos-latest runner | Manual | Available only after macOS CI packaging succeeds; no signed/notarized distribution |

The release workflow uploads each platform's package only after its build passes. Windows publishes the release after uploading the installer and update metadata. Other platforms can finish later. Existing release assets are never overwritten. Download a package matching your operating system and architecture from GitHub Releases. No Android, iOS, BSD or universal hardware compatibility is claimed.

Live email/calendar, CRM, social publication and payment integrations are not implemented on any platform. See EDGLYB-FOUNDEROS-MAP.md for the bounded implementation scope.
