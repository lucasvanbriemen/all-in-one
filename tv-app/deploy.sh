#!/bin/bash
# Package, install and launch the app on the Frame TV.
# Usage: ./deploy.sh [tv-ip]   (default 192.168.178.110)
set -e

TV="${1:-192.168.178.110}:26101"
PROFILE="Frame"
TIZEN="$HOME/tizen-studio/tools/ide/bin/tizen"
SDB="$HOME/tizen-studio/tools/sdb"
APP_ID="AioVideo01.Videos"

BUILD="$(mktemp -d)"
trap 'rm -rf "$BUILD"' EXIT
cd "$(dirname "$0")"
cp -R config.xml index.html icon.png css js "$BUILD/"

"$SDB" connect "$TV" >/dev/null
"$TIZEN" package -t wgt -s "$PROFILE" -- "$BUILD" >/dev/null
"$TIZEN" install -n Videos.wgt -s "$TV" -- "$BUILD" | tail -1
"$TIZEN" run -p "$APP_ID" -s "$TV" | tail -1
