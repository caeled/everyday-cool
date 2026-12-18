"""
Games Relay -- two-player turn-based games over a home LAN.

Part of Everyday Cool (project #50, "games-relay"). Chess is the first
game, backgammon the second; the API is game-agnostic so checkers and
other turn-based games can use the same relay later. Backgammon is
the one game where the relay does more than hold the moves: it owns
the dice. A roll is a server action (see /api/roll below), made with
the `secrets` module, so neither seat's page can be the source of the
numbers both players have to trust.

How to run:
    py -3.12 games_relay.py
    python3 games_relay.py
    python3 games_relay.py --port 8947
    python3 games_relay.py --http      (plain HTTP, debugging only)
    python3 games_relay.py --selftest

Port: 8947 by default. Override with the GAMES_RELAY_PORT environment
variable or the --port N argument.

The relay serves HTTPS. The Quest browser only allows Enter VR on a
secure context, and plain HTTP is not one, so on first run the relay
makes itself a self-signed certificate (relay-cert.pem / relay-key.pem
beside this script; if the pair already exists it is reused). No
third-party packages are needed: generation tries the `cryptography`
package, then the `openssl` command, then a built-in pure-Python
generator. The certificate is generated on your machine at runtime --
it is never shipped. Because it is self-signed, the first visit from
each device shows a certificate warning: accept it once, then Enter
VR works. If certificate setup fails, the relay falls back to plain
HTTP with a loud warning (VR mode will refuse there). --http forces
plain HTTP for debugging.

The relay serves this project's pages from its own folder (the folder
containing this script), so a headset browser and a desktop browser on
the LAN both reach the pages and the API from the same origin:
    https://<this-machine-ip>:8947/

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

Backgammon only (a backgammon turn is a roll, several checker moves,
then an explicit end of turn):
    POST /api/roll    {"game": <game_id>, "token": ...}
        -> the full state object; the server rolls two dice for the
           seat whose turn it is, once per turn, and stores them.
    POST /api/done    {"game": <game_id>, "token": ...}
        -> the full state object; ends the turn, clears the dice.
    A backgammon state adds "dice" (null, or [d1, d2] for the current
    turn) and "dice_base" (how many of "moves" predate this turn, so
    any client can tell which checker moves belong to the live roll).
    Backgammon moves are strings like "13-10", "bar-22", "6-off": one
    checker move each, appended by /api/move as in chess.

The relay enforces turns only (and, for backgammon, the roll-once
rule and a four-moves-per-turn cap). It does not validate legality;
the clients share one engine per game for that.

Note: games are kept in memory only. Restarting the relay clears
every game in progress.
"""

import json
import os
import re
import secrets
import shutil
import socket
import ssl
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
BG_MOVE_RE = re.compile(
    r"^(bar|([1-9]|1[0-9]|2[0-4]))-(off|([1-9]|1[0-9]|2[0-4]))$"
)

# In-memory game store, guarded by a lock.
# A game is a dict:
#   {id, code, game, white_token, black_token (or None), moves: [],
#    status: "waiting" | "playing" | "finished",
#    result: None | {score, reason}, created: epoch seconds,
#    dice: None | [d1, d2], dice_base: int, bg_turn: "white" | "black"}
# (dice, dice_base and bg_turn are used by backgammon only.)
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
    state = {
        "game_id": game["id"],
        "code": game["code"],
        "game": game["game"],
        "moves": moves,
        "status": game["status"],
        "result": game["result"],
        "seats": {
            "white": game["white_token"] is not None,
            "black": game["black_token"] is not None,
        },
    }
    if game["game"] == "backgammon":
        # A backgammon turn spans several moves, so the turn is a
        # stored seat, not a move-count parity.
        state["turn"] = game["bg_turn"]
        state["dice"] = list(game["dice"]) if game["dice"] else None
        state["dice_base"] = game["dice_base"]
    else:
        state["turn"] = "white" if len(moves) % 2 == 0 else "black"
    return state


