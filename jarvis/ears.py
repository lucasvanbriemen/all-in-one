"""Jarvis's ears: the microphone, the wake word (openWakeWord) and speech to text (Whisper)."""
import collections
import os
import queue
import time
from pathlib import Path

import numpy as np
import sounddevice as sd
import torch
from openwakeword.model import Model
from openwakeword.utils import download_models

# Whisper needs the CUDA libraries that come with PyTorch, which Windows only finds like this.
os.environ["PATH"] = str(Path(torch.__file__).parent / "lib") + os.pathsep + os.environ["PATH"]
from faster_whisper import WhisperModel

RATE, FRAME = 16000, 1280  # openWakeWord wants 80 ms frames of 16 kHz audio
WAKE_THRESHOLD = 0.5
# Words Whisper should expect, so "WhatsApp" isn't heard as "what side".
VOCABULARY = "Jarvis, WhatsApp, Slack, IKEA, email, notifications, lights, bedroom, living room, heating, thermostat, alarm, snooze."


def loudness(frame):
    return float(np.sqrt(np.mean(frame.astype(np.float32) ** 2)))


class Ears:
    def __init__(self, device):
        self.whisper = WhisperModel("small.en", device="cuda", compute_type="float16")
        download_models(["hey_jarvis"])
        self.wake = Model(wakeword_models=["hey_jarvis"], inference_framework="onnx")
        self.recent = collections.deque(maxlen=int(1.5 * RATE / FRAME))  # recent loudness: the room's noise floor
        self.frames = queue.Queue()
        self.mic = sd.InputStream(samplerate=RATE, channels=1, dtype="int16", blocksize=FRAME, device=device,
                                  callback=lambda data, *_: self.frames.put(data[:, 0].copy()))
        self.mic.start()

    def heard_wake_word(self):
        """Listens to the next 80 ms."""
        try:
            frame = self.frames.get(timeout=0.5)
        except queue.Empty:
            return False
        self.recent.append(loudness(frame))
        return max(self.wake.predict(frame).values()) >= WAKE_THRESHOLD

    def record_question(self, max_wait=4.0, max_length=12.0, end_silence=0.8):
        """From now until you stop talking. None if you said nothing."""
        floor = float(np.median(self.recent)) if self.recent else 200.0
        start_level, keep_level = max(floor * 3.0, 350), max(floor * 2.0, 250)
        audio, started, quiet, began = [], False, 0.0, time.time()
        while True:
            frame = self.frames.get()
            level = loudness(frame)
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
        segments, _ = self.whisper.transcribe(audio.astype(np.float32) / 32768, language="en", beam_size=1,
                                              without_timestamps=True, condition_on_previous_text=False,
                                              vad_filter=True, initial_prompt=VOCABULARY)
        return " ".join(segment.text for segment in segments).strip()

    def flush(self):
        """Forget what the mic heard while Jarvis talked, so it doesn't wake itself."""
        while not self.frames.empty():
            self.frames.get_nowait()
        self.wake.reset()
