#!/usr/bin/env python3
"""The Save Agent — a tiny save-game server for Everyday Cool games.

One Python file, standard library only (the Baton Box pattern). A game that
can turn itself into text (a Dash Builder share code, say) can POST that text
here under a name; the agent keeps it as a plain JSON file on disk and hands
it back by name, and /play/<game>/<name> opens the game with the save loaded.

Run:  python save_agent.py [--port 8919] [--lan]
Home: the folder this file lives in (override with SAVE_AGENT_HOME).
      saves/  one folder per game, one .json file per save
      games/  game pages the agent serves (e.g. dash-builder.html)
"""
import sys
try:
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    sys.stderr.reconfigure(encoding="utf-8", errors="replace")
except Exception:
    pass

import argparse, json, os, re
from datetime import datetime, timezone
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlparse, parse_qs, quote

VERSION = "1.0.0"
IDENTITY = "save-agent"
MAX_DATA = 262144  # characters of save text per save

BASE = Path(os.environ.get("SAVE_AGENT_HOME") or Path(__file__).resolve().parent)
SAVES = BASE / "saves"
GAMES = BASE / "games"

SLUG_OK = re.compile(r"^[a-z0-9][a-z0-9-]{0,47}$")

def slugify(text):
    s = re.sub(r"[^a-z0-9]+", "-", str(text).strip().lower()).strip("-")
    return s[:48].strip("-")

def valid_game(game):
    return bool(SLUG_OK.match(game or ""))

def save_path(game, name):
    return SAVES / game / (name + ".json")

def read_save(game, name):
    p = save_path(game, name)
    if not p.is_file():
        return None
    try:
        return json.loads(p.read_text(encoding="utf-8"))
    except Exception:
        return None

def list_saves(game):
    folder = SAVES / game
    out = []
    if folder.is_dir():
        for p in sorted(folder.glob("*.json")):
            try:
                doc = json.loads(p.read_text(encoding="utf-8"))
                out.append({"name": doc.get("name", p.stem),
                            "saved_at": doc.get("saved_at", ""),
                            "bytes": len(doc.get("data", ""))})
            except Exception:
                continue
    return out

def game_page(game):
    flat = GAMES / (game + ".html")
    if flat.is_file():
        return "/games/" + game + ".html"
    nested = GAMES / game / "index.html"
    if nested.is_file():
        return "/games/" + game + "/"
    return None

MIME = {".html": "text/html; charset=utf-8", ".js": "text/javascript",
        ".css": "text/css", ".json": "application/json", ".txt": "text/plain; charset=utf-8",
        ".png": "image/png", ".jpg": "image/jpeg", ".webp": "image/webp",
        ".svg": "image/svg+xml", ".ico": "image/x-icon"}

def esc(text):
    return (str(text).replace("&", "&amp;").replace("<", "&lt;")
            .replace(">", "&gt;").replace('"', "&quot;"))

