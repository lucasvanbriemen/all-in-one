"""Jarvis, on the Windows PC with the GPU, microphone and speaker (see README.md).

- Listens for "hey Jarvis"; nothing leaves this PC until it hears that.
- Then writes down your question, asks the app (Rails /assistant/ask, which asks Claude) and says the
  answer. If Jarvis asks something back, just answer: no need to say "hey Jarvis" again.
- Rails makes it talk on its own (greetings, read-outs, good morning) through server.py.

Settings in C:\\jarvis\\.env: ASSISTANT_SECRET, and SPEAKER_MIC / SPEAKER_OUTPUT if the default audio
devices are wrong (names or numbers from `python -m sounddevice`).
"""
import json
import os
import queue
import re
import threading
import time
import urllib.error
import urllib.request
from pathlib import Path

from dotenv import load_dotenv

import server
from ears import Ears
from player import Player
from voice import Voice

load_dotenv(Path(__file__).resolve().parent.parent / ".env")

SECRET = os.environ["ASSISTANT_SECRET"]
AIO_URL = "https://aio.ltvb.nl"
# After this long without a question, the next one starts a fresh conversation.
FORGET_AFTER = 10 * 60
STOP_WORDS = {"stop", "never mind", "nevermind", "cancel", "nothing", "shut up", "be quiet"}


def log(*parts):
    print(time.strftime("%H:%M:%S"), *parts, flush=True)


def device(setting):
    """A name or a number; None is the Windows default."""
    value = os.environ.get(setting)
    return int(value) if value and value.isdigit() else value or None


def restart_after_sleep():
    """Hibernating breaks the audio devices and what's loaded on the GPU. The clock jumping ahead means
    the PC slept: quit, and windows/run.ps1 starts this again fresh."""
    last = time.time()
    while True:
        time.sleep(5)
        if time.time() - last > 30:
            log("The PC slept: restarting.")
            os._exit(0)
        last = time.time()


def post(path, body, timeout):
    headers = {"Content-Type": "application/json", "X-Assistant-Secret": SECRET}
    request = urllib.request.Request(f"{AIO_URL}{path}", json.dumps(body).encode(), headers)
    with urllib.request.urlopen(request, timeout=timeout) as response:
        return response.read()


class Jarvis:
    def __init__(self):
        self.voice = Voice()
        self.player = Player(device("SPEAKER_OUTPUT"), self.voice.rate)
        self.ears = Ears(device("SPEAKER_MIC"))
        self.announcements = queue.Queue()  # from Rails, said whenever Jarvis isn't busy
        self.last_question = 0.0

    def run(self):
        log('Listening for "hey Jarvis"…')
        while True:
            try:
                if not self.announcements.empty():
                    self.announce(*self.announcements.get())
                elif self.ears.heard_wake_word():
                    self.conversation()
                else:
                    continue
            except Exception as error:
                log("error:", error)
                self.player.chime("not_heard")
            self.player.wait()
            self.ears.flush()

    def announce(self, text, chime):
        log(f"Jarvis (on its own): {text}")
        self.player.chime(chime)
        self.say(text)

    def conversation(self):
        """After "hey Jarvis": question, answer, and follow-ups while Jarvis asks something back."""
        while True:
            self.player.chime("listening")
            audio = self.ears.record_question()
            started = time.time()
            text = "" if audio is None else self.ears.transcribe(audio)
            log(f"You: {text or '(nothing)'}")
            if not text or text.lower().strip(" .!?") in STOP_WORDS:
                return self.player.chime("not_heard")

            reply = self.ask(text)
            log(f"Jarvis: {reply}   [{time.time() - started:.1f}s]")
            self.say(reply)
            if not reply.rstrip().endswith("?"):
                return
            self.player.wait()
            self.ears.flush()

    def ask(self, text):
        if time.time() - self.last_question > FORGET_AFTER:
            try:
                post("/assistant/reset", {}, timeout=10)
            except Exception as error:
                log("couldn't start a fresh conversation:", error)
        self.last_question = time.time()
        try:
            return json.loads(post("/assistant/ask", {"text": text}, timeout=150))["reply"]
        except urllib.error.HTTPError as error:
            log("the app answered", error.code, error.read()[:200])
            return "Sorry, I can't think straight right now. The app didn't answer."
        except Exception as error:
            log("the app isn't reachable:", error)
            return "Sorry, I can't reach the app right now."

    def say(self, text):
        """Sentence by sentence, so the first one plays while the next is being made."""
        for sentence in re.split(r"(?<=[.!?])\s+", text.strip()):
            started = time.time()
            self.player.play(self.voice.speak(sentence))
            log(f"(made {len(sentence)} characters of speech in {time.time() - started:.1f}s)")


if __name__ == "__main__":
    threading.Thread(target=restart_after_sleep, daemon=True).start()
    log("Loading…")
    jarvis = Jarvis()
    server.start(SECRET, jarvis.announcements)
    jarvis.run()