def seat_of(game, token):
    """Which seat a token owns in this game: "white", "black", or None."""
    if token and token == game["white_token"]:
        return "white"
    if token and game["black_token"] is not None and token == game["black_token"]:
        return "black"
    return None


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
        elif parsed.path == "/api/roll":
            self.handle_roll()
        elif parsed.path == "/api/done":
            self.handle_done()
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
                "dice": None,
                "dice_base": 0,
                "bg_turn": "white",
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
            seat = seat_of(game, token)
            if seat is None:
                self.send_error_json(403, "not your turn")
                return
            if game["game"] == "backgammon":
                if seat != game["bg_turn"]:
                    self.send_error_json(403, "not your turn")
                    return
                if game["dice"] is None:
                    self.send_error_json(409, "roll the dice first")
                    return
                if len(game["moves"]) - game["dice_base"] >= 4:
                    self.send_error_json(409, "no dice left this turn")
                    return
                if not isinstance(move, str) or not BG_MOVE_RE.match(move):
                    self.send_error_json(400, "invalid move")
                    return
            else:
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

    def handle_roll(self):
        data = self.read_json_body()
        if data is None:
            self.send_error_json(400, "invalid JSON body")
            return
        game = find_game_by_id(data.get("game")) if data.get("game") else None
        if game is None:
            self.send_error_json(404, "game not found")
            return
        with STORE_LOCK:
            if game["game"] != "backgammon":
                self.send_error_json(400, "this game has no dice")
                return
            seat = seat_of(game, data.get("token"))
            if seat is None or seat != game["bg_turn"]:
                self.send_error_json(403, "not your turn")
                return
            if game["status"] != "playing":
                self.send_error_json(409, "game is not in play")
                return
            if game["dice"] is not None:
                self.send_error_json(409, "already rolled this turn")
                return
            # The relay owns the dice: rolled here, with `secrets`,
            # so the numbers are neither seat's to choose.
            game["dice"] = [secrets.randbelow(6) + 1, secrets.randbelow(6) + 1]
            game["dice_base"] = len(game["moves"])
            state = game_state(game)
            code_out = game["code"]
            dice_out = list(game["dice"])
        print("roll code=%s dice=%s" % (code_out, dice_out), flush=True)
        self.send_json(200, state)

    def handle_done(self):
        data = self.read_json_body()
        if data is None:
            self.send_error_json(400, "invalid JSON body")
            return
        game = find_game_by_id(data.get("game")) if data.get("game") else None
        if game is None:
            self.send_error_json(404, "game not found")
            return
        with STORE_LOCK:
            if game["game"] != "backgammon":
                self.send_error_json(400, "this game has no turns to end")
                return
            seat = seat_of(game, data.get("token"))
            if seat is None or seat != game["bg_turn"]:
                self.send_error_json(403, "not your turn")
                return
            if game["status"] != "playing":
                self.send_error_json(409, "game is not in play")
                return
            if game["dice"] is None:
                self.send_error_json(409, "roll the dice first")
                return
            game["bg_turn"] = "black" if game["bg_turn"] == "white" else "white"
            game["dice"] = None
            game["dice_base"] = len(game["moves"])
            state = game_state(game)
            code_out = game["code"]
        print("done code=%s turn=%s" % (code_out, state["turn"]), flush=True)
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


def lan_ipv4_addresses():
    """Every IPv4 address this machine answers on: getaddrinfo on the
    hostname, plus the UDP-connect trick for the primary route address."""
    addresses = []

    def add(ip):
        if ip and ip not in addresses:
            addresses.append(ip)

    try:
        for info in socket.getaddrinfo(socket.gethostname(), None, socket.AF_INET):
            add(info[4][0])
    except Exception:
        pass
    try:
        sock = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        try:
            sock.connect(("8.8.8.8", 80))
            add(sock.getsockname()[0])
        finally:
            sock.close()
    except Exception:
        pass
    return addresses


