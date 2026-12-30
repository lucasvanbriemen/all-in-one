"""Jarvis's voice: text to speech with Chatterbox, on the processor. About 7 seconds of work per second of speech."""
import io
import re
import wave
from pathlib import Path

import numpy as np
import torch
from chatterbox.tts import ChatterboxTTS

SAMPLE = Path(__file__).resolve().parent / "voices" / "p362.wav"  # the voice to copy (see voices/CREDITS)
EXAGGERATION = 0.5
PACE = 0.45          # Chatterbox's cfg_weight: lower is slower and calmer
TEMPERATURE = 0.8
VOICEBOX_STEPS = 4   # flow-matching steps: 10 is the default, 4 is ~30% faster with no audible loss
THREADS = 5          # one processor core stays free for everything else on the server

LOUDNESS = 0.22      # average level of the speech (about -13 dBFS); this is Jarvis's volume knob
PAUSE = 0.2          # seconds between sentences

# Notes, seconds per note and volume; 0 is a pause. The alarm rises gently, three times.
CHIMES = {
    "notice": [([523, 784], 0.12, 0.25)],
    "alarm": [([523, 659, 784, 0], 0.22, volume) for volume in (0.15, 0.25, 0.35)],
}


class Voice:
    def __init__(self):
        torch.set_num_threads(THREADS)
        self.model = ChatterboxTTS.from_pretrained(device="cpu")
        self.rate = self.model.sr
        inference = self.model.s3gen.inference
        self.model.s3gen.inference = lambda *a, **k: inference(*a, **{"n_cfm_timesteps": VOICEBOX_STEPS, **k})
        self.model.prepare_conditionals(str(SAMPLE), exaggeration=EXAGGERATION)

    def message(self, text, chime):
        """The chime and every sentence, as one WAV file."""
        pause = np.zeros(int(self.rate * PAUSE), np.float32)
        parts = [tones(self.rate, *notes) for notes in CHIMES[chime]]
        for sentence in re.split(r"(?<=[.!?])\s+", text.strip()):
            parts += [pause, self.speak(sentence)]
        return to_wav(np.concatenate(parts), self.rate)

    def speak(self, sentence):
        audio = self.model.generate(sentence, exaggeration=EXAGGERATION, cfg_weight=PACE, temperature=TEMPERATURE)
        return polish(audio.squeeze().cpu().numpy().astype(np.float32), self.rate)


def tones(rate, notes, duration, volume):
    t = np.arange(int(rate * duration)) / rate
    envelope = np.minimum(1, np.minimum(t / 0.008, (duration - t) / 0.03))
    return np.concatenate([np.sin(2 * np.pi * note * t) * envelope * volume for note in notes]).astype(np.float32)


def polish(audio, rate):
    """Trim silence at both ends, short fades, and the same loudness for every sentence."""
    loud = np.flatnonzero(np.abs(audio) > 0.02)
    if loud.size:
        pad = int(0.08 * rate)
        audio = audio[max(loud[0] - pad, 0): loud[-1] + pad].copy()
    fade = min(int(0.01 * rate), len(audio) // 2)
    if fade:
        audio[:fade] *= np.linspace(0, 1, fade)
        audio[-fade:] *= np.linspace(1, 0, fade)
    return limit(audio * LOUDNESS / (np.sqrt(np.mean(audio ** 2)) or 1))


def limit(audio, knee=0.6, ceiling=0.95):
    """Rounds off the peaks instead of cutting them, so louder doesn't mean crackling."""
    level, room = np.abs(audio), ceiling - knee
    return np.where(level > knee, np.sign(audio) * (knee + room * np.tanh((level - knee) / room)), audio).astype(np.float32)


def to_wav(audio, rate):
    file = io.BytesIO()
    with wave.open(file, "wb") as out:
        out.setnchannels(1)
        out.setsampwidth(2)
        out.setframerate(rate)
        out.writeframes((audio * 32767).astype("<i2").tobytes())
    return file.getvalue()
