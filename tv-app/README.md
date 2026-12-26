# Videos: Samsung Frame TV app

A Tizen web app for browsing the video library on the TV. Film details come from
OMDb (IMDb data). Playback is a page from the video server, loaded full screen
in an iframe. Plain HTML/CSS/JS with no build step. The styling follows the
app's dark theme (`react-native/components/theme.js`).

## Setup

1. Get a free OMDb key at https://www.omdbapi.com/apikey.aspx and put it in
   `js/config.js` as `OMDB_API_KEY`.
2. List the library's IMDb ids in `LIBRARY`, newest first.
3. Set `PLAYER_URL`. `{imdbId}` is replaced with the film's id, and `{start}`
   (optional) with the resume position in seconds. It points at the server's
   proxy (`/tv/player/:imdb_id`), which serves the third-party embed with a
   script that presses the middle of the player a second after it loads. Set
   the embed's own address as `EMBED_URL` in
   `app/controllers/tv_player_controller.rb`. If the player sits in a frame
   from another site, add that site's host to `PROXY_HOSTS` there.

To try it on the Mac, open `index.html` in Chrome. Arrow keys move, Enter
selects and Escape goes back.

## Install on the TV

One-time setup:

1. On the TV (2025 Frame), open **Apps**, scroll to the bottom, open **App
   Settings** and type `1 2 3 4 5` with the SmartThings app's 123 keypad.
   The Solar remote has no number keys. Turn on Developer Mode, enter the
   Mac's IP, then **unplug the TV for 60 seconds**. Holding the power button
   isn't enough.
2. Install Tizen Studio (or only its CLI) with the **TV Extensions** and
   **Samsung Certificate Extension** packages from the Package Manager.
3. Connect: `sdb connect <tv-ip>`, then `sdb devices`.
4. In Certificate Manager, create a **Samsung** certificate profile (not a
   Tizen one) for the TV. It's tied to the TV's DUID.

Each time you change something, run `./deploy.sh`. It packages the app with
the `Frame` certificate profile, installs it on the TV (192.168.178.110) and
launches it. If the TV was off, it may need `sdb connect` to succeed first:
turn the TV on and run the script again.

## The player page contract

The app keeps keyboard focus itself, so Back always works, and it talks to the
player page with `postMessage`.

The app sends to the player:

- `{type: 'init', imdbId, start}` when the page has loaded
- `{type: 'key', key}` for each remote key, where `key` is one of `up`,
  `down`, `left`, `right`, `enter`, `playpause`, `play`, `pause`, `stop`,
  `forward` or `rewind`

The player sends to the app (`window.parent.postMessage(msg, '*')`):

- `{type: 'progress', position, duration}` in seconds, every ~10 s. This drives
  Continue watching and Resume.
- `{type: 'ended'}` or `{type: 'close'}` to close the player

Back on the remote always closes the player.
