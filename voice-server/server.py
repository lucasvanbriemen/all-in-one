"""Jarvis's voice and ears, on the Windows PC with the GPU: text to speech (Chatterbox) and speech to text
(faster-whisper), both on CUDA. Only the speaker (speaker/) talks to it.

  POST /tts  {"text": "..."}         -> audio/wav
  POST /stt  <audio/wav body>         -> {"text": "..."}
  POST /sleep                         -> hibernates the PC (Windows), or 409 while someone's using it
  GET  /health                        -> {"ready": true/false}

Every request except /health needs the X-Assistant-Secret header (ASSISTANT_SECRET).
Settings come from the environment or the repo's .env: VOICE_HOST, VOICE_PORT, VOICE_SAMPLE,
WHISPER_MODEL. Python, because the speech models only exist for Python.
"""
import hmac
import io
import json
import os
import subprocess
import sys
import threading
import time
import wave
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

import numpy as np

HERE = Path(__file__).resolve().parent


def load_env(path):
    """The repo's .env, for anything not already set (like `node --env-file`)."""
    if not path.exists():
        return
    for line in path.read_text().splitlines():
        line = line.strip()
        if line and not line.startswith("#") and "=" in line:
            key, value = line.split("=", 1)
            os.environ.setdefault(key.strip(), value.strip().strip('"').strip("'"))


load_env(HERE.parent / ".env")

HOST = os.environ.get("VOICE_HOST", "127.0.0.1")
PORT = int(os.environ.get("VOICE_PORT", "4005"))
SECRET = os.environ.get("ASSISTANT_SECRET", "")
# The voice to copy: a short, clean recording. p362 is a VCTK speaker (CC BY 4.0, see voices/CREDITS).
SAMPLE = Path(os.environ.get("VOICE_SAMPLE", HERE / "voices" / "p362.wav"))
WHISPER_MODEL = os.environ.get("WHISPER_MODEL", "small.en")
# Words Whisper should expect, so "WhatsApp" isn't heard as "what side".
VOCABULARY = "Jarvis, WhatsApp, Slack, IKEA, email, notifications, lights, bedroom, living room, heating, thermostat, alarm, snooze."

# What sounded best in the prototype (smart-home-voice): calm, unhurried, one take.
EXAGGERATION = 0.5
PACE = 0.45          # Chatterbox's cfg_weight: lower is slower and calmer
TEMPERATURE = 0.8
VOICEBOX_STEPS = 4   # flow-matching steps: 10 is the default, 4 is ~30% faster with no audible loss

_tts = None
_tts_lock = threading.Lock()
_stt = None
_stt_lock = threading.Lock()


def tts_model():
    global _tts
    with _tts_lock:
        if _tts is None:
            import torch
            from chatterbox.tts import ChatterboxTTS
            # CUDA on the GPU server; MPS lets you try it on a Mac.
            device = "cuda" if torch.cuda.is_available() else "mps" if torch.backends.mps.is_available() else "cpu"
            if device == "cpu":
                print("No GPU found: the voice will be very slow.", flush=True)
            model = ChatterboxTTS.from_pretrained(device=device)
            inference = model.s3gen.inference
            model.s3gen.inference = lambda *a, **k: inference(*a, **{"n_cfm_timesteps": VOICEBOX_STEPS, **k})
            model.prepare_conditionals(str(SAMPLE), exaggeration=EXAGGERATION)
            _tts = model
    return _tts


def stt_model():
    global _stt
    with _stt_lock:
        if _stt is None:
            if sys.platform == "win32":
                # Whisper needs the CUDA libraries that come with PyTorch, which Windows only finds like this.
                import torch
                os.environ["PATH"] = str(Path(torch.__file__).parent / "lib") + os.pathsep + os.environ["PATH"]
            from faster_whisper import WhisperModel
            try:
                model = WhisperModel(WHISPER_MODEL, device="cuda", compute_type="float16")
                # Missing CUDA libraries only show up on first use, so use it once here.
                list(model.transcribe(np.zeros(16000, np.float32), language="en")[0])
                _stt = model
            except Exception as error:  # no CUDA build of CTranslate2: fall back to the CPU
                print(f"Whisper on the CPU ({error})", flush=True)
                _stt = WhisperModel(WHISPER_MODEL, device="cpu", compute_type="int8")
    return _stt


