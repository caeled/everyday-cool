"""
Games Relay -- two-player turn-based games over a home LAN.

Part of Everyday Cool (project #50, "games-relay"). Chess is the first
game; the API is game-agnostic so checkers, backgammon, and other
turn-based games can use the same relay later.

How to run:
    py -3.12 games_relay.py
    python3 games_relay.py
    python3 games_relay.py --port 8947
    python3 games_relay.py --selftest

Port: 8947 by default. Override with the GAMES_RELAY_PORT environment
variable or the --port N argument.

The relay serves this project's pages from its own folder (the folder
containing this script), so a headset browser and a desktop browser on
the LAN both reach the pages and the API from the same origin:
    http://<this-machine-ip>:8947/

API summary (all bodies are JSON; errors are {"error": "..."}):
    POST /api/create  {"game": "chess"}
        -> {"game_id", "code", "color": "white", "token"}
    POST /api/join    {"code": "XXXXXX"}
        -> {"game_id", "color": "black", "token"}
    GET  /api/state?game=<game_id>   (or ?code=<code>)
        -> {"game_id", "code", "game", "moves", "turn", "status",
            "result", "seats": {"white": true, "black": bool}}
    POST /api/move    {"game": <game_id>, "token": ..., "move": "e2e4",
                       optional "result": {"score": "1-0",
                                           "reason": "checkmate"}}
        -> the full state object, same shape as GET /api/state

The relay enforces turns only. It does not validate chess legality;
the clients share one engine for that.

Note: games are kept in memory only. Restarting the relay clears
every game in progress.
"""

import json
import os
import re
import secrets
import socket
import sys
import threading
import urllib.error
import urllib.parse
import urllib.request
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer

DEFAULT_PORT = 8947
CODE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"
CODE_LENGTH = 6
MOVE_RE = re.compile(r"^[a-h][1-8][a-h][1-8][qrbn]?$")

# In-memory game store, guarded by a lock.
# A game is a dict:
#   {id, code, game, white_token, black_token (or None), moves: [],
#    status: "waiting" | "playing" | "finished",
#    result: None | {score, reason}, created: epoch seconds}
STORE_LOCK = threading.Lock()
GAMES_BY_ID = {}
GAMES_BY_CODE = {}


def now_epoch():
    # Imported here only to keep the top imports grouped simply;
    # time is stdlib and cheap.
    import time

    return int(time.time())


def new_code():
    while True:
        code = "".join(secrets.choice(CODE_ALPHABET) for _ in range(CODE_LENGTH))
        if code not in GAMES_BY_CODE:
            return code


def new_game_id():
    while True:
        game_id = secrets.token_hex(6)
        if game_id not in GAMES_BY_ID:
            return game_id


def game_state(game):
    moves = list(game["moves"])
    turn = "white" if len(moves) % 2 == 0 else "black"
    return {
        "game_id": game["id"],
        "code": game["code"],
        "game": game["game"],
        "moves": moves,
        "turn": turn,
        "status": game["status"],
        "result": game["result"],
        "seats": {
            "white": game["white_token"] is not None,
            "black": game["black_token"] is not None,
        },
    }


def find_game_by_id(game_id):
    with STORE_LOCK:
        return GAMES_BY_ID.get(game_id)


def find_game_by_code(code):
    if not code:
        return None
    with STORE_LOCK:
        return GAMES_BY_CODE.get(code.strip().upper())


