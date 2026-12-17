"""The "hey Jarvis" speaker: runs on the machine with the microphone and speaker (the GPU server
at home, or later a Raspberry Pi).

- Listens for "hey Jarvis" on this machine; nothing leaves it until it hears that.
- Records your question until you stop talking, has the voice server (voice-server/) write it
  down, asks the app (Rails /assistant/ask, which asks Claude), and says the answer sentence by
  sentence. If Jarvis asks something back, just answer: no need to say "hey Jarvis" again.
- Rails makes it talk on its own (greetings, read-outs, good morning) through POST /say on
  SPEAKER_PORT, with the X-Assistant-Secret header.

Settings come from the environment or the repo's .env:
  AIO_URL            the app, e.g. https://aio.ltvb.nl
  VOICE_URL          the voice server, default http://127.0.0.1:4005
  ASSISTANT_SECRET   shared with Rails and the voice server
  SPEAKER_HOST/PORT  where Rails reaches this program (its ZeroTier address), default 0.0.0.0:4006
  SPEAKER_MIC / SPEAKER_OUTPUT   audio device names or numbers (python speaker.py --list)

Python, because the wake word model (openWakeWord) only exists for Python.
"""
import argparse
import collections
import hmac
import io
import json
import os
import queue
import re
import sys
import threading
import time
import urllib.error
import urllib.request
import wave
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

import numpy as np
import sounddevice as sd

HERE = Path(__file__).resolve().parent


def load_env(path):
    if not path.exists():
        return
    for line in path.read_text().splitlines():
        line = line.strip()
        if line and not line.startswith("#") and "=" in line:
            key, value = line.split("=", 1)
            os.environ.setdefault(key.strip(), value.strip().strip('"').strip("'"))


load_env(HERE.parent / ".env")

AIO_URL = os.environ.get("AIO_URL", "http://127.0.0.1:3000").rstrip("/")
VOICE_URL = os.environ.get("VOICE_URL", "http://127.0.0.1:4005").rstrip("/")
SECRET = os.environ.get("ASSISTANT_SECRET", "")
HOST = os.environ.get("SPEAKER_HOST", "0.0.0.0")
PORT = int(os.environ.get("SPEAKER_PORT", "4006"))

RATE, FRAME = 16000, 1280      # openWakeWord wants 80 ms frames of 16 kHz audio
WAKE_THRESHOLD = float(os.environ.get("WAKE_THRESHOLD", "0.5"))
OUT_RATE = 24000
# After this long without a question, the next one starts a fresh conversation.
FORGET_AFTER = 10 * 60
STOP_WORDS = {"stop", "never mind", "nevermind", "cancel", "nothing", "shut up", "be quiet"}


def log(*parts):
    print(time.strftime("%H:%M:%S"), *parts, flush=True)


def restart_after_sleep():
    """Hibernating breaks open audio devices. The clock jumping ahead means the PC slept:
    quit, and windows/run.ps1 starts this again fresh."""
    last = time.time()
    while True:
        time.sleep(5)
        if time.time() - last > 30:
            print("The PC slept: restarting.", flush=True)
            os._exit(0)
        last = time.time()


def post(url, body, content_type="application/json", timeout=60):
    data = body if isinstance(body, bytes) else json.dumps(body).encode()
    request = urllib.request.Request(url, data, {"Content-Type": content_type, "X-Assistant-Secret": SECRET})
    return urllib.request.urlopen(request, timeout=timeout)


def tone(freqs, duration=0.09, volume=0.18):
    """A little chime: one short note per frequency (0 = a pause)."""
    notes = []
    for freq in freqs:
        t = np.arange(int(OUT_RATE * duration)) / OUT_RATE
        envelope = np.minimum(1, np.minimum(t / 0.008, (duration - t) / 0.03))
        notes.append(np.sin(2 * np.pi * freq * t) * envelope * volume)
    return np.concatenate(notes).astype(np.float32)


CHIMES = {
    "listening": tone([660, 990]),
    "not_heard": tone([660, 440]),
    "notice": tone([523, 784], 0.12, 0.12),
    # Gentle and rising, three times: an alarm that doesn't make you jump.
    "alarm": np.concatenate([tone([523, 659, 784, 0], 0.22, v) for v in (0.08, 0.13, 0.18)]),
}


def wav_to_array(data):
    with wave.open(io.BytesIO(data)) as source:
        sr, channels, width = source.getframerate(), source.getnchannels(), source.getsampwidth()
        raw = source.readframes(source.getnframes())
    audio = np.frombuffer(raw, np.int16).astype(np.float32) / 32768 if width == 2 else np.frombuffer(raw, np.float32)
    return (audio.reshape(-1, channels).mean(1) if channels > 1 else audio), sr


