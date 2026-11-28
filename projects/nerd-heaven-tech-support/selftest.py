#!/usr/bin/env python3
"""Self-test for the Save Agent: starts it against a throwaway home folder
and checks the whole protocol over real HTTP. Run: python selftest.py"""
import sys
try:
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    sys.stderr.reconfigure(encoding="utf-8", errors="replace")
except Exception:
    pass

import json, os, subprocess, tempfile, time, urllib.request, urllib.error
from pathlib import Path

HERE = Path(__file__).resolve().parent
PORT = 8931
BASE = f"http://127.0.0.1:{PORT}"
results = []

def check(label, cond):
    results.append((label, bool(cond)))
    print(("PASS " if cond else "FAIL ") + label)

def req(method, path, body=None, raw=False):
    data = json.dumps(body).encode() if body is not None else None
    r = urllib.request.Request(BASE + path, data=data, method=method,
                               headers={"Content-Type": "application/json"})
    try:
        with urllib.request.urlopen(r, timeout=5) as resp:
            b = resp.read()
            return resp.status, (b if raw else json.loads(b or b"{}"))
    except urllib.error.HTTPError as e:
        b = e.read()
        if raw:
            return e.code, b
        try:
            return e.code, json.loads(b or b"{}")
        except Exception:
            return e.code, {}

class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *a, **k):
        return None

def main():
    tmp = Path(tempfile.mkdtemp(prefix="save-agent-test-"))
    (tmp / "games").mkdir(parents=True)
    (tmp / "games" / "dash-builder.html").write_text("<html><body>dummy game</body></html>", encoding="utf-8")
    env = dict(os.environ, SAVE_AGENT_HOME=str(tmp))
    proc = subprocess.Popen([sys.executable, str(HERE / "save_agent.py"), "--port", str(PORT)],
                            env=env, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    try:
        up = False
        for _ in range(50):
            try:
                code, doc = req("GET", "/api/ping")
                up = (code == 200 and doc.get("agent") == "save-agent")
                if up: break
            except Exception:
                time.sleep(0.2)
        check("ping answers with the save-agent identity", up)

        code, doc = req("POST", "/api/save", {"game": "dash-builder", "name": "My Castle!", "data": "DB1|10|abc"})
        check("save accepts a friendly name and slugifies it", code == 200 and doc.get("name") == "my-castle")
        check("save answers with its play path", doc.get("play") == "/play/dash-builder/my-castle")
        saved_file = tmp / "saves" / "dash-builder" / "my-castle.json"
        check("the save is a plain readable file on disk", saved_file.is_file()
              and json.loads(saved_file.read_text(encoding="utf-8"))["data"] == "DB1|10|abc")

        code, doc = req("GET", "/api/list?game=dash-builder")
        check("list shows the save", code == 200 and [s["name"] for s in doc["saves"]] == ["my-castle"])
        code, doc = req("GET", "/api/save/dash-builder/my-castle")
        check("get hands the data back byte-for-byte", code == 200 and doc["data"] == "DB1|10|abc")

        code, doc = req("POST", "/api/save", {"game": "dash-builder", "name": "../../evil", "data": "x"})
        escaped = list((tmp / "saves").rglob("*.json"))
        outside = [p for p in tmp.rglob("evil*") if "saves" not in str(p)]
        check("a traversal name cannot escape the saves folder", not outside
              and all(str(p).startswith(str(tmp / "saves")) for p in escaped))

        code, doc = req("POST", "/api/save", {"game": "dash-builder", "name": "big", "data": "x" * 300000})
        check("an oversize save is refused", code == 413)
        code, doc = req("POST", "/api/save", {"game": "Bad Game!", "name": "x", "data": "y"})
        check("a bad game name is refused", code == 400)
        code, doc = req("GET", "/api/save/dash-builder/nope")
        check("a missing save is a clean 404", code == 404)

        opener = urllib.request.build_opener(NoRedirect)
        try:
            opener.open(BASE + "/play/dash-builder/my-castle", timeout=5)
            loc, pcode = "", 200
        except urllib.error.HTTPError as e:
            loc, pcode = e.headers.get("Location", ""), e.code
        check("the play link redirects into the game with the save named",
              pcode == 302 and loc == "/games/dash-builder.html?save=my-castle")
        code, body = req("GET", "/games/dash-builder.html", raw=True)
        check("the agent serves the game file", code == 200 and b"dummy game" in body)
        code, body = req("GET", "/", raw=True)
        check("the home shelf lists the save with a play link",
              code == 200 and b"my-castle" in body and b"/play/dash-builder/my-castle" in body)

        code, doc = req("DELETE", "/api/save/dash-builder/my-castle")
        check("delete removes the save", code == 200 and not saved_file.exists())
        code, doc = req("GET", "/api/save/dash-builder/my-castle")
        check("a deleted save stays gone", code == 404)
    finally:
        proc.terminate()
    failed = [label for label, ok in results if not ok]
    print(f"\n{len(results) - len(failed)}/{len(results)} checks passed")
    if failed:
        print("FAILED:", "; ".join(failed))
        return 1
    return 0

if __name__ == "__main__":
    sys.exit(main())