class Handler(BaseHTTPRequestHandler):
    server_version = "SaveAgent/" + VERSION

    def log_message(self, fmt, *args):
        print("[save-agent]", self.address_string(), fmt % args)

    # -- helpers ---------------------------------------------------------
    def send_json(self, code, obj):
        body = json.dumps(obj).encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type", "application/json")
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def send_html(self, code, html):
        body = html.encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type", "text/html; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_OPTIONS(self):
        self.send_response(204)
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, DELETE, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type")
        self.send_header("Content-Length", "0")
        self.end_headers()

    # -- routes ----------------------------------------------------------
    def do_GET(self):
        u = urlparse(self.path)
        parts = [p for p in u.path.split("/") if p]
        if u.path == "/api/ping":
            return self.send_json(200, {"agent": IDENTITY, "version": VERSION})
        if u.path == "/api/list":
            game = (parse_qs(u.query).get("game") or [""])[0]
            if not valid_game(game):
                return self.send_json(400, {"ok": False, "error": "bad game name"})
            return self.send_json(200, {"game": game, "saves": list_saves(game)})
        if len(parts) == 4 and parts[0] == "api" and parts[1] == "save":
            game, name = parts[2], parts[3]
            if not valid_game(game):
                return self.send_json(400, {"ok": False, "error": "bad game name"})
            doc = read_save(game, slugify(name))
            if doc is None:
                return self.send_json(404, {"ok": False, "error": "no such save"})
            return self.send_json(200, doc)
        if len(parts) == 3 and parts[0] == "play":
            return self.play(parts[1], parts[2])
        if parts and parts[0] == "games":
            return self.static(u.path)
        if u.path == "/":
            return self.home()
        return self.send_json(404, {"ok": False, "error": "not found"})

    def do_POST(self):
        u = urlparse(self.path)
        if u.path != "/api/save":
            return self.send_json(404, {"ok": False, "error": "not found"})
        try:
            length = int(self.headers.get("Content-Length") or 0)
        except ValueError:
            length = 0
        raw = self.rfile.read(min(length, MAX_DATA * 2 + 4096)) if length else b""
        try:
            doc = json.loads(raw.decode("utf-8"))
        except Exception:
            return self.send_json(400, {"ok": False, "error": "body must be JSON"})
        game = doc.get("game") or ""
        if not valid_game(game):
            return self.send_json(400, {"ok": False, "error": "bad game name"})
        name = slugify(doc.get("name") or "")
        if not name:
            return self.send_json(400, {"ok": False, "error": "the save needs a name"})
        data = doc.get("data")
        if not isinstance(data, str) or not data:
            return self.send_json(400, {"ok": False, "error": "data must be text"})
        if len(data) > MAX_DATA:
            return self.send_json(413, {"ok": False, "error": "save too large (256 KB of text max)"})
        record = {"game": game, "name": name,
                  "saved_at": datetime.now(timezone.utc).isoformat(timespec="seconds"),
                  "data": data}
        folder = SAVES / game
        folder.mkdir(parents=True, exist_ok=True)
        save_path(game, name).write_text(json.dumps(record, indent=1), encoding="utf-8")
        print(f"[save-agent] saved {game}/{name} ({len(data)} chars)")
        return self.send_json(200, {"ok": True, "name": name,
                                    "play": f"/play/{game}/{name}"})

    def do_DELETE(self):
        u = urlparse(self.path)
        parts = [p for p in u.path.split("/") if p]
        if len(parts) == 4 and parts[0] == "api" and parts[1] == "save":
            game, name = parts[2], slugify(parts[3])
            if not valid_game(game):
                return self.send_json(400, {"ok": False, "error": "bad game name"})
            p = save_path(game, name)
            if not p.is_file():
                return self.send_json(404, {"ok": False, "error": "no such save"})
            p.unlink()
            print(f"[save-agent] deleted {game}/{name}")
            return self.send_json(200, {"ok": True})
        return self.send_json(404, {"ok": False, "error": "not found"})

    def play(self, game, name):
        if not valid_game(game):
            return self.send_html(400, "<h1>Bad game name.</h1>")
        slug = slugify(name)
        if read_save(game, slug) is None:
            return self.send_html(404, f"<h1>No save called {esc(slug)} for {esc(game)}.</h1>"
                                       "<p><a href=\"/\">Back to the shelf</a></p>")
        page = game_page(game)
        if page is None:
            return self.send_html(200, f"<h1>The save is here — the game is not (yet).</h1>"
                f"<p>The save <b>{esc(slug)}</b> for <b>{esc(game)}</b> is on the shelf, "
                f"but there is no <code>{esc(game)}.html</code> in my <code>games/</code> folder "
                "to play it in. Put the game file there and this link will work.</p>"
                "<p><a href=\"/\">Back to the shelf</a></p>")
        self.send_response(302)
        self.send_header("Location", page + "?save=" + quote(slug))
        self.send_header("Content-Length", "0")
        self.end_headers()

    def static(self, path):
        rel = Path(path).relative_to("/games")
        target = (GAMES / rel).resolve()
        try:
            target.relative_to(GAMES.resolve())
        except ValueError:
            return self.send_json(403, {"ok": False, "error": "outside the games folder"})
        if not target.is_file():
            return self.send_json(404, {"ok": False, "error": "no such file"})
        body = target.read_bytes()
        self.send_response(200)
        self.send_header("Content-Type", MIME.get(target.suffix.lower(), "application/octet-stream"))
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def home(self):
        games = []
        if SAVES.is_dir():
            games = sorted(d.name for d in SAVES.iterdir() if d.is_dir())
        rows = []
        for game in games:
            for s in list_saves(game):
                rows.append(f'<li><a href="/play/{game}/{s["name"]}">&#9654; {esc(game)} / '
                            f'<b>{esc(s["name"])}</b></a> <small>saved {esc(s["saved_at"][:10])}, '
                            f'{s["bytes"]} characters</small></li>')
        shelf = "\n".join(rows) if rows else "<li>Nothing saved yet. Open a game through me and press its Save button.</li>"
        self.send_html(200, f"""<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><title>The Save Agent</title>
<style>body{{font-family:system-ui,sans-serif;max-width:640px;margin:40px auto;padding:0 16px;line-height:1.55}}
small{{color:#666}} code{{background:#f0f0f0;padding:1px 5px;border-radius:4px}}</style></head>
<body><h1>The Save Agent</h1>
<p>I keep saved games for the games in my <code>games/</code> folder, as plain files in
<code>saves/</code> that you can open and read. A game page opened <em>through</em> me
(<code>/games/&hellip;</code>) can save to me and load from me.</p>
<h2>On the shelf</h2><ul>{shelf}</ul>
<p><small>Save Agent v{VERSION} &middot; a Nerd Heaven lesson in Everyday Cool.</small></p>
</body></html>""")

def main():
    ap = argparse.ArgumentParser(description="The Save Agent — tiny save-game server")
    ap.add_argument("--port", type=int, default=8919)
    ap.add_argument("--lan", action="store_true", help="listen on the whole local network, not just this machine")
    args = ap.parse_args()
    SAVES.mkdir(parents=True, exist_ok=True)
    GAMES.mkdir(parents=True, exist_ok=True)
    host = "0.0.0.0" if args.lan else "127.0.0.1"
    srv = ThreadingHTTPServer((host, args.port), Handler)
    print("=" * 56)
    print("  THE SAVE AGENT  v" + VERSION)
    print("  Shelf (this machine):  http://localhost:%d/" % args.port)
    if args.lan:
        print("  --lan is ON: other machines on this network can reach me too.")
    print("  Games folder: " + str(GAMES))
    print("  Saves folder: " + str(SAVES))
    print("  Stop me with Ctrl+C. I keep nothing anywhere else.")
    print("=" * 56)
    try:
        srv.serve_forever()
    except KeyboardInterrupt:
        print("\n[save-agent] stopped.")

if __name__ == "__main__":
    main()
