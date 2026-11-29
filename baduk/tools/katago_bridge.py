"""KataGo 다리 — 대국실(docs/hall/play.html)과 KataGo 를 잇는 작은 http 서버. 표준 라이브러리만 쓴다.

    python docs/baduk/tools/katago_bridge.py            (127.0.0.1:8766)
    KATAGO_DIR=엔진폴더 python ... --port 8766

엔진 폴더(기본: 저장소 맨 위 engine/katago)에는
    bin/katago.exe(또는 katago.exe) · kata1-*.bin.gz(보통 모델) · *human*.bin.gz(사람 흉내 모델)
이 있어야 한다. 대국은 GTP(사람 흉내 1단 · 2단), 복기는 분석 엔진(보통 모델, 최강 설정).

요청마다 판 전체(크기 · 덤 · 깔린 돌 · 수순)를 받아 새로 맞추므로, 화면을 새로 고쳐도 어긋나지 않는다.
  GET  /status                         → { state: off|starting|ready|error, message, ranks }
  POST /genmove {size,komi,setupB,setupW,moves:[["B","D4"],..],color,rank:"5k"…"1k"|"1d"|"2d"} → { move }
  POST /dead    {size,komi,setupB,setupW,moves}                 → { dead: ["D4",..] }
  POST /review  {size,komi,setupB,setupW,moves,visits}          → { id }
  GET  /review?id=..                   → { done, total, turns: { n: { winrate, scoreLead, best } } }
  POST /analyze {size,komi,setupB,setupW,moves,visits}          → { winrate, scoreLead, moves: [{move, winrate, scoreLead, visits, pv}], ownership: [N*N] }
                                         (지금 판 한 국면 — 형세판단 · AI 조언. 값은 모두 흑 쪽에서 본 것)
"""
import json
import os
import subprocess
import sys
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import parse_qs, urlparse

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, "..", "..", ".."))
ENGINE = os.environ.get("KATAGO_DIR") or os.path.join(ROOT, "engine", "katago")
PLAY_CFG = os.path.join(HERE, "katago_play.cfg")
REVIEW_CFG = os.path.join(HERE, "katago_review.cfg")
RANKS = {r: "rank_" + r for r in ("5k", "4k", "3k", "2k", "1k", "1d", "2d")}
NOWIN = subprocess.CREATE_NO_WINDOW if os.name == "nt" else 0


def find_files():
    exe = None
    for p in (os.path.join(ENGINE, "bin", "katago.exe"), os.path.join(ENGINE, "katago.exe"),
              os.path.join(ENGINE, "bin", "katago"), os.path.join(ENGINE, "katago")):
        if os.path.isfile(p):
            exe = p
            break
    names = os.listdir(ENGINE) if os.path.isdir(ENGINE) else []
    human = next((os.path.join(ENGINE, n) for n in sorted(names) if "human" in n and n.endswith(".bin.gz")), None)
    normal = next((os.path.join(ENGINE, n) for n in sorted(names) if n.startswith("kata1-") and n.endswith(".bin.gz")), None)
    return exe, normal, human