def polish(audio, sr):
    """Trim silence at both ends, short fades, and even out loudness."""
    loud = np.flatnonzero(np.abs(audio) > 0.02)
    if loud.size:
        pad = int(0.08 * sr)
        audio = audio[max(loud[0] - pad, 0): loud[-1] + pad]
    fade = min(int(0.01 * sr), len(audio) // 2)
    if fade:
        audio[:fade] *= np.linspace(0, 1, fade)
        audio[-fade:] *= np.linspace(1, 0, fade)
    rms = np.sqrt(np.mean(audio ** 2)) or 1
    return audio * min(0.1 / rms, 0.95 / (np.abs(audio).max() or 1))  # about -20 dBFS, never clipping


def speak(text):
    model = tts_model()
    with _tts_lock:  # one at a time on the GPU
        audio = model.generate(text, exaggeration=EXAGGERATION, cfg_weight=PACE, temperature=TEMPERATURE)
    audio = polish(audio.squeeze().cpu().numpy().astype(np.float32), model.sr)
    buffer = io.BytesIO()
    with wave.open(buffer, "wb") as out:
        out.setnchannels(1)
        out.setsampwidth(2)
        out.setframerate(model.sr)
        out.writeframes((np.clip(audio, -1, 1) * 32767).astype(np.int16).tobytes())
    return buffer.getvalue()


def transcribe(wav_bytes):
    with wave.open(io.BytesIO(wav_bytes)) as source:
        sr, channels = source.getframerate(), source.getnchannels()
        audio = np.frombuffer(source.readframes(source.getnframes()), np.int16).astype(np.float32) / 32768
    if channels > 1:
        audio = audio.reshape(-1, channels).mean(1)
    if sr != 16000:
        audio = np.interp(np.arange(0, len(audio), sr / 16000), np.arange(len(audio)), audio).astype(np.float32)
    segments, _ = stt_model().transcribe(audio, language="en", beam_size=1, without_timestamps=True,
                                         condition_on_previous_text=False, vad_filter=True,
                                         initial_prompt=VOCABULARY)
    return " ".join(segment.text for segment in segments).strip()


def restart_after_sleep():
    """Hibernating breaks what's loaded on the GPU. The clock jumping ahead means the PC slept:
    quit, and windows/run.ps1 starts this again fresh."""
    last = time.time()
    while True:
        time.sleep(5)
        if time.time() - last > 30:
            print("The PC slept: restarting.", flush=True)
            os._exit(0)
        last = time.time()


# Someone at the PC (or on it through Moonlight) within this long keeps it awake.
IN_USE = 15 * 60


def idle_seconds():
    """Since the last key press or mouse move (Windows)."""
    import ctypes

    class LastInput(ctypes.Structure):
        _fields_ = [("size", ctypes.c_uint), ("tick", ctypes.c_uint)]

    info = LastInput(ctypes.sizeof(LastInput), 0)
    if not ctypes.windll.user32.GetLastInputInfo(ctypes.byref(info)):
        return float("inf")
    return ((ctypes.windll.kernel32.GetTickCount() - info.tick) & 0xFFFFFFFF) / 1000


def hibernate():
    time.sleep(1)  # let the answer go out first
    subprocess.run(["shutdown", "/h"], check=False)


class Handler(BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def reply(self, status, body, content_type="application/json"):
        if not isinstance(body, bytes):
            body = json.dumps(body).encode()
        self.send_response(status)
        self.send_header("Content-Type", content_type)
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def authorized(self):
        return bool(SECRET) and hmac.compare_digest(self.headers.get("X-Assistant-Secret", ""), SECRET)

    def do_GET(self):
        if self.path == "/health":
            return self.reply(200, {"ready": _tts is not None and _stt is not None})
        self.reply(404, {"error": "Not Found"})

    def do_POST(self):
        if not self.authorized():
            return self.reply(401, {"error": "Unauthorized"})
        body = self.rfile.read(int(self.headers.get("Content-Length", 0)))
        started = time.time()
        try:
            if self.path == "/sleep":
                if sys.platform != "win32":
                    return self.reply(501, {"error": "only on Windows"})
                if idle_seconds() < IN_USE:
                    return self.reply(409, {"error": "someone is using the PC"})
                threading.Thread(target=hibernate, daemon=True).start()
                return self.reply(202, {"sleeping": True})
            if self.path == "/tts":
                text = json.loads(body or b"{}").get("text", "").strip()[:600]
                if not text:
                    return self.reply(400, {"error": "text is required"})
                wav = speak(text)
                print(f"tts {len(text)} chars in {time.time() - started:.1f}s", flush=True)
                return self.reply(200, wav, "audio/wav")
            if self.path == "/stt":
                text = transcribe(body)
                print(f"stt in {time.time() - started:.1f}s: {text!r}", flush=True)
                return self.reply(200, {"text": text})
            self.reply(404, {"error": "Not Found"})
        except Exception as error:
            print(f"{self.path} failed: {error}", file=sys.stderr, flush=True)
            self.reply(500, {"error": str(error)})


if __name__ == "__main__":
    if not SECRET:
        print("ASSISTANT_SECRET is not set: every request will be refused.", flush=True)
    # Load both models in the background, so the first question isn't the slow one.
    threading.Thread(target=tts_model, daemon=True).start()
    threading.Thread(target=stt_model, daemon=True).start()
    if sys.platform == "win32":
        threading.Thread(target=restart_after_sleep, daemon=True).start()
    print(f"Voice server on http://{HOST}:{PORT}", flush=True)
    ThreadingHTTPServer((HOST, PORT), Handler).serve_forever()
