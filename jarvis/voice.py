"""Jarvis's voice: text to speech with Chatterbox."""
from pathlib import Path

import numpy as np
from chatterbox.tts import ChatterboxTTS

SAMPLE = Path(__file__).resolve().parent / "voices" / "p362.wav"  # the voice to copy (see voices/CREDITS)
EXAGGERATION = 0.5
PACE = 0.45          # Chatterbox's cfg_weight: lower is slower and calmer
TEMPERATURE = 0.8
VOICEBOX_STEPS = 4   # flow-matching steps: 10 is the default, 4 is ~30% faster with no audible loss


class Voice:
    def __init__(self):
        self.model = ChatterboxTTS.from_pretrained(device="cuda")
        self.rate = self.model.sr
        inference = self.model.s3gen.inference
        self.model.s3gen.inference = lambda *a, **k: inference(*a, **{"n_cfm_timesteps": VOICEBOX_STEPS, **k})
        self.model.prepare_conditionals(str(SAMPLE), exaggeration=EXAGGERATION)

    def speak(self, text):
        audio = self.model.generate(text, exaggeration=EXAGGERATION, cfg_weight=PACE, temperature=TEMPERATURE)
        return self.polish(audio.squeeze().cpu().numpy().astype(np.float32))

    def polish(self, audio):
        """Trim silence at both ends, short fades, and even out loudness."""
        loud = np.flatnonzero(np.abs(audio) > 0.02)
        if loud.size:
            pad = int(0.08 * self.rate)
            audio = audio[max(loud[0] - pad, 0): loud[-1] + pad]
        fade = min(int(0.01 * self.rate), len(audio) // 2)
        if fade:
            audio[:fade] *= np.linspace(0, 1, fade)
            audio[-fade:] *= np.linspace(1, 0, fade)
        rms = np.sqrt(np.mean(audio ** 2)) or 1
        return audio * min(0.1 / rms, 0.95 / (np.abs(audio).max() or 1))  # about -20 dBFS, never clipping
