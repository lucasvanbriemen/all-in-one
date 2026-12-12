# Jarvis: the home assistant

Say "hey Jarvis" and ask anything the app's AI can do: lights, heating, weather, email, chats,
notifications and alarms. Jarvis also talks by itself:

- **Coming home:** about a minute after your phone joins the home Wi-Fi, a welcome and a short summary
  of what you missed (the "Coming home" rule in `LightsConfig::AUTOMATIONS`, `greet: true`).
- **New notifications** while you're home: a summary per source, gathered for a moment so a burst
  becomes one read-out (`AiConfig::ANNOUNCE_SOURCES`, not during `AiConfig::QUIET_HOURS`).
- **Waking up:** "hey Jarvis, wake me at 7". The bedroom lights rise slowly over 20 minutes, then the
  Wake scene, heating to "home", a soft alarm and a good-morning briefing. "Hey Jarvis, snooze" gives
  you nine more minutes. Alarms for every week go in `AiConfig::DAILY_ALARMS`.

## How it fits together

```
GPU server at home (ZeroTier)                      Rails server
┌──────────────────────────────┐                   ┌─────────────────────────────────┐
│ speaker/  mic, wake word,    │ POST /assistant/ask│ AssistantController             │
│           plays the answer   │ ─────────────────▶ │   → ai-connector (Claude Code,  │
│     │ /stt, /tts             │                   │     the app's tools)            │
│     ▼                        │ ◀───────────────── │ Assistant::Announcer + jobs     │
│ voice-server/  Whisper +     │   POST /say        │   (greeting, read-outs,         │
│                Chatterbox    │                   │    AlarmClockJob)               │
└──────────────────────────────┘                   └─────────────────────────────────┘
```

The thinking stays in `ai-connector` next to Rails; the GPU server only does ears, voice and
the microphone. Both programs here are Python because the speech and wake-word models only exist
for Python.

## Setting up the GPU server

Ubuntu with the NVIDIA driver, a microphone and a speaker, on ZeroTier.

1. **Get the code:** clone the repo to `~/all-in-one` (only `voice-server/` and `speaker/` are used).
2. **Settings:** create `~/all-in-one/.env`:

   ```
   ASSISTANT_SECRET=<the same long random string as on the Rails server>
   AIO_URL=https://aio.ltvb.nl
   SPEAKER_HOST=<this server's ZeroTier IP>
   ```

3. **Voice server:**

   ```
   cd ~/all-in-one/voice-server
   python3 -m venv .venv
   .venv/bin/pip install torch torchaudio --index-url https://download.pytorch.org/whl/cu124   # match your CUDA
   .venv/bin/pip install -r requirements.txt
   .venv/bin/python server.py      # first start downloads the models; Ctrl+C once it says it's ready
   ```

4. **Speaker:**

   ```
   sudo apt install libportaudio2
   cd ~/all-in-one/speaker
   python3 -m venv .venv && .venv/bin/pip install -r requirements.txt
   .venv/bin/python speaker.py --list               # find the mic and speaker
   .venv/bin/python speaker.py --say "Hello, I'm Jarvis."   # needs the voice server running
   ```

   If the default devices are wrong, add `SPEAKER_MIC=` and `SPEAKER_OUTPUT=` (a name or number from
   `--list`) to `.env`.

5. **Run both for good**, also after a reboot:

   ```
   mkdir -p ~/.config/systemd/user
   cp ~/all-in-one/voice-server/jarvis-voice.service ~/all-in-one/speaker/jarvis-speaker.service ~/.config/systemd/user/
   systemctl --user daemon-reload
   systemctl --user enable --now jarvis-voice jarvis-speaker
   sudo loginctl enable-linger $USER          # keep them running without a login
   journalctl --user -u jarvis-speaker -f     # what Jarvis hears and says
   ```

## On the Rails server

Add to its environment, then restart Rails:

```
ASSISTANT_SECRET=<same as above>
ASSISTANT_SPEAKER_URL=http://<GPU server's ZeroTier IP>:4006
```

Without `ASSISTANT_SPEAKER_URL`, Jarvis stays quiet and nothing else changes. Run
`bin/rails db:migrate` for the alarms table. The alarm clock runs every minute through Solid Queue's
recurring tasks (`config/recurring.yml`), which only run in production.

## Checking it

| What | How |
|---|---|
| Voice server | `curl localhost:4005/health` on the GPU server says `"ready": true` |
| Speaker reachable from Rails | `bin/rails runner 'Assistant::Speaker.say("Testing")'` on the Rails server |
| A greeting, now | `bin/rails runner 'Assistant::Announcer.new.greet'` (only while you're home, not in quiet hours) |
| The whole loop | "Hey Jarvis, what's the weather?" |