# --- TLS -----------------------------------------------------------------
#
# The Quest browser requires a secure context for WebXR, so the relay
# serves HTTPS with a self-signed certificate generated locally on
# first run. Three generators, tried in order: the `cryptography`
# package, the `openssl` command, and a pure-Python fallback (RSA
# keygen + DER-encoded X.509) so a stock Python is enough. Set the
# GAMES_RELAY_CERT_METHOD environment variable to "cryptography",
# "openssl", or "python" to force one path (used by the audits).

CERT_FILENAME = "relay-cert.pem"
KEY_FILENAME = "relay-key.pem"
CERT_DAYS = 825
CERT_CN = "Games Relay (self-signed)"


def cert_paths():
    script_dir = os.path.dirname(os.path.abspath(__file__))
    return (
        os.path.join(script_dir, CERT_FILENAME),
        os.path.join(script_dir, KEY_FILENAME),
    )


def cert_san_names():
    """(dns_names, ip_addresses) the certificate must cover."""
    dns_names = ["localhost"]
    try:
        for name in (socket.gethostname(), socket.getfqdn()):
            if name and name not in dns_names:
                dns_names.append(name)
    except Exception:
        pass
    ip_addresses = ["127.0.0.1"]
    for ip in lan_ipv4_addresses():
        if ip not in ip_addresses:
            ip_addresses.append(ip)
    return dns_names, ip_addresses


def _cert_via_cryptography(cert_path, key_path, dns_names, ip_addresses):
    import datetime
    import ipaddress

    from cryptography import x509
    from cryptography.hazmat.primitives import hashes, serialization
    from cryptography.hazmat.primitives.asymmetric import rsa
    from cryptography.x509.oid import ExtendedKeyUsageOID, NameOID

    key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    name = x509.Name([x509.NameAttribute(NameOID.COMMON_NAME, CERT_CN)])
    san = [x509.DNSName(d) for d in dns_names] + [
        x509.IPAddress(ipaddress.ip_address(ip)) for ip in ip_addresses
    ]
    now = datetime.datetime.now(datetime.timezone.utc)
    cert = (
        x509.CertificateBuilder()
        .subject_name(name)
        .issuer_name(name)
        .public_key(key.public_key())
        .serial_number(x509.random_serial_number())
        .not_valid_before(now - datetime.timedelta(days=1))
        .not_valid_after(now + datetime.timedelta(days=CERT_DAYS))
        .add_extension(x509.SubjectAlternativeName(san), critical=False)
        .add_extension(
            x509.BasicConstraints(ca=False, path_length=None), critical=True
        )
        .add_extension(
            x509.KeyUsage(
                digital_signature=True,
                content_commitment=False,
                key_encipherment=True,
                data_encipherment=False,
                key_agreement=False,
                key_cert_sign=False,
                crl_sign=False,
                encipher_only=False,
                decipher_only=False,
            ),
            critical=True,
        )
        .add_extension(
            x509.ExtendedKeyUsage([ExtendedKeyUsageOID.SERVER_AUTH]),
            critical=False,
        )
        .sign(key, hashes.SHA256())
    )
    with open(key_path, "wb") as fh:
        fh.write(
            key.private_bytes(
                serialization.Encoding.PEM,
                serialization.PrivateFormat.TraditionalOpenSSL,
                serialization.NoEncryption(),
            )
        )
    with open(cert_path, "wb") as fh:
        fh.write(cert.public_bytes(serialization.Encoding.PEM))


