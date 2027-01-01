# Edglyb website on Render

The public website is a static export. The desktop browser runs locally and is not hosted as an interactive remote browser.

- Service type: Static Site (no paid compute plan or database).
- Git source: MAINAKRUDRA/edglyb, branch feat/edglyb-desktop.
- Root directory: apps/web.
- Build: npm ci --include=dev --no-audit --no-fund && npm run build.
- Publish directory: out (relative to apps/web).
- Non-secret environment: NODE_VERSION=24, SKIP_INSTALL_DEPS=true.
- Render supplies RENDER_EXTERNAL_URL and RENDER_GIT_BRANCH for canonical/source links.
- Automatic deploys disabled to avoid publishing subsequent unreviewed changes.

Static hosting has included bandwidth and build-minute limits. No paid services or extra build capacity are requested. Preview installers are provided through GitHub Actions artifacts; those require GitHub sign-in and expire.
