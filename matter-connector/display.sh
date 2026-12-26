#!/bin/sh
# Runs inside cage (see display.service): the app's /display page, full screen on the 7" monitor.
URL="${DISPLAY_URL:-https://aio.ltvb.nl/display}"

# The monitor doesn't report its size over HDMI, so the Pi would guess 1024x768 and squash the picture.
wlr-randr --output HDMI-A-2 --custom-mode 1024x600@60

# After a power cut the network may come up later than this does.
until curl -sf -m 10 -o /dev/null "$URL"; do sleep 5; done

exec chromium --kiosk --ozone-platform=wayland --no-first-run --noerrdialogs --disable-infobars \
  --disable-session-crashed-bubble --disable-features=Translate --password-store=basic \
  --user-data-dir="$HOME/.config/aio-display" "$URL"
