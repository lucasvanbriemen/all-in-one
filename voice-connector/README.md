# Voice connector: Jarvis's voice

What the house says out loud, when you're home: a welcome, every new notification and good morning.
Nothing but the alarm between 22:30 and 07:30 (`AiConfig::QUIET_HOURS`).

```
Rails (Assistant::Announcer)
  1. facts  -> ai-connector (Claude)       -> a few sentences
  2. words  -> voice-connector (this)      -> a WAV file, chime included
  3. sound  -> matter-connector on the Pi  -> the Bluetooth speakers; the alarm: the ones in its headphone jack
```

Making speech takes about 7 seconds per second of speech on the server, which has no graphics card. So a greeting
starts being made when your phone joins the Wi-Fi, and the good-morning briefing 6 minutes before the alarm
(`AiConfig::MORNING_PREPARE`). If that briefing isn't there, the alarm plays `voices/wake-up.wav`; if the Pi can't
play it, you get a push.

**Volume:** per room and softer in the evening: `AiConfig::VOLUMES`. The alarm always plays at full volume. The speech
itself is `LOUDNESS` in `voice.py`. `voices/wake-up.wav` is a recording, so make it again after changing that.

**Bluetooth speakers:** `SPEAKER_BLUETOOTH=<address>` in the Pi's `~/lamp-bridge/.env`, after pairing them once with
`bluetoothctl` (needs `bluez-alsa-utils` and `libasound2-plugin-bluez`). If they can't be reached, Jarvis uses the headphone jack.

## On the server

Needs [uv](https://docs.astral.sh/uv/). As `ltvb`, in this folder (the first start also downloads the voice, a few GB):

```
uv venv -p 3.11 .venv
uv pip install -p .venv --index-strategy unsafe-best-match -r requirements.txt
```

As root: copy `voice-connector.service` to `/etc/systemd/system/ltvb-voice-aio-ltvb-nl.service`, then
`systemctl daemon-reload && systemctl enable --now ltvb-voice-aio-ltvb-nl`. In the app's `.env`, next to
`ASSISTANT_SECRET`, set this and restart the app and the jobs:

```
VOICE_CONNECTOR_URL=http://127.0.0.1:4006
```

Without it Jarvis stays quiet, which is what you want in development.

## Checking it

| What | How |
|---|---|
| The voice has loaded | `curl http://127.0.0.1:4006/health` |
| Voice and speakers | `bin/rails runner 'Assistant::Speaker.say("Testing")'` |
| A greeting, now | `bin/rails runner 'Assistant::Announcer.new.greet'` (only while you're home, not in quiet hours) |
| Logs | `journalctl -u ltvb-voice-aio-ltvb-nl`, and `GET /logs` on the Pi for playing |
