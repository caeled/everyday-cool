#!/usr/bin/env python3
"""The Planetarium Session Server — share one sky between headsets on your
own network.

WHAT IT IS
  A tiny state relay in the Save Agent pattern (Steven Powell's house
  pattern: a dumb store with names on it). The Planetarium Theatre's
  console state — place, clock, layers, spotlight, and which show is
  playing — is a small piece of JSON. One headset (the presenter) saves
  that state here whenever it changes; the other headsets (the audience)
  poll for it and set their own consoles to match. Every headset renders
  its own sky from the same engine, so nothing streams: the server only
  ever holds a few hundred bytes. The sky is a moving game state, and
  this is the relay that carries it.

HOW TO USE IT
  1. Put this file inside the Everyday Cool VR pack folder (it already
     lives there, in projects/vr-zone/) — or anywhere inside the
     Everyday Cool collection. It finds the theatre by walking up to the
     folder that holds projects/tonights-sky/theatre.html and serves
     the pages from there.
  2. Run it:   python session-server.py        (Python 3, nothing to
     install — standard library only.) It listens on port 8920.
  3. On the computer it prints an address like http://192.168.1.20:8920/
     On EACH headset's browser, open that address and follow the link
     to the Planetarium Theatre. (The theatre must be opened from THIS
     server for sharing to work — a page served from the public site
     cannot reach a server on your home network.)
  4. In the theatre, open the console's SHOWS tab: one person presses
     PRESENT, the others press FOLLOW. From then on the presenter's
     place, time, sky layers, spotlight and shows drive every dome.
     Press OFF to take a console back.
  5. Ctrl+C stops the server. Session states are kept in a folder named
     .session-states next to this file, so a restart does not lose the
     room.

SAFETY, PLAINLY
  There is no password. Anyone on your home network who knows the
  session name ("planetarium") can read or overwrite the state. That
  is the right size of lock for a family planetarium; do not run this
  on a network you do not trust, and do not port-forward it to the
  internet.

By Steven Powell (Caeled). Shareware — see REGISTER.txt in the pack.
"""

import json
import os
import re
import socket
import sys
import threading
import time
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import unquote, urlparse

PORT = 8920
STATE_DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), ".session-states")
NAME_OK = re.compile(r"^[a-z0-9][a-z0-9\-]{0,39}$")
_lock = threading.Lock()
_states = {}  # name -> {"seq": int, "saved_at": float, "state": object}


def find_root():
    """Walk up from this file until the theatre page shows — that folder
    is the web root (the VR pack root, or the collection root)."""
    d = os.path.dirname(os.path.abspath(__file__))
    for _ in range(6):
        if os.path.isfile(os.path.join(d, "projects", "tonights-sky", "theatre.html")):
            return d
        parent = os.path.dirname(d)
        if parent == d:
            break
        d = parent
    return os.path.dirname(os.path.abspath(__file__))


def load_states():
    os.makedirs(STATE_DIR, exist_ok=True)
    for fn in os.listdir(STATE_DIR):
        if fn.endswith(".json"):
            try:
                with open(os.path.join(STATE_DIR, fn), encoding="utf-8") as f:
                    _states[fn[:-5]] = json.load(f)
            except Exception:
                pass


def save_state(name, state):
    with _lock:
        cur = _states.get(name, {"seq": 0})
        rec = {"seq": cur["seq"] + 1, "saved_at": time.time(), "state": state}
        _states[name] = rec
        with open(os.path.join(STATE_DIR, name + ".json"), "w", encoding="utf-8") as f:
            json.dump(rec, f)
        return rec


def lan_ip():
    try:
        s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        s.connect(("8.8.8.8", 80))
        ip = s.getsockname()[0]
        s.close()
        return ip
    except Exception:
        return "127.0.0.1"


LANDING = """<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Planetarium Session Server · Everyday Cool</title>
<style>body{{font-family:system-ui,sans-serif;background:#060a16;color:#e6edf8;
margin:0;padding:24px;line-height:1.55}} main{{max-width:640px;margin:0 auto}}
h1{{color:#ffcf7d;font-size:24px}} a{{color:#9fd8ff}} code{{background:#16213a;
padding:0 5px;border-radius:4px}} .card{{border:1px solid #2b3d5e;border-radius:12px;
padding:14px 18px;margin:14px 0;background:#0a1120}} .dim{{color:#8fa6cc}}</style>
</head><body><main>
<h1>The Planetarium Session Server</h1>
<p>One sky, shared between headsets on this network. Open the theatre
<strong>from this server</strong> on every headset:</p>
<div class="card"><a href="/projects/tonights-sky/theatre.html"><strong>Enter the
Planetarium Theatre</strong></a><br>
<span class="dim">Then, in the console's SHOWS tab: one person presses
<strong>PRESENT</strong>, the others press <strong>FOLLOW</strong>.</span></div>
<p>The presenter's place, time, sky layers, spotlight and shows then drive
every dome. Each headset still renders its own sky and everyone keeps their
own head — only the console state is shared.</p>
<p class="dim">Session name: <code>planetarium</code> · State endpoint:
<code>/state/planetarium</code> · This server has no password; it is meant
for a home network you trust.</p>
</main></body></html>"""


class Handler(SimpleHTTPRequestHandler):
    def __init__(self, *a, **kw):
        super().__init__(*a, directory=ROOT, **kw)

    def log_message(self, fmt, *args):
        sys.stdout.write("%s %s\n" % (time.strftime("%H:%M:%S"), fmt % args))

    def _json(self, code, obj):
        body = json.dumps(obj).encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        path = urlparse(self.path).path
        if path == "/":
            body = LANDING.encode("utf-8")
            self.send_response(200)
            self.send_header("Content-Type", "text/html; charset=utf-8")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)
            return
        if path == "/health":
            self._json(200, {"ok": True, "sessions": sorted(_states.keys())})
            return
        if path.startswith("/state/"):
            name = unquote(path[len("/state/"):])
            if not NAME_OK.match(name):
                self._json(400, {"error": "bad session name"})
                return
            rec = _states.get(name)
            if rec is None:
                self._json(404, {"seq": 0, "state": None})
            else:
                self._json(200, rec)
            return
        super().do_GET()

    def do_POST(self):
        path = urlparse(self.path).path
        if path.startswith("/state/"):
            name = unquote(path[len("/state/"):])
            if not NAME_OK.match(name):
                self._json(400, {"error": "bad session name"})
                return
            try:
                n = int(self.headers.get("Content-Length", "0"))
                if n > 1_000_000:
                    self._json(413, {"error": "state too large"})
                    return
                state = json.loads(self.rfile.read(n) or b"null")
            except Exception:
                self._json(400, {"error": "state must be JSON"})
                return
            rec = save_state(name, state)
            self._json(200, {"seq": rec["seq"], "saved_at": rec["saved_at"]})
            return
        self._json(404, {"error": "not found"})

    def guess_type(self, path):
        # A .py file is a download, never a page.
        if path.endswith(".py"):
            return "application/octet-stream"
        return super().guess_type(path)


ROOT = find_root()

if __name__ == "__main__":
    load_states()
    server = ThreadingHTTPServer(("0.0.0.0", PORT), Handler)
    print("Planetarium Session Server")
    print("  serving pages from: %s" % ROOT)
    print("  on this computer:   http://127.0.0.1:%d/" % PORT)
    print("  on your network:    http://%s:%d/" % (lan_ip(), PORT))
    print("Open that address on each headset, enter the theatre, and in the")
    print("console's SHOWS tab: one person PRESENTs, the others FOLLOW.")
    print("Ctrl+C stops the server.")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nstopped")