def sentences(text):
    """Speak per sentence, so the first one plays while the next is being made."""
    parts = re.split(r"(?<=[.!?])\s+", text.strip())
    return [part for part in parts if part.strip()]


def say(player, text):
    """Turns the text into speech sentence by sentence, playing each as soon as it's ready."""
    for sentence in sentences(text):
        try:
            with post(f"{VOICE_URL}/tts", {"text": sentence}, timeout=60) as response:
                audio, sr = wav_to_array(response.read())
            player.add(audio, sr)
        except Exception as error:
            log("voice error:", error)
            break
    player.wait()


def wait_for_voice(timeout=120):
    """Just after waking up, the voice server is still loading its models."""
    deadline = time.time() + timeout
    while time.time() < deadline:
        try:
            with urllib.request.urlopen(f"{VOICE_URL}/health", timeout=3) as response:
                if json.loads(response.read()).get("ready"):
                    return
        except Exception:
            pass
        time.sleep(1)
    log("the voice server still isn't ready")


class Player:
    """Plays audio back-to-back from a buffer the sound card pulls from."""

    def __init__(self, device=None):
        self.buffer, self.lock = np.zeros(0, np.float32), threading.Lock()
        self.out = sd.OutputStream(samplerate=OUT_RATE, channels=1, dtype="float32", blocksize=1024,
                                   device=device, callback=self._callback)
        self.out.start()

    def _callback(self, outdata, frames, _time, _status):
        with self.lock:
            n = min(frames, len(self.buffer))
            outdata[:n, 0] = self.buffer[:n]
            outdata[n:, 0] = 0
            self.buffer = self.buffer[n:]

    def add(self, audio, sr=OUT_RATE):
        if sr != OUT_RATE:
            audio = np.interp(np.arange(0, len(audio), sr / OUT_RATE), np.arange(len(audio)), audio).astype(np.float32)
        with self.lock:
            self.buffer = np.concatenate([self.buffer, audio])

    def busy(self):
        with self.lock:
            return len(self.buffer) > 0

    def wait(self):
        while self.busy():
            time.sleep(0.05)


class Speaker:
    def __init__(self, mic=None, output=None):
        from openwakeword.model import Model
        from openwakeword.utils import download_models

        self.player = Player(output)
        log("Loading the wake word model…")
        download_models(["hey_jarvis"])
        self.wake = Model(wakeword_models=["hey_jarvis"], inference_framework="onnx")
        self.frames = queue.Queue()
        self.mic = sd.InputStream(samplerate=RATE, channels=1, dtype="int16", blocksize=FRAME, device=mic,
                                  callback=lambda data, *_: self.frames.put(data[:, 0].copy()))
        self.recent = collections.deque(maxlen=int(1.5 * RATE / FRAME))  # recent loudness: the room's noise floor
        self.announcements = queue.Queue()  # from Rails, said whenever Jarvis isn't busy
        self.last_question = 0.0

    def say(self, text):
        say(self.player, text)

    # ---------- listening ----------

    def record_question(self, max_wait=4.0, max_length=12.0, end_silence=0.8):
        """From now until you stop talking. None if you said nothing."""
        floor = float(np.median(self.recent)) if self.recent else 200.0
        start_level, keep_level = max(floor * 3.0, 350), max(floor * 2.0, 250)
        audio, started, quiet, began = [], False, 0.0, time.time()
        while True:
            frame = self.frames.get()
            level = float(np.sqrt(np.mean(frame.astype(np.float32) ** 2)))
            audio.append(frame)
            if not started:
                if len(audio) <= 3:  # the first 240 ms is our own chime
                    continue
                if level > start_level:
                    started = True
                elif time.time() - began > max_wait:
                    return None
                audio = audio[-4:]  # keep a little from just before you started
            else:
                quiet = quiet + FRAME / RATE if level < keep_level else 0.0
                if quiet >= end_silence or time.time() - began > max_length:
                    return np.concatenate(audio)

    def transcribe(self, audio):
        buffer = io.BytesIO()
        with wave.open(buffer, "wb") as out:
            out.setnchannels(1)
            out.setsampwidth(2)
            out.setframerate(RATE)
            out.writeframes(audio.tobytes())
        with post(f"{VOICE_URL}/stt", buffer.getvalue(), "audio/wav", timeout=30) as response:
            return json.loads(response.read()).get("text", "").strip()

    def ask(self, text):
        if time.time() - self.last_question > FORGET_AFTER:
            try:
                post(f"{AIO_URL}/assistant/reset", {}, timeout=10).close()
            except Exception:
                pass
        self.last_question = time.time()
        try:
            with post(f"{AIO_URL}/assistant/ask", {"text": text}, timeout=150) as response:
                return json.loads(response.read()).get("reply", "")
        except urllib.error.HTTPError as error:
            log("the app answered", error.code, error.read()[:200])
            return "Sorry, I can't think straight right now. The app didn't answer."
        except Exception as error:
            log("the app isn't reachable:", error)
            return "Sorry, I can't reach the app right now."

    def conversation(self):
        """After "hey Jarvis": question, answer, and follow-ups while Jarvis asks something back."""
        while True:
            self.player.add(CHIMES["listening"])
            audio = self.record_question()
            if audio is None:
                log("(heard nothing after the chime)")
                self.player.add(CHIMES["not_heard"])
                return
            started = time.time()
            try:
                text = self.transcribe(audio)
            except Exception as error:
                log("the voice server isn't reachable:", error)
                self.player.add(CHIMES["not_heard"])
                return
            if not text:
                log("(couldn't make out any words)")
                self.player.add(CHIMES["not_heard"])
                return
            log(f"You: {text}")
            if text.lower().strip(" .!?") in STOP_WORDS:
                self.player.add(CHIMES["not_heard"])
                return
            reply = self.ask(text)
            log(f"Jarvis: {reply}   [{time.time() - started:.1f}s]")
            self.say(reply)
            if not reply.rstrip().endswith("?"):
                return
            self.flush_mic()

    def flush_mic(self):
        """Forget what the mic heard while Jarvis talked, so it doesn't wake itself."""
        while not self.frames.empty():
            self.frames.get_nowait()
        self.wake.reset()

    def run(self):
        self.mic.start()
        log('Listening for "hey Jarvis"…')
        while True:
            try:
                frame = self.frames.get(timeout=0.5)
            except queue.Empty:
                frame = None

            if not self.announcements.empty():
                text, chime = self.announcements.get()
                log(f"Jarvis (on its own): {text}")
                wait_for_voice()
                self.player.add(CHIMES.get(chime, CHIMES["notice"]))
                self.say(text)
                self.flush_mic()
                continue
            if frame is None:
                continue

            self.recent.append(float(np.sqrt(np.mean(frame.astype(np.float32) ** 2))))
            score = max(self.wake.predict(frame).values())
            if score < WAKE_THRESHOLD:
                continue
            log(f"(hey Jarvis, {score:.2f})")
            try:
                self.conversation()
            except Exception as error:
                log("error:", error)
            finally:
                self.flush_mic()