class RelayHandler(SimpleHTTPRequestHandler):
    # --- helpers -----------------------------------------------------

    def send_json(self, status, obj):
        body = json.dumps(obj).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Access-Control-Allow-Origin", "*")
        self.end_headers()
        self.wfile.write(body)

    def send_error_json(self, status, message):
        self.send_json(status, {"error": message})

    def read_json_body(self):
        length = int(self.headers.get("Content-Length") or 0)
        if length <= 0:
            return {}
        raw = self.rfile.read(length)
        if not raw:
            return {}
        try:
            data = json.loads(raw.decode("utf-8"))
        except (ValueError, UnicodeDecodeError):
            return None
        if not isinstance(data, dict):
            return None
        return data

    def is_api(self, path):
        return path == "/api" or path.startswith("/api/")

    # --- CORS preflight ----------------------------------------------

    def do_OPTIONS(self):
        parsed = urllib.parse.urlparse(self.path)
        if self.is_api(parsed.path):
            self.send_response(204)
            self.send_header("Access-Control-Allow-Origin", "*")
            self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
            self.send_header("Access-Control-Allow-Headers", "Content-Type")
            self.send_header("Content-Length", "0")
            self.end_headers()
            return
        self.send_error_json(404, "not found")

    # --- GET ----------------------------------------------------------

    def do_GET(self):
        parsed = urllib.parse.urlparse(self.path)
        if parsed.path == "/api/state":
            self.handle_state(parsed)
            return
        if self.is_api(parsed.path):
            self.send_error_json(404, "not found")
            return
        # Static files from the folder containing this script.
        super().do_GET()

    def handle_state(self, parsed):
        params = urllib.parse.parse_qs(parsed.query)
        game = None
        game_id_values = params.get("game")
        code_values = params.get("code")
        if game_id_values:
            game = find_game_by_id(game_id_values[0])
        elif code_values:
            game = find_game_by_code(code_values[0])
        if game is None:
            self.send_error_json(404, "game not found")
            return
        with STORE_LOCK:
            state = game_state(game)
        self.send_json(200, state)

    # --- POST ---------------------------------------------------------

    def do_POST(self):
        parsed = urllib.parse.urlparse(self.path)
        if parsed.path == "/api/create":
            self.handle_create()
        elif parsed.path == "/api/join":
            self.handle_join()
        elif parsed.path == "/api/move":
            self.handle_move()
        elif self.is_api(parsed.path):
            self.send_error_json(404, "not found")
        else:
            self.send_error_json(404, "not found")

    def handle_create(self):
        data = self.read_json_body()
        if data is None:
            self.send_error_json(400, "invalid JSON body")
            return
        game_name = data.get("game") or "chess"
        with STORE_LOCK:
            game_id = new_game_id()
            code = new_code()
            token = secrets.token_urlsafe(18)
            game = {
                "id": game_id,
                "code": code,
                "game": game_name,
                "white_token": token,
                "black_token": None,
                "moves": [],
                "status": "waiting",
                "result": None,
                "created": now_epoch(),
            }
            GAMES_BY_ID[game_id] = game
            GAMES_BY_CODE[code] = game
        print("create code=%s game=%s moves=0" % (code, game_name), flush=True)
        self.send_json(
            200,
            {"game_id": game_id, "code": code, "color": "white", "token": token},
        )

    def handle_join(self):
        data = self.read_json_body()
        if data is None:
            self.send_error_json(400, "invalid JSON body")
            return
        code = data.get("code") or ""
        game = find_game_by_code(str(code))
        if game is None:
            self.send_error_json(404, "game not found")
            return
        with STORE_LOCK:
            if game["black_token"] is not None:
                self.send_error_json(409, "game already has two players")
                return
            token = secrets.token_urlsafe(18)
            game["black_token"] = token
            game["status"] = "playing"
            game_id = game["id"]
            code_out = game["code"]
            move_count = len(game["moves"])
        print(
            "join code=%s game=%s moves=%d" % (code_out, game_id, move_count),
            flush=True,
        )
        self.send_json(
            200, {"game_id": game_id, "color": "black", "token": token}
        )

    def handle_move(self):
        data = self.read_json_body()
        if data is None:
            self.send_error_json(400, "invalid JSON body")
            return
        game_id = data.get("game")
        token = data.get("token")
        move = data.get("move")
        game = find_game_by_id(game_id) if game_id else None
        if game is None:
            self.send_error_json(404, "game not found")
            return
        with STORE_LOCK:
            # Whose seat is this token, if any?
            if token and token == game["white_token"]:
                seat = "white"
            elif token and game["black_token"] is not None and token == game["black_token"]:
                seat = "black"
            else:
                seat = None
            if seat is None:
                self.send_error_json(403, "not your turn")
                return
            turn = "white" if len(game["moves"]) % 2 == 0 else "black"
            if seat != turn:
                self.send_error_json(403, "not your turn")
                return
            if not isinstance(move, str) or not MOVE_RE.match(move):
                self.send_error_json(400, "invalid move")
                return
            if game["status"] == "finished":
                self.send_error_json(409, "game already finished")
                return
            game["moves"].append(move)
            if "result" in data and data["result"] is not None:
                game["result"] = data["result"]
                game["status"] = "finished"
            state = game_state(game)
            code_out = game["code"]
            move_count = len(game["moves"])
        print(
            "move code=%s move=%s moves=%d" % (code_out, move, move_count),
            flush=True,
        )
        self.send_json(200, state)


def make_server(port, host="0.0.0.0"):
    script_dir = os.path.dirname(os.path.abspath(__file__))
    handler = partial(RelayHandler, directory=script_dir)
    return ThreadingHTTPServer((host, port), handler)


def local_addresses():
    addresses = []
    try:
        hostname = socket.gethostname()
        for info in socket.getaddrinfo(hostname, None, socket.AF_INET):
            ip = info[4][0]
            if ip not in addresses and not ip.startswith("127."):
                addresses.append(ip)
    except Exception:
        pass
    if not addresses:
        try:
            sock = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
            try:
                sock.connect(("8.8.8.8", 80))
                addresses.append(sock.getsockname()[0])
            finally:
                sock.close()
        except Exception:
            pass
    return addresses


def print_banner(port):
    print("Games Relay on http://0.0.0.0:%d" % port, flush=True)
    for ip in local_addresses():
        print("  open http://%s:%d/" % (ip, port), flush=True)
    print("  open http://127.0.0.1:%d/ on this machine" % port, flush=True)
    print("Games are kept in memory only.", flush=True)