class Gtp:
    """GTP 엔진 하나. 명령은 한 번에 하나씩(잠금)."""

    def __init__(self):
        self.lock = threading.Lock()
        self.proc = None
        self.state = "off"
        self.message = "엔진을 아직 켜지 않았어요."
        self.version = ""

    def start(self):
        exe, normal, human = find_files()
        if not (exe and normal and human):
            miss = [n for n, v in (("katago 실행 파일", exe), ("보통 모델 kata1-*.bin.gz", normal), ("사람 흉내 모델 *human*.bin.gz", human)) if not v]
            self.state, self.message = "error", "엔진 폴더(" + ENGINE + ")에 없는 것: " + ", ".join(miss)
            return
        self.state, self.message = "starting", "KataGo 를 켜는 중(처음에는 그래픽 조율로 몇 분 걸릴 수 있어요)…"
        cmd = [exe, "gtp", "-model", normal, "-human-model", human, "-config", PLAY_CFG]
        self.proc = subprocess.Popen(cmd, cwd=ENGINE, stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.PIPE,
                                     text=True, encoding="utf-8", errors="replace", bufsize=1, creationflags=NOWIN)
        threading.Thread(target=self._watch_err, daemon=True).start()

    def _watch_err(self):
        for line in self.proc.stderr:
            line = line.rstrip()
            if not line:
                continue
            sys.stderr.write("[katago] " + line + "\n")
            if "GTP ready" in line:
                self.state, self.message = "ready", "KataGo 준비됨"
                try:
                    self.version = self.cmd("version")
                except Exception:
                    pass
            elif self.state == "starting" and ("tun" in line.lower() or "Tuning" in line):
                self.message = "그래픽 조율 중(처음 한 번만): " + line[-80:]
        if self.state != "error":
            self.state, self.message = "error", "KataGo 가 꺼졌습니다. 다리 창의 [katago] 줄을 보세요."

    def cmd(self, c):
        with self.lock:
            return self._cmd(c)

    def _cmd(self, c):
        if not self.proc or self.proc.poll() is not None:
            raise RuntimeError("엔진이 켜져 있지 않아요")
        self.proc.stdin.write(c + "\n")
        self.proc.stdin.flush()
        out = []
        while True:
            line = self.proc.stdout.readline()
            if line == "":
                raise RuntimeError("엔진 응답이 끊겼어요")
            line = line.rstrip("\r\n")
            if line == "" and out:
                break
            if line == "" and not out:
                continue
            out.append(line)
        text = "\n".join(out)
        if text.startswith("?"):
            raise RuntimeError("GTP 오류: " + c + " → " + text[1:].strip())
        return text[1:].strip()

    def sync(self, q):
        """판을 처음부터 다시 맞춘다(잠금 안에서 부를 것)."""
        n = int(q.get("size", 19))
        self._cmd("boardsize %d" % n)
        self._cmd("clear_board")
        self._cmd("komi %s" % float(q.get("komi", 6.5)))
        try:
            self._cmd("kata-set-rules korean")
        except RuntimeError:
            pass
        sb, sw = q.get("setupB") or [], q.get("setupW") or []
        if sb and not sw and len(sb) >= 2:
            self._cmd("set_free_handicap " + " ".join(sb))
        else:
            for v in sb:
                self._cmd("play B " + v)
            for v in sw:
                self._cmd("play W " + v)
        for c, v in q.get("moves") or []:
            self._cmd("play %s %s" % (c, v))

    def genmove(self, q):
        rank = RANKS.get(q.get("rank", "1d"), "rank_1d")
        color = "B" if str(q.get("color", "W")).upper().startswith("B") else "W"
        with self.lock:
            self.sync(q)
            self._cmd("kata-set-param humanSLProfile " + rank)
            return self._cmd("genmove " + color)

    def dead(self, q):
        with self.lock:
            self.sync(q)
            out = self._cmd("final_status_list dead")
        return [v for v in out.split() if v]


class Reviewer:
    """분석 엔진(보통 모델). 처음 복기할 때 켠다."""

    def __init__(self):
        self.proc = None
        self.lock = threading.Lock()
        self.jobs = {}
        self.n = 0

    def ensure(self):
        if self.proc and self.proc.poll() is None:
            return
        exe, normal, _ = find_files()
        if not (exe and normal):
            raise RuntimeError("복기용 엔진 · 보통 모델이 없어요")
        self.proc = subprocess.Popen([exe, "analysis", "-model", normal, "-config", REVIEW_CFG], cwd=ENGINE,
                                     stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.PIPE,
                                     text=True, encoding="utf-8", errors="replace", bufsize=1, creationflags=NOWIN)
        threading.Thread(target=self._read, daemon=True).start()
        threading.Thread(target=lambda: [sys.stderr.write("[review] " + l) for l in self.proc.stderr], daemon=True).start()

    def _read(self):
        for line in self.proc.stdout:
            try:
                r = json.loads(line)
            except ValueError:
                continue
            job = self.jobs.get(r.get("id"))
            if not job:
                continue
            if job.get("one"):  # /analyze: 한 국면 전체를 그대로
                job["raw"] = r
                job["ev"].set()
                continue
            if "error" in r:
                job["error"] = r["error"]
                job["done"] = True
                continue
            ri = r.get("rootInfo") or {}
            mi = r.get("moveInfos") or []
            job["turns"][r.get("turnNumber")] = {
                "winrate": ri.get("winrate"), "scoreLead": ri.get("scoreLead"),
                "best": mi[0]["move"] if mi else None,
                "pv": (mi[0].get("pv") or [])[:6] if mi else [],
            }
            if len(job["turns"]) >= job["total"]:
                job["done"] = True

    def start(self, q):
        with self.lock:
            self.ensure()
            self.n += 1
            jid = "r%d" % self.n
            moves = [[c, v] for c, v in q.get("moves") or []]
            init = [["B", v] for v in q.get("setupB") or []] + [["W", v] for v in q.get("setupW") or []]
            n = int(q.get("size", 19))
            first = moves[0][0] if moves else ("W" if init and not q.get("setupW") else "B")
            body = {"id": jid, "moves": moves, "initialStones": init, "initialPlayer": first, "rules": "korean",
                    "komi": float(q.get("komi", 6.5)), "boardXSize": n, "boardYSize": n,
                    "analyzeTurns": list(range(len(moves) + 1)), "maxVisits": int(q.get("visits", 200))}
            self.jobs[jid] = {"done": False, "total": len(moves) + 1, "turns": {}, "t": time.time()}
            self.proc.stdin.write(json.dumps(body) + "\n")
            self.proc.stdin.flush()
            return jid


    def analyze(self, q):
        with self.lock:
            self.ensure()
            self.n += 1
            jid = "a%d" % self.n
            moves = [[c, v] for c, v in q.get("moves") or []]
            init = [["B", v] for v in q.get("setupB") or []] + [["W", v] for v in q.get("setupW") or []]
            n = int(q.get("size", 19))
            first = moves[0][0] if moves else ("W" if init and not q.get("setupW") else "B")
            body = {"id": jid, "moves": moves, "initialStones": init, "initialPlayer": first, "rules": "korean",
                    "komi": float(q.get("komi", 6.5)), "boardXSize": n, "boardYSize": n, "includeOwnership": True,
                    "analyzeTurns": [len(moves)], "maxVisits": int(q.get("visits", 200)),
                    "overrideSettings": {"maxTime": float(q.get("maxTime", 8))}}  # 그래픽이 바쁘면 방문 수 대신 8초에서 끊음
            job = {"one": True, "ev": threading.Event(), "raw": None}
            self.jobs[jid] = job
            self.proc.stdin.write(json.dumps(body) + "\n")
            self.proc.stdin.flush()
        ok = job["ev"].wait(60)
        self.jobs.pop(jid, None)
        r = job["raw"]
        if not ok or not r:
            raise RuntimeError("분석이 늦어요(60초)")
        if "error" in r:
            raise RuntimeError(r["error"])
        ri = r.get("rootInfo") or {}
        mi = sorted(r.get("moveInfos") or [], key=lambda m: m.get("order", 0))[:8]
        return {"winrate": ri.get("winrate"), "scoreLead": ri.get("scoreLead"), "ownership": r.get("ownership"),
                "moves": [{"move": m["move"], "winrate": m.get("winrate"), "scoreLead": m.get("scoreLead"),
                           "visits": m.get("visits"), "pv": (m.get("pv") or [])[:8]} for m in mi]}


