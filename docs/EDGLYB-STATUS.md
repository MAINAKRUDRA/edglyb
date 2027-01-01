# Edglyb implementation audit

## Starting point

The repository was an upstream Blood Browser codebase on `bench/layout-sites-tools`: a custom headless browser/automation engine with a Next.js documentation site. It had no end-user desktop shell. Its own documentation lists engine compatibility limitations and no independent security audit.

## Implemented

A new `apps/desktop` product adds Chromium browsing with separate web contents, a business start page, tab lifecycle/navigation, bookmark/history persistence, opt-in restore, settings, native download handling, permission prompts, local-AI summarization, page text/screenshots, and confirmed multi-URL research using a selected automation engine. The main README and documentation header identify Edglyb and preserve upstream attribution. The supplied brand banner is included unchanged.

The engine source and existing upstream release automation are preserved. No upstream binaries are passed off as Edglyb builds. A separate desktop workflow tests and packages the new product without publishing releases.

## Validation

The desktop tests cover URL handling, unsafe schemes, credential URLs, persistence sanitization, and settings. Electron integration tests exercise navigation/back, tabs, web-content isolation, bookmarks, extraction, history clearing, settings and persistence against local fixtures. Actual live-site compatibility, installed local-model inference and execution of a real compiled automation engine require separate verification. The Linux packaged runtime also passed direct protocol checks for UI/preload loading, navigation and text extraction. Windows and Linux installer builds passed GitHub Actions; macOS was queued at this checkpoint. Signing and real-device installation acceptance remain outstanding.

## Remaining before general business rollout

- Windows/macOS installation and real-device acceptance, code signing and macOS notarization.
- Update delivery and a documented Electron patch cadence.
- Independent security/accessibility review and permissions-management UX.
- Real conferencing, downloads, proxy, printing and business-site acceptance tests.
- Enterprise identity, policies, managed profiles and encrypted credential storage if needed.
- Full engine product-name migration across compiler targets, installers, package registries, protocol identifiers and release assets; preserve existing client compatibility and attribution.
- An audited AI action model before allowing generated actions to operate on websites.

The desktop uses Chromium; existing lightweight-engine benchmark numbers do not describe desktop memory or performance.