def _cert_via_openssl(cert_path, key_path, dns_names, ip_addresses):
    import subprocess
    import tempfile

    openssl = shutil.which("openssl")
    if not openssl:
        raise RuntimeError("openssl executable not found")
    san = ",".join(
        ["DNS:" + d for d in dns_names] + ["IP:" + ip for ip in ip_addresses]
    )
    config = (
        "[req]\n"
        "distinguished_name = dn\n"
        "x509_extensions = ext\n"
        "prompt = no\n"
        "[dn]\n"
        "CN = " + CERT_CN + "\n"
        "[ext]\n"
        "subjectAltName = " + san + "\n"
        "basicConstraints = critical,CA:FALSE\n"
        "keyUsage = critical,digitalSignature,keyEncipherment\n"
        "extendedKeyUsage = serverAuth\n"
    )
    with tempfile.TemporaryDirectory() as tmp:
        cfg_path = os.path.join(tmp, "relay-cert.cnf")
        with open(cfg_path, "w", encoding="ascii") as fh:
            fh.write(config)
        subprocess.run(
            [
                openssl, "req", "-x509", "-newkey", "rsa:2048", "-sha256",
                "-days", str(CERT_DAYS), "-nodes",
                "-keyout", key_path, "-out", cert_path, "-config", cfg_path,
            ],
            check=True, capture_output=True, text=True, timeout=180,
        )


# -- pure-Python X.509 generation (last resort; stock Python only) --------

_SMALL_PRIMES = None


def _small_primes():
    global _SMALL_PRIMES
    if _SMALL_PRIMES is None:
        limit = 1000
        sieve = bytearray(b"\x01") * (limit + 1)
        sieve[0:2] = b"\x00\x00"
        for i in range(2, int(limit ** 0.5) + 1):
            if sieve[i]:
                sieve[i * i::i] = b"\x00" * len(sieve[i * i::i])
        _SMALL_PRIMES = [i for i, flag in enumerate(sieve) if flag]
    return _SMALL_PRIMES


def _is_probable_prime(n, rounds=24):
    if n < 2:
        return False
    for p in _small_primes():
        if n % p == 0:
            return n == p
    d = n - 1
    r = 0
    while d % 2 == 0:
        d //= 2
        r += 1
    for _ in range(rounds):
        a = 2 + secrets.randbelow(n - 3)
        x = pow(a, d, n)
        if x == 1 or x == n - 1:
            continue
        for _ in range(r - 1):
            x = pow(x, 2, n)
            if x == n - 1:
                break
        else:
            return False
    return True


def _generate_prime(bits):
    while True:
        # Top two bits set: the product of two such primes is exactly
        # 2*bits bits long. Low bit set: odd.
        cand = (
            secrets.randbits(bits)
            | (1 << (bits - 1))
            | (1 << (bits - 2))
            | 1
        )
        if cand % 65537 == 1:
            continue  # keep gcd(65537, p-1) == 1
        if _is_probable_prime(cand):
            return cand


