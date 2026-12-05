"""Fairy-Stockfish 다리 — 장기 대국실(docs/hall/janggi_play.html)과 Fairy-Stockfish(janggi 변형)를 잇는 작은 http 서버.
표준 라이브러리만 쓴다.

    python docs/janggi/tools/fsf_bridge.py              (127.0.0.1:8779)
    FSF_DIR=엔진폴더 python ... --port 8779

엔진 폴더(기본: 저장소 맨 위 engine/fairy-stockfish)에 fairy-stockfish*largeboard*.exe(9×10 판이라 largeboard 판이 필요)가
있어야 한다. 엔진 파일은 저장소에 넣지 않는다.

  GET  /status                                   → { state: off|ready|error, message, version }
  POST /bestmove { fen, skill: 0~20, movetime, searchmoves? } → { move: "b10c8" }  (한 수 쉼은 궁 자리 → 같은 자리)
       searchmoves: 이 수들 가운데에서만 고르게 한다(대국실의 되풀이 금지 수를 뺄 때).
  POST /analyse  { fen, movetime, multipv? }     → { move, cp | mate, depth, lines? }  (점수는 둘 차례에서 본 값, 기보 서고 분석용)
       multipv 2~8 이면 lines = [{ move, cp | mate, depth, pv: [uci…] }] 후보 수 변화도(12-05). 없으면 예전 그대로.
"""
import json
import os
import subprocess
import sys
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, "..", "..", ".."))
ENGINE = os.environ.get("FSF_DIR") or os.path.join(ROOT, "engine", "fairy-stockfish")
NOWIN = subprocess.CREATE_NO_WINDOW if os.name == "nt" else 0


def find_exe():
    if not os.path.isdir(ENGINE):
        return None
    names = sorted(n for n in os.listdir(ENGINE) if n.startswith("fairy-stockfish") and "largeboard" in n)
    return os.path.join(ENGINE, names[0]) if names else None


class Uci:
    def __init__(self):
        self.lock = threading.Lock()
        self.proc = None
        self.state, self.message, self.version = "off", "엔진을 아직 켜지 않았어요.", ""

    def send(self, line):
        self.proc.stdin.write(line + "\n")
        self.proc.stdin.flush()

    def wait(self, prefix):
        while True:
            line = self.proc.stdout.readline()
            if not line:
                raise RuntimeError("엔진이 꺼졌어요")
            line = line.strip()
            if line.startswith("id name"):
                self.version = line[8:]
            if line.startswith(prefix):
                return line

    def start(self):
        exe = find_exe()
        if not exe:
            self.state, self.message = "error", "엔진 폴더(" + ENGINE + ")에 fairy-stockfish-largeboard*.exe 가 없어요."
            return
        self.proc = subprocess.Popen([exe], cwd=ENGINE, stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.DEVNULL,
                                     text=True, encoding="utf-8", errors="replace", bufsize=1, creationflags=NOWIN)
        with self.lock:
            self.send("uci")
            self.wait("uciok")
            self.send("setoption name UCI_Variant value janggi")
            self.send("isready")
            self.wait("readyok")
        self.state, self.message = "ready", "Fairy-Stockfish 준비됨"

    def bestmove(self, fen, skill, movetime, searchmoves=None):
        with self.lock:
            self.send("setoption name MultiPV value 1")
            self.send("setoption name Skill Level value %d" % max(0, min(20, int(skill))))
            self.send("ucinewgame")
            self.send("position fen " + fen)
            only = ""
            if searchmoves:
                ok = [m for m in searchmoves if isinstance(m, str) and m.isalnum() and len(m) <= 6]
                if ok:
                    only = " searchmoves " + " ".join(ok)
            self.send("go movetime %d%s" % (max(50, min(10000, int(movetime))), only))
            line = self.wait("bestmove")
        return line.split()[1]

    def analyse(self, fen, movetime, multipv=1):
        mpv = max(1, min(8, int(multipv or 1)))
        with self.lock:
            self.send("setoption name Skill Level value 20")
            self.send("setoption name MultiPV value %d" % mpv)
            self.send("ucinewgame")
            self.send("position fen " + fen)
            self.send("go movetime %d" % max(50, min(20000, int(movetime))))
            score, depth, lines = {}, 0, {}
            while True:
                line = self.wait("")
                w = line.split()
                if w[:1] == ["info"] and "score" in w and "lowerbound" not in w and "upperbound" not in w:
                    i = w.index("score")
                    sc = {w[i + 1]: int(w[i + 2])}
                    d = int(w[w.index("depth") + 1]) if "depth" in w else 0
                    k = int(w[w.index("multipv") + 1]) if "multipv" in w else 1
                    pv = w[w.index("pv") + 1:] if "pv" in w else []
                    if k == 1:
                        score, depth = sc, d
                    if pv:
                        lines[k] = dict(sc, move=pv[0], depth=d, pv=pv[:10])
                if w[:1] == ["bestmove"]:
                    out = {"move": w[1], "depth": depth}
                    out.update(score)
                    if mpv > 1:
                        out["lines"] = [lines[k] for k in sorted(lines)]
                        self.send("setoption name MultiPV value 1")
                    return out


ENG = Uci()


class Handler(BaseHTTPRequestHandler):
    def _send(self, code, obj):
        body = json.dumps(obj, ensure_ascii=False).encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Headers", "Content-Type")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_OPTIONS(self):
        self._send(200, {})

    def do_GET(self):
        if self.path.startswith("/status"):
            return self._send(200, {"state": ENG.state, "message": ENG.message, "version": ENG.version})
        self._send(404, {"error": "없는 길"})

    def do_POST(self):
        if not (self.path.startswith("/bestmove") or self.path.startswith("/analyse")):
            return self._send(404, {"error": "없는 길"})
        if ENG.state != "ready":
            return self._send(503, {"error": ENG.message})
        try:
            n = int(self.headers.get("Content-Length") or 0)
            d = json.loads(self.rfile.read(n) or b"{}")
            if self.path.startswith("/analyse"):
                return self._send(200, ENG.analyse(str(d["fen"]), d.get("movetime", 500), d.get("multipv", 1)))
            self._send(200, {"move": ENG.bestmove(str(d["fen"]), d.get("skill", 20), d.get("movetime", 1000), d.get("searchmoves"))})
        except Exception as e:  # noqa: BLE001
            self._send(500, {"error": str(e)})

    def log_message(self, *a):
        pass


def main():
    port = 8779
    if "--port" in sys.argv:
        port = int(sys.argv[sys.argv.index("--port") + 1])
    try:
        ENG.start()
    except Exception as e:  # noqa: BLE001
        ENG.state, ENG.message = "error", "엔진을 못 켰어요: %s" % e
    print("Fairy-Stockfish 다리:", ENG.message, "→ http://127.0.0.1:%d" % port, flush=True)
    ThreadingHTTPServer(("127.0.0.1", port), Handler).serve_forever()


if __name__ == "__main__":
    main()
