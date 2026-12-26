"""Plays Jarvis's voice and chimes."""
import threading
import time

import numpy as np
import sounddevice as sd


class Player:
    """Plays audio back-to-back from a buffer the sound card pulls from."""

    def __init__(self, device, rate):
        self.rate = rate
        self.chimes = {
            "listening": self.tone([660, 990]),
            "not_heard": self.tone([660, 440]),
            "notice": self.tone([523, 784], 0.12, 0.12),
            # Gentle and rising, three times: an alarm that doesn't make you jump.
            "alarm": np.concatenate([self.tone([523, 659, 784, 0], 0.22, v) for v in (0.08, 0.13, 0.18)]),
        }
        self.buffer, self.lock = np.zeros(0, np.float32), threading.Lock()
        self.out = sd.OutputStream(samplerate=rate, channels=1, dtype="float32", blocksize=1024,
                                   device=device, callback=self.fill)
        self.out.start()

    def tone(self, freqs, duration=0.09, volume=0.18):
        """One short note per frequency (0 = a pause)."""
        t = np.arange(int(self.rate * duration)) / self.rate
        envelope = np.minimum(1, np.minimum(t / 0.008, (duration - t) / 0.03))
        return np.concatenate([np.sin(2 * np.pi * freq * t) * envelope * volume for freq in freqs]).astype(np.float32)

    def fill(self, outdata, frames, _time, _status):
        with self.lock:
            n = min(frames, len(self.buffer))
            outdata[:n, 0] = self.buffer[:n]
            outdata[n:, 0] = 0
            self.buffer = self.buffer[n:]

    def play(self, audio):
        with self.lock:
            self.buffer = np.concatenate([self.buffer, audio])

    def chime(self, name):
        self.play(self.chimes[name])

    def wait(self):
        while len(self.buffer):
            time.sleep(0.05)
