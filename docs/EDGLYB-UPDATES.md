# Windows updates

Install 0.1.4 or later once to enable automatic updates. Older releases do not include an updater.

Installed Windows versions check GitHub Releases ten seconds after launch and every four hours while running. Stable updates download automatically with progress in Settings. A Windows notification and an in-app message announce availability and completion. A downloaded update installs when Edglyb closes, or through Settings → Restart and install update after confirmation. Save website work before restarting. Windows notification settings can suppress system notifications; Settings still shows update status.

Publish each new version with its NSIS installer, blockmap and generated latest.yml from the same build. The workflow uploads a draft release before making it public. Never reuse a released version number. GitHub release access and an internet connection are required. macOS/Linux and unpackaged development builds do not enable this updater.

These are unsigned preview installers. Update metadata and downloads come from the configured MAINAKRUDRA/edglyb GitHub release provider; electron-updater validates the download checksum. Signing/notarization remains unconfigured. The lifecycle is covered by unit tests; a real Windows version-to-version install requires a Windows machine and a later release.