def parse_port(argv):
    port = None
    i = 0
    while i < len(argv):
        arg = argv[i]
        if arg == "--port" and i + 1 < len(argv):
            try:
                port = int(argv[i + 1])
            except ValueError:
                port = None
            i += 2
            continue
        if arg.startswith("--port="):
            try:
                port = int(arg.split("=", 1)[1])
            except ValueError:
                port = None
        i += 1
    if port is not None:
        return port
    env_port = os.environ.get("GAMES_RELAY_PORT")
    if env_port:
        try:
            return int(env_port)
        except ValueError:
            pass
    return DEFAULT_PORT


# --- selftest ---------------------------------------------------------


def selftest_request(base, method, path, body=None):
    url = base + path
    data = None
    headers = {}
    if body is not None:
        data = json.dumps(body).encode("utf-8")
        headers["Content-Type"] = "application/json"
    req = urllib.request.Request(url, data=data, headers=headers, method=method)
    try:
        with urllib.request.urlopen(req, timeout=5) as resp:
            text = resp.read().decode("utf-8")
            return resp.status, json.loads(text) if text else {}
    except urllib.error.HTTPError as exc:
        text = exc.read().decode("utf-8")
        try:
            payload = json.loads(text) if text else {}
        except ValueError:
            payload = {}
        return exc.code, payload


def run_selftest():
    server = make_server(0, host="127.0.0.1")
    port = server.server_address[1]
    base = "http://127.0.0.1:%d" % port
    thread = threading.Thread(target=server.serve_forever, daemon=True)
    thread.start()
    results = []

    def check(name, condition):
        results.append((name, bool(condition)))
        print("%s %s" % ("PASS" if condition else "FAIL", name), flush=True)

    try:
        # Create a game.
        status, created = selftest_request(
            base, "POST", "/api/create", {"game": "chess"}
        )
        check("create returns 200", status == 200)
        check(
            "create gives game_id, code, white token",
            bool(created.get("game_id"))
            and bool(created.get("code"))
            and created.get("color") == "white"
            and bool(created.get("token")),
        )
        game_id = created.get("game_id", "")
        code = created.get("code", "")
        white_token = created.get("token", "")

        # Join it.
        status, joined = selftest_request(
            base, "POST", "/api/join", {"code": code.lower()}
        )
        check("join returns 200", status == 200)
        check(
            "join gives black token for same game",
            joined.get("game_id") == game_id
            and joined.get("color") == "black"
            and bool(joined.get("token")),
        )
        black_token = joined.get("token", "")

        # Fetch state.
        status, state = selftest_request(
            base, "GET", "/api/state?game=" + game_id
        )
        check("state returns 200", status == 200)
        check(
            "state shows playing, both seats, turn white, 0 moves",
            state.get("status") == "playing"
            and state.get("seats", {}).get("white") is True
            and state.get("seats", {}).get("black") is True
            and state.get("turn") == "white"
            and state.get("moves") == [],
        )

        # White move e2e4.
        status, state = selftest_request(
            base,
            "POST",
            "/api/move",
            {"game": game_id, "token": white_token, "move": "e2e4"},
        )
        check("white move e2e4 returns 200", status == 200)
        check(
            "state after e2e4 shows 1 move and turn black",
            state.get("moves") == ["e2e4"] and state.get("turn") == "black",
        )

        # A second white move must be refused 403.
        status, err = selftest_request(
            base,
            "POST",
            "/api/move",
            {"game": game_id, "token": white_token, "move": "d2d4"},
        )
        check("second white move refused 403", status == 403)

        # Black move e7e5.
        status, state = selftest_request(
            base,
            "POST",
            "/api/move",
            {"game": game_id, "token": black_token, "move": "e7e5"},
        )
        check("black move e7e5 returns 200", status == 200)

        # State shows 2 moves and turn white.
        status, state = selftest_request(
            base, "GET", "/api/state?game=" + game_id
        )
        check(
            "state shows 2 moves and turn white",
            status == 200
            and state.get("moves") == ["e2e4", "e7e5"]
            and state.get("turn") == "white",
        )

        # A bad move string gets 400.
        status, err = selftest_request(
            base,
            "POST",
            "/api/move",
            {"game": game_id, "token": white_token, "move": "e9e4"},
        )
        check("bad move string gets 400", status == 400)

        # Joining a full game gets 409.
        status, err = selftest_request(
            base, "POST", "/api/join", {"code": code}
        )
        check("joining a full game gets 409", status == 409)

        # State by code works.
        status, state = selftest_request(
            base, "GET", "/api/state?code=" + code
        )
        check(
            "state by code works",
            status == 200
            and state.get("game_id") == game_id
            and state.get("code") == code
            and state.get("moves") == ["e2e4", "e7e5"],
        )
    finally:
        server.shutdown()
        server.server_close()

    failed = [name for name, ok in results if not ok]
    if failed:
        print("SELFTEST FAILED: %d of %d checks failed" % (len(failed), len(results)))
        return 1
    print("SELFTEST PASSED: all %d checks passed" % len(results))
    return 0


def main(argv):
    if "--selftest" in argv:
        return run_selftest()
    port = parse_port(argv)
    server = make_server(port, host="0.0.0.0")
    print_banner(port)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("Games Relay stopped.", flush=True)
    finally:
        server.server_close()
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