def serve(speaker):
    """POST /say {text, chime} from Rails. Answers straight away; the speaker says it when it's free."""

    class Handler(BaseHTTPRequestHandler):
        def log_message(self, *args):
            pass

        def reply(self, status, body):
            data = json.dumps(body).encode()
            self.send_response(status)
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(data)))
            self.end_headers()
            self.wfile.write(data)

        def do_GET(self):
            self.reply(200, {"ok": True}) if self.path == "/health" else self.reply(404, {"error": "Not Found"})

        def do_POST(self):
            if not (SECRET and hmac.compare_digest(self.headers.get("X-Assistant-Secret", ""), SECRET)):
                return self.reply(401, {"error": "Unauthorized"})
            if self.path != "/say":
                return self.reply(404, {"error": "Not Found"})
            try:
                body = json.loads(self.rfile.read(int(self.headers.get("Content-Length", 0))) or b"{}")
            except ValueError:
                return self.reply(400, {"error": "invalid JSON"})
            text = str(body.get("text", "")).strip()[:2000]
            if not text:
                return self.reply(400, {"error": "text is required"})
            speaker.announcements.put((text, body.get("chime", "notice")))
            self.reply(202, {"queued": True})

    server = ThreadingHTTPServer((HOST, PORT), Handler)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    log(f"Waiting for Rails on http://{HOST}:{PORT}/say")


def device(value):
    return int(value) if value and value.isdigit() else (value or None)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--list", action="store_true", help="list the audio devices")
    parser.add_argument("--say", metavar="TEXT", help="say this once and quit (to test the voice)")
    args = parser.parse_args()
    if args.list:
        print(sd.query_devices())
        sys.exit()
    if not SECRET:
        sys.exit("ASSISTANT_SECRET is not set (in the environment or the repo's .env).")

    if args.say:
        say(Player(device(os.environ.get("SPEAKER_OUTPUT"))), args.say)
        sys.exit()

    jarvis = Speaker(device(os.environ.get("SPEAKER_MIC")), device(os.environ.get("SPEAKER_OUTPUT")))
    serve(jarvis)
    if sys.platform == "win32":
        threading.Thread(target=restart_after_sleep, daemon=True).start()
    try:
        jarvis.run()
    except KeyboardInterrupt:
        pass
