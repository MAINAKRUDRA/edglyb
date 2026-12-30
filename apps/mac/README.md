# Blood Browser for Mac

A normal browser window around the engine: tabs, address bar and search, back and forward, zoom, downloads
and uploads. One Swift file, no dependencies. Needs macOS 15 on Apple silicon.

```sh
blood build app.main -o out/blood-browser   # the engine, with Blood 0.0.21
./apps/mac/build.sh                         # out/Blood Browser.app, signed for this Mac only
```

The app runs the bundled engine over a private pipe with the DevTools protocol, so it opens no network port. The
engine sends pictures of the page and the app sends back mouse, keys and scrolling. Cookies and site data are in
`~/Library/Application Support/Blood Browser`; delete that folder while the app is closed to clear them.

Not there: audio and video, bookmarks, a history list, find in page, saved passwords, extensions, and page text for VoiceOver.
