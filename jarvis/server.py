"""What Rails can ask of this PC (Assistant::Speaker and Assistant::Pc).

  POST /say    {"text", "chime"}  -> 202; said as soon as Jarvis is free
  POST /sleep                     -> 202 and the PC hibernates, or 409 while someone's using it
  GET  /health                    -> {"ready": true}, only once Jarvis has loaded

The POSTs need the X-Assistant-Secret header.
"""
import ctypes
import hmac
import json
import subprocess
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

PORT = 4005
IN_USE = 15 * 60  # someone at the PC (or on it through Moonlight) within this long keeps it awake


def idle_seconds():
    """Since the last key press or mouse move."""
    class LastInput(ctypes.Structure):
        _fields_ = [("size", ctypes.c_uint), ("tick", ctypes.c_uint)]

    info = LastInput(ctypes.sizeof(LastInput), 0)
    ctypes.windll.user32.GetLastInputInfo(ctypes.byref(info))
    return ((ctypes.windll.kernel32.GetTickCount() - info.tick) & 0xFFFFFFFF) / 1000


def hibernate():
    subprocess.run(["shutdown", "/h"])


def start(secret, announcements):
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
            if self.path == "/health":
                return self.reply(200, {"ready": True})
            self.reply(404, {"error": "Not Found"})

        def do_POST(self):
            if not hmac.compare_digest(self.headers.get("X-Assistant-Secret", ""), secret):
                return self.reply(401, {"error": "Unauthorized"})
            if self.path == "/say":
                body = json.loads(self.rfile.read(int(self.headers["Content-Length"])))
                announcements.put((body["text"], body["chime"]))
                self.reply(202, {"queued": True})
            elif self.path == "/sleep":
                if idle_seconds() < IN_USE:
                    return self.reply(409, {"error": "someone is using the PC"})
                self.reply(202, {"sleeping": True})
                threading.Timer(1, hibernate).start()  # let the answer go out first
            else:
                self.reply(404, {"error": "Not Found"})

    server = ThreadingHTTPServer(("0.0.0.0", PORT), Handler)
    threading.Thread(target=server.serve_forever, daemon=True).start()
