"""Turns what Jarvis says into sound (see README.md). Only Rails talks to it (Assistant::Speaker).

  POST /speak  {"text", "chime"}  -> a WAV file; one at a time, so this can take minutes
  GET  /health                    -> {"ready": true}, only once the voice has loaded

/speak needs the X-Assistant-Secret header.
"""
import hmac
import json
import os
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

os.environ["TQDM_DISABLE"] = "1"  # no progress bars in the log
from voice import CHIMES, Voice

PORT = int(os.environ.get("VOICE_CONNECTOR_PORT", 4006))
SECRET = os.environ["ASSISTANT_SECRET"]
MAX_TEXT = 1500


class Handler(BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def reply(self, status, body):
        kind = "audio/wav" if isinstance(body, bytes) else "application/json"
        data = body if isinstance(body, bytes) else json.dumps(body).encode()
        self.send_response(status)
        self.send_header("Content-Type", kind)
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def do_GET(self):
        self.reply(200, {"ready": True}) if self.path == "/health" else self.reply(404, {"error": "Not Found"})

    def do_POST(self):
        if not hmac.compare_digest(self.headers.get("X-Assistant-Secret", "").encode(), SECRET.encode()):
            return self.reply(401, {"error": "Unauthorized"})
        if self.path != "/speak":
            return self.reply(404, {"error": "Not Found"})
        try:
            body = json.loads(self.rfile.read(int(self.headers.get("Content-Length", 0))))
            text, chime = body["text"].strip()[:MAX_TEXT], body.get("chime", "notice")
        except (ValueError, KeyError, TypeError, AttributeError):
            return self.reply(400, {"error": "send JSON with a text"})
        if not text or chime not in CHIMES:
            return self.reply(422, {"error": f"text can't be empty, and chime is one of {', '.join(CHIMES)}"})

        with busy:
            started = time.time()
            try:
                audio = voice.message(text, chime)
            except Exception as error:
                print("couldn't make speech:", error, flush=True)
                return self.reply(500, {"error": "couldn't make speech"})
            print(f"made {len(text)} characters of speech in {time.time() - started:.0f}s", flush=True)
        self.reply(200, audio)


if __name__ == "__main__":
    busy = threading.Lock()
    voice = Voice()
    print(f"Ready on port {PORT}", flush=True)
    ThreadingHTTPServer(("127.0.0.1", PORT), Handler).serve_forever()
