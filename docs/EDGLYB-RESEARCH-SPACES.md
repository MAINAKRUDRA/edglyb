# Edglyb research spaces

Version 0.1.3 adds parallel background research from the AI workspace. Enter up to five HTTP(S) URLs, start the run, inspect each snapshot, stop unfinished pages, open a source in a normal browsing tab, or export all results to Markdown.

Each page uses a temporary Chromium session without the active profile's cookies. It cannot request permissions, open popups or download files. Tasks have a 30-second deadline. Text is limited to 24,000 characters and links to 100 per page. Results remain in memory until the next run or app close. Opening a source creates a normal tab using the active profile; it does not transfer the research session.

This is an original Edglyb implementation inspired by the task-space concept in MAINAKRUDRA/ego (CitroLabs ego-browser, inspected at b53439cff5d5f1afb05d62bc9de32b7f606f7203). No proprietary ego browser code or binaries are included. It is not a complete port of ego-browser: external-agent JavaScript control, engine-level snapshots, nested-frame extraction, Chrome migration, learned site tools and shared authenticated agent sessions are not implemented. No upstream benchmark claims apply to Edglyb.

Snapshots capture the main document after its load event. They may omit late content, frames, shadow DOM and content requiring sign-in. Source pages and results are untrusted content. A snapshot is not an AI answer.