GTP = Gtp()
REVIEW = Reviewer()


class Handler(BaseHTTPRequestHandler):
    def _send(self, code, obj):
        data = json.dumps(obj, ensure_ascii=False).encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Headers", "Content-Type")
        self.send_header("Access-Control-Allow-Private-Network", "true")
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def log_message(self, fmt, *args):
        pass

    def do_OPTIONS(self):
        self._send(204, {})

    def do_GET(self):
        u = urlparse(self.path)
        if u.path in ("/", "/status"):
            exe, normal, human = find_files()
            return self._send(200, {"state": GTP.state, "message": GTP.message, "version": GTP.version,
                                    "ranks": list(RANKS), "engineDir": ENGINE,
                                    "files": {"exe": bool(exe), "normal": bool(normal), "human": bool(human)}})
        if u.path == "/review":
            jid = (parse_qs(u.query).get("id") or [""])[0]
            job = REVIEW.jobs.get(jid)
            if not job:
                return self._send(404, {"error": "그런 복기가 없어요"})
            return self._send(200, job)
        self._send(404, {"error": "없는 길"})

    def do_POST(self):
        try:
            n = int(self.headers.get("Content-Length") or 0)
            q = json.loads(self.rfile.read(n).decode("utf-8") or "{}")
            if self.path == "/genmove":
                if GTP.state != "ready":
                    return self._send(503, {"error": GTP.message, "state": GTP.state})
                return self._send(200, {"move": GTP.genmove(q)})
            if self.path == "/dead":
                return self._send(200, {"dead": GTP.dead(q)})
            if self.path == "/review":
                return self._send(200, {"id": REVIEW.start(q)})
            if self.path == "/analyze":
                return self._send(200, REVIEW.analyze(q))
            self._send(404, {"error": "없는 길"})
        except Exception as e:  # 화면에 이유를 돌려준다
            self._send(500, {"error": str(e)})


def main():
    port = 8766
    if "--port" in sys.argv:
        port = int(sys.argv[sys.argv.index("--port") + 1])
    GTP.start()
    srv = ThreadingHTTPServer(("127.0.0.1", port), Handler)
    print("KataGo 다리: http://127.0.0.1:%d  (엔진 폴더 %s)" % (port, ENGINE), flush=True)
    try:
        srv.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        for p in (GTP.proc, REVIEW.proc):
            if p and p.poll() is None:
                p.terminate()


if __name__ == "__main__":
    main()