def _generate_rsa_key(bits=2048):
    import math

    e = 65537
    while True:
        p = _generate_prime(bits // 2)
        q = _generate_prime(bits // 2)
        if p == q:
            continue
        phi = (p - 1) * (q - 1)
        if math.gcd(e, phi) != 1:
            continue
        d = pow(e, -1, phi)
        return {
            "n": p * q,
            "e": e,
            "d": d,
            "p": p,
            "q": q,
            "dp": d % (p - 1),
            "dq": d % (q - 1),
            "qinv": pow(q, -1, p),
        }


def _der_length(n):
    if n < 0x80:
        return bytes([n])
    raw = n.to_bytes((n.bit_length() + 7) // 8, "big")
    return bytes([0x80 | len(raw)]) + raw


def _der(tag, content):
    return bytes([tag]) + _der_length(len(content)) + content


def _der_seq(*parts):
    return _der(0x30, b"".join(parts))


def _der_set(*parts):
    return _der(0x31, b"".join(parts))


def _der_int(value):
    raw = value.to_bytes(max(1, (value.bit_length() + 7) // 8), "big")
    if raw[0] & 0x80:
        raw = b"\x00" + raw
    return _der(0x02, raw)


def _der_oid(arcs):
    out = bytearray([40 * arcs[0] + arcs[1]])
    for arc in arcs[2:]:
        chunk = [arc & 0x7F]
        arc >>= 7
        while arc:
            chunk.append(0x80 | (arc & 0x7F))
            arc >>= 7
        out.extend(reversed(chunk))
    return _der(0x06, bytes(out))


def _der_utf8(text):
    return _der(0x0C, text.encode("utf-8"))


def _der_octet(data):
    return _der(0x04, data)


def _der_bitstring(data, unused_bits=0):
    return _der(0x03, bytes([unused_bits]) + data)


def _der_bool(value):
    return _der(0x01, b"\xff" if value else b"\x00")


def _der_null():
    return _der(0x05, b"")


def _der_explicit(number, content):
    return _der(0xA0 + number, content)


def _der_time(moment):
    if moment.year < 2050:
        text = moment.strftime("%y%m%d%H%M%SZ")
        return _der(0x17, text.encode("ascii"))  # UTCTime
    text = moment.strftime("%Y%m%d%H%M%SZ")
    return _der(0x18, text.encode("ascii"))  # GeneralizedTime


def _write_pem(path, label, der_bytes):
    import base64

    encoded = base64.b64encode(der_bytes).decode("ascii")
    lines = "\n".join(
        encoded[i:i + 64] for i in range(0, len(encoded), 64)
    )
    with open(path, "w", encoding="ascii", newline="\n") as fh:
        fh.write(
            "-----BEGIN %s-----\n%s\n-----END %s-----\n"
            % (label, lines, label)
        )


def _cert_via_python(cert_path, key_path, dns_names, ip_addresses):
    import datetime
    import hashlib

    key = _generate_rsa_key(2048)
    n, e, d = key["n"], key["e"], key["d"]

    alg_id = _der_seq(_der_oid((1, 2, 840, 113549, 1, 1, 11)), _der_null())
    name = _der_seq(
        _der_set(_der_seq(_der_oid((2, 5, 4, 3)), _der_utf8(CERT_CN)))
    )
    now = datetime.datetime.now(datetime.timezone.utc).replace(tzinfo=None)
    validity = _der_seq(
        _der_time(now - datetime.timedelta(days=1)),
        _der_time(now + datetime.timedelta(days=CERT_DAYS)),
    )
    rsa_public = _der_seq(_der_int(n), _der_int(e))
    spki = _der_seq(
        _der_seq(_der_oid((1, 2, 840, 113549, 1, 1, 1)), _der_null()),
        _der_bitstring(rsa_public),
    )
    serial = int.from_bytes(secrets.token_bytes(8), "big") | 1

    def extension(arcs, critical, value_der):
        parts = [_der_oid(arcs)]
        if critical:
            parts.append(_der_bool(True))
        parts.append(_der_octet(value_der))
        return _der_seq(*parts)

    san_parts = [_der(0x82, dns.encode("ascii")) for dns in dns_names]
    san_parts += [_der(0x87, socket.inet_aton(ip)) for ip in ip_addresses]
    extensions = _der_seq(
        # BasicConstraints CA:FALSE
        extension((2, 5, 29, 19), True, _der_seq()),
        # KeyUsage digitalSignature + keyEncipherment
        extension((2, 5, 29, 15), True, _der_bitstring(b"\xa0", 5)),
        # ExtendedKeyUsage serverAuth
        extension(
            (2, 5, 29, 37), False,
            _der_seq(_der_oid((1, 3, 6, 1, 5, 5, 7, 3, 1))),
        ),
        # SubjectAlternativeName
        extension((2, 5, 29, 17), False, _der_seq(*san_parts)),
        # SubjectKeyIdentifier = SHA-1 of the public key
        extension(
            (2, 5, 29, 14), False,
            _der_octet(hashlib.sha1(rsa_public).digest()),
        ),
    )
    tbs = _der_seq(
        _der_explicit(0, _der_int(2)),  # version 3
        _der_int(serial),
        alg_id,
        name,       # issuer
        validity,
        name,       # subject
        spki,
        _der_explicit(3, extensions),
    )
    digest_info = bytes.fromhex(
        "3031300d060960864801650304020105000420"
    ) + hashlib.sha256(tbs).digest()
    size = (n.bit_length() + 7) // 8
    encoded = (
        b"\x00\x01"
        + b"\xff" * (size - len(digest_info) - 3)
        + b"\x00"
        + digest_info
    )
    signature = pow(int.from_bytes(encoded, "big"), d, n).to_bytes(size, "big")
    cert_der = _der_seq(tbs, alg_id, _der_bitstring(signature))
    private_der = _der_seq(
        _der_int(0),
        _der_int(n), _der_int(e), _der_int(d),
        _der_int(key["p"]), _der_int(key["q"]),
        _der_int(key["dp"]), _der_int(key["dq"]), _der_int(key["qinv"]),
    )
    _write_pem(key_path, "RSA PRIVATE KEY", private_der)
    _write_pem(cert_path, "CERTIFICATE", cert_der)


_CERT_GENERATORS = (
    ("cryptography", _cert_via_cryptography),
    ("openssl", _cert_via_openssl),
    ("python", _cert_via_python),
)


def ensure_certificate():
    """Return (cert_path, key_path), or None if no certificate is
    available. Reuses an existing pair beside the script; otherwise
    generates a fresh self-signed pair at runtime."""
    cert_path, key_path = cert_paths()
    if os.path.isfile(cert_path) and os.path.isfile(key_path):
        print(
            "Games Relay: using the existing certificate %s" % CERT_FILENAME,
            flush=True,
        )
        return cert_path, key_path
    dns_names, ip_addresses = cert_san_names()
    forced = os.environ.get("GAMES_RELAY_CERT_METHOD", "auto").strip().lower()
    attempts = [
        (name, fn)
        for name, fn in _CERT_GENERATORS
        if forced == "auto" or forced == name
    ]
    if not attempts:
        attempts = list(_CERT_GENERATORS)
    errors = []
    for name, generate in attempts:
        try:
            generate(cert_path, key_path, dns_names, ip_addresses)
            if os.path.isfile(cert_path) and os.path.isfile(key_path):
                try:
                    os.chmod(key_path, 0o600)
                except Exception:
                    pass
                print(
                    "Games Relay: made a self-signed certificate (%s) -> %s"
                    % (name, CERT_FILENAME),
                    flush=True,
                )
                return cert_path, key_path
            errors.append("%s: files not written" % name)
        except Exception as exc:
            errors.append("%s: %s" % (name, exc))
    for err in errors:
        print("Games Relay: certificate via %s" % err, flush=True)
    return None


def print_http_warning():
    print("", flush=True)
    print("!" * 64, flush=True)
    print("WARNING: HTTPS is NOT running -- this is plain HTTP.", flush=True)
    print("The pages will load, but the Quest browser refuses Enter VR", flush=True)
    print("on plain HTTP (WebXR needs a secure context).", flush=True)
    print("Fix the certificate problem above and restart, or use the", flush=True)
    print("browser seat only.", flush=True)
    print("!" * 64, flush=True)
    print("", flush=True)


def print_banner(port, scheme="https"):
    print("Games Relay on %s://0.0.0.0:%d" % (scheme, port), flush=True)
    for ip in local_addresses():
        print("  open %s://%s:%d/" % (scheme, ip, port), flush=True)
    print("  open %s://127.0.0.1:%d/ on this machine" % (scheme, port), flush=True)
    if scheme == "https":
        print(
            "First visit on each device shows a certificate warning"
            " -- accept it once, then Enter VR works.",
            flush=True,
        )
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

        # --- Backgammon: the relay owns the dice --------------------
        status, bg = selftest_request(
            base, "POST", "/api/create", {"game": "backgammon"}
        )
        check("bg create returns 200", status == 200)
        bg_id = bg.get("game_id", "")
        bg_code = bg.get("code", "")
        bg_white = bg.get("token", "")
        status, bgj = selftest_request(
            base, "POST", "/api/join", {"code": bg_code}
        )
        bg_black = bgj.get("token", "")
        check("bg join returns 200", status == 200)

        # Black cannot roll on White's turn.
        status, err = selftest_request(
            base, "POST", "/api/roll", {"game": bg_id, "token": bg_black}
        )
        check("bg out-of-turn roll refused 403", status == 403)

        # A checker move before the roll gets 409.
        status, err = selftest_request(
            base,
            "POST",
            "/api/move",
            {"game": bg_id, "token": bg_white, "move": "13-10"},
        )
        check("bg move before rolling gets 409", status == 409)

        # White rolls: two dice, 1..6, stored in state, turn still white.
        status, state = selftest_request(
            base, "POST", "/api/roll", {"game": bg_id, "token": bg_white}
        )
        dice = state.get("dice") or []
        check(
            "bg roll gives two dice in range, turn white, dice_base 0",
            status == 200
            and len(dice) == 2
            and all(isinstance(d, int) and 1 <= d <= 6 for d in dice)
            and state.get("turn") == "white"
            and state.get("dice_base") == 0,
        )

        # A second roll in the same turn gets 409.
        status, err = selftest_request(
            base, "POST", "/api/roll", {"game": bg_id, "token": bg_white}
        )
        check("bg second roll in a turn gets 409", status == 409)

        # A chess-shaped move string gets 400 in a backgammon game.
        status, err = selftest_request(
            base,
            "POST",
            "/api/move",
            {"game": bg_id, "token": bg_white, "move": "e2e4"},
        )
        check("bg chess-shaped move gets 400", status == 400)

        # A well-formed checker move is accepted (legality is the
        # clients' engine's business, as with chess).
        status, state = selftest_request(
            base,
            "POST",
            "/api/move",
            {"game": bg_id, "token": bg_white, "move": "13-10"},
        )
        check(
            "bg checker move accepted, dice still live",
            status == 200
            and state.get("moves") == ["13-10"]
            and state.get("dice") == dice,
        )

        # Black cannot move or end the turn during White's turn.
        status, err = selftest_request(
            base,
            "POST",
            "/api/move",
            {"game": bg_id, "token": bg_black, "move": "1-4"},
        )
        check("bg out-of-turn move refused 403", status == 403)
        status, err = selftest_request(
            base, "POST", "/api/done", {"game": bg_id, "token": bg_black}
        )
        check("bg out-of-turn done refused 403", status == 403)

        # White ends the turn: turn flips, dice clear, base advances.
        status, state = selftest_request(
            base, "POST", "/api/done", {"game": bg_id, "token": bg_white}
        )
        check(
            "bg done flips the turn and clears the dice",
            status == 200
            and state.get("turn") == "black"
            and state.get("dice") is None
            and state.get("dice_base") == 1,
        )

        # Black must roll before Done; then rolling works.
        status, err = selftest_request(
            base, "POST", "/api/done", {"game": bg_id, "token": bg_black}
        )
        check("bg done before rolling gets 409", status == 409)
        status, state = selftest_request(
            base, "POST", "/api/roll", {"game": bg_id, "token": bg_black}
        )
        check(
            "bg black roll works on black's turn",
            status == 200
            and len(state.get("dice") or []) == 2
            and state.get("turn") == "black",
        )

        # Rolling in a chess game gets 400.
        status, err = selftest_request(
            base, "POST", "/api/roll", {"game": game_id, "token": white_token}
        )
        check("roll in a chess game gets 400", status == 400)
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
    force_http = "--http" in argv
    server = make_server(port, host="0.0.0.0")
    scheme = "http"
    if force_http:
        print(
            "Games Relay: plain HTTP forced with --http (debugging only;"
            " Enter VR will not work).",
            flush=True,
        )
    else:
        pair = ensure_certificate()
        if pair is not None:
            try:
                context = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
                context.load_cert_chain(pair[0], pair[1])
                server.socket = context.wrap_socket(
                    server.socket, server_side=True
                )
                scheme = "https"
            except Exception as exc:
                print(
                    "Games Relay: could not load the certificate (%s)." % exc,
                    flush=True,
                )
        if scheme != "https":
            print_http_warning()
    print_banner(port, scheme)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("Games Relay stopped.", flush=True)
    finally:
        server.server_close()
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
