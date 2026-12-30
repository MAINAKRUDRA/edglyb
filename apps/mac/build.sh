#!/bin/sh
# Builds "out/Blood Browser.app" around an engine that is already built (out/blood-browser).
# Needs Xcode's command-line tools. The app is signed for this Mac only.
set -eu
cd "$(dirname "$0")/../.."
engine=out/blood-browser
test -x "$engine" || { echo "Build the engine first: blood build app.main -o $engine (Blood 0.0.21)" >&2; exit 1; }
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
app="$work/Blood Browser.app/Contents"
mkdir -p "$app/MacOS" "$app/Helpers" "$app/Resources/Licences"
swiftc -O -swift-version 5 -target arm64-apple-macosx15.0 apps/mac/main.swift -o "$app/MacOS/Blood Browser"
"$app/MacOS/Blood Browser" --self-test
cp "$engine" "$app/Helpers/blood-browser"
version=$("$engine" version | awk '{print $2}')
sed "s/VERSION/$version/" apps/mac/Info.plist >"$app/Info.plist"
swiftc apps/mac/icon.swift -o "$work/icon"
"$work/icon" "$work/AppIcon.iconset"
iconutil -c icns "$work/AppIcon.iconset" -o "$app/Resources/AppIcon.icns"
cp LICENSE THIRD-PARTY.md UNICODE-LICENSE.txt pkg/fonts/OFL.txt packaging/blood-notices.md "$app/Resources/Licences/"
codesign --force --sign - "$app/Helpers/blood-browser"
codesign --force --sign - "$work/Blood Browser.app"
rm -rf "out/Blood Browser.app"
mv "$work/Blood Browser.app" out/
echo "Built out/Blood Browser.app"
