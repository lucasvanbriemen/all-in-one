# Jarvis: the home assistant

> **Jarvis now talks through the Pi, without this PC** (see [voice-connector](../voice-connector/README.md)). Rails no
> longer uses this program's `/say`. "Hey Jarvis" on the PC still works if you run it.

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
Windows PC at home (ZeroTier)                       Rails server
┌───────────────────────────────┐ POST /assistant/ask ┌────────────────────────────────┐
│ jarvis/                       │ ──────────────────▶ │ AssistantController            │
│   main.py    ties it together │                     │   → ai-connector (Claude Code, │
│   ears.py    mic, wake word,  │                     │     the app's tools)           │
│              Whisper          │                     │ Assistant::Announcer + jobs    │
│   voice.py   Chatterbox       │     POST /say       │   (greeting, read-outs,        │
│   player.py  plays the sound  │ ◀────────────────── │    AlarmClockJob)              │
│   server.py  /say, /sleep     │                     │                                │
└───────────────────────────────┘                     └────────────────────────────────┘
```

The thinking stays in `ai-connector` next to Rails; the PC only does ears and voice. It's Python because the
speech and wake-word models only exist for Python.

## Setting up the PC

Windows 11 with an NVIDIA card, its SSH server on, on ZeroTier, with a USB speakerphone. Everything
lives in `C:\jarvis`. Log in as an administrator (`ssh karaoke@10.167.192.19`).

1. **Copy the code**, from a checkout of this repo on your Mac:

   ```
   COPYFILE_DISABLE=1 tar -czf - --exclude=.venv --exclude=__pycache__ jarvis windows | ssh karaoke@10.167.192.19 "mkdir C:\jarvis & tar -xzf - -C C:\jarvis"
   ```

2. **Settings:** on the PC, `notepad` (or `scp` a file) `C:\jarvis\.env`:

   ```
   ASSISTANT_SECRET=<the same long random string as on the Rails server>
   ```

   The firewall rule from the next step only lets ZeroTier in.

3. **Install** (Python, packages, firewall, sleep settings and a task that starts at login; downloads a few GB):

   ```
   powershell -ExecutionPolicy Bypass -File C:\jarvis\windows\setup.ps1
   ```

4. **Log in automatically.** Jarvis runs in the logged-in session, so after a restart (Windows Update)
   someone has to be logged in. Microsoft's Autologon does that: run it once on the PC (through Moonlight)
   and enter the Windows password. Anyone who switches the PC on then lands on the desktop.

5. **Microphone and speaker:** `cd C:\jarvis\jarvis`, then `.venv\Scripts\python -m sounddevice`. If the defaults
   are wrong, add `SPEAKER_MIC=` and `SPEAKER_OUTPUT=` (a name or number from the list) to `.env`. In Windows
   Settings > Privacy > Microphone, desktop apps must be allowed.

## Sleeping and waking

With `ASSISTANT_PC_URL` set, the PC hibernates while you're out or in bed (`pc:` in `LightsConfig::AUTOMATIONS`,
timings in `AiConfig`):

| When | What |
|---|---|
| Leaving home, bedtime (phone on the charger) | Hibernates after 10 minutes, unless someone is using it or an alarm is due within the hour |
| Coming home | The Pi wakes it (Wake-on-LAN); the greeting waits until Jarvis is ready |
| 20 minutes before an alarm | The Pi wakes it; not up after 10 minutes: a push to set an alarm on your phone |
| Phone off the charger, 05:00-12:00 | The Pi wakes it, for mornings without an alarm |

While it sleeps Jarvis can't hear you. After waking, Jarvis restarts itself.

## On the Rails server

Add to its environment, then restart Rails:

```
ASSISTANT_SECRET=<same as above>
ASSISTANT_PC_URL=http://10.167.192.19:4005
```

Without `ASSISTANT_PC_URL` Jarvis stays quiet and the PC is left alone. Run
`bin/rails db:migrate` for the alarms table. The alarm clock runs every minute through Solid Queue's
recurring tasks (`config/recurring.yml`), which only run in production.

## Updating

Every deploy of the app also updates the PC, with this follow-up command:

```
RAILS_ENV=production bin/rails jarvis:deploy || echo "WARN: Jarvis PC deploy failed; the aio deploy itself is fine"
```

It does nothing when `jarvis/` and `windows/` didn't change. Otherwise it wakes the PC if needed, sends
the code, installs a changed `requirements.txt`, restarts Jarvis and lets the PC sleep again.

It needs its own key, once. On the Rails server, as the user that deploys:

```
ssh-keygen -t ed25519 -N "" -f ~/.ssh/jarvis_pc_deploy && cat ~/.ssh/jarvis_pc_deploy.pub
```

On the PC, add that key on one line to `C:\ProgramData\ssh\administrators_authorized_keys`, so it can only deploy:

```
restrict,command="C:\jarvis\bin\receive.cmd" ssh-ed25519 AAAA...
```

After changing `windows/setup.ps1` or `windows/receive.cmd`, run `setup.ps1` on the PC again.

## Checking it

| What | How |
|---|---|
| Jarvis has loaded | `curl http://localhost:4005/health` on the PC says `"ready": true` |
| Reachable from Rails | `bin/rails runner 'Assistant::Speaker.say("Testing")'` on the Rails server |
| A greeting, now | `bin/rails runner 'Assistant::Announcer.new.greet'` (only while you're home, not in quiet hours) |
| The whole loop | "Hey Jarvis, what's the weather?" |
| Logs | `C:\jarvis\logs\jarvis.log` on the PC |
| Waking the PC | `bin/rails runner 'Assistant::Pc.send_wake'` on the Rails server |
| Sleeping | `bin/rails runner 'p Assistant::Pc.hibernate'`: `:ok`, or `:busy` while someone's using it |
