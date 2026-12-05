"""KataGo 다리 — 대국실(docs/hall/play.html)과 KataGo 를 잇는 작은 http 서버. 표준 라이브러리만 쓴다.

    python docs/baduk/tools/katago_bridge.py            (127.0.0.1:8766)
    KATAGO_DIR=엔진폴더 python ... --port 8766

엔진 폴더(기본: 저장소 맨 위 engine/katago)에는
    bin/katago.exe(또는 katago.exe) · kata1-*.bin.gz(보통 모델) · *human*.bin.gz(사람 흉내 모델)
이 있어야 한다. 대국은 GTP(사람 흉내 1단 · 2단), 복기는 분석 엔진(보통 모델, 최강 설정).

요청마다 판 전체(크기 · 덤 · 깔린 돌 · 수순)를 받아 새로 맞추므로, 화면을 새로 고쳐도 어긋나지 않는다.
  GET  /status                         → { state: off|starting|ready|error, message, ranks, busy(지금 GTP 명령이 돈 초), prep(그래픽 준비 줄을 봤는지) }
  POST /genmove {size,komi,setupB,setupW,moves:[["B","D4"],..],color,rank:"9k"…"1k"|"1d"…"5d"|"pro"|"max"} → { move }
                (9급~5단 = 사람 흉내 rank_*, pro = 2023 프로 흉내 + 탐색, max = KataGo 그대로 — 2026-11-29)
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
RANKS = {r: "rank_" + r for r in ("9k", "8k", "7k", "6k", "5k", "4k", "3k", "2k", "1k", "1d", "2d", "3d", "4d", "5d")}
RANKS["pro"] = "proyear_2023"
RANKS["max"] = "rank_9d"   # 쓰지 않음(사람 흉내를 끔) — 자리만
# 세기마다 수 고르는 법(kata-set-param 으로 수마다 다시 맞춘다 — 앞 요청의 값이 남지 않게)
#   사람 흉내(9급~5단): katago_play.cfg 와 같음 — 그 급의 사람이 둘 법한 수를 그대로(탐색 40 방문은 거의 안 씀)
#   프로: KataGo gtp_human9d_search_example.cfg 처럼 2023 프로 흉내를 탐색으로 다듬음(400 방문)
#   최강: 사람 흉내를 끄고 보통 모델로 탐색(800 방문) — RTX 2070 SUPER 에서 한 수 수 초, 프로보다 훨씬 셈
MODE_BASE = {"maxVisits": 40, "humanSLChosenMoveProp": 1.0, "humanSLChosenMovePiklLambda": 100000000, "humanSLRootExploreProbWeightless": 0.0,
             "humanSLCpuctPermanent": 0.2, "chosenMoveTemperatureEarly": 0.85, "chosenMoveTemperature": 0.70,
             "chosenMoveTemperatureHalflife": 80, "chosenMoveTemperatureOnlyBelowProb": 0.01, "numSearchThreads": 1, "maxTime": 1e20}
MODES = {"pro": dict(MODE_BASE, maxVisits=400, humanSLChosenMovePiklLambda=0.08, humanSLRootExploreProbWeightless=0.8, humanSLCpuctPermanent=2.0,
                     chosenMoveTemperatureEarly=0.70, chosenMoveTemperature=0.25, chosenMoveTemperatureHalflife=30, chosenMoveTemperatureOnlyBelowProb=1.0,
                     numSearchThreads=8, maxTime=5),
         "max": dict(MODE_BASE, maxVisits=800, humanSLChosenMoveProp=0.0, chosenMoveTemperatureEarly=0.5, chosenMoveTemperature=0.1,
                     chosenMoveTemperatureHalflife=19, chosenMoveTemperatureOnlyBelowProb=1.0,
                     numSearchThreads=8, maxTime=7)}   # 그래픽이 바쁘면 방문 수 대신 시간에서 끊음
# 작은 판(9 · 13줄) 보정 자리(2026-12-06 QA v0.4.16 긴급) — 지금은 비어 있음. 9줄 「KataGo 1단 ≈ 브라우저 9급」은 브라우저 AI 가 처음 30수를
#   판 크기와 무관하게 거의 최선으로 둔 탓이었고(play_net.js area), 그걸 고치니 9 · 13줄 같은 이름끼리 40~60% 가 됨. KataGo 쪽을 판 크기별로 바꿀 일이 생기면
#   여기 {판 크기: {급수: {키: 값}}} 로(docs/baduk/tools/rank_params.js · bridge.rs small_params 와 같게)
SMALL = {}
def mode_for(r, n):
    p = dict(MODES.get(r, MODE_BASE))
    p.update(SMALL.get(int(n or 19), {}).get(r, {}))
    return p
NOWIN = subprocess.CREATE_NO_WINDOW if os.name == "nt" else 0


BAD_EXE = set()   # 켜자마자 꺼진 실행 파일(DLL 없음 · 드라이버가 CUDA 판을 못 받침 등) — 이 다리가 켜져 있는 동안 건너뜀


def exe_list():
    """쓸 수 있는 katago 실행 파일, 쓸 차례대로.
    katago_gpu_bench.py 가 고른 백엔드 폴더(backend.txt: bin-trt · bin-cuda) → 나머지 bin-cuda · bin-trt → 원래 OpenCL 판 bin/."""
    dirs = []
    pick = os.path.join(ENGINE, "backend.txt")
    if os.path.isfile(pick):
        d = open(pick, encoding="utf-8").read().strip()
        if d and ".." not in d:
            dirs.append(d)
    dirs += ["bin-cuda", "bin-trt", "bin", ""]
    out = []
    for d in dirs:
        for n in ("katago.exe", "katago"):
            p = os.path.join(ENGINE, d, n) if d else os.path.join(ENGINE, n)
            if os.path.isfile(p) and p not in out:
                out.append(p)
    return out


def find_files():
    exe = next((p for p in exe_list() if p not in BAD_EXE), None)
    names = os.listdir(ENGINE) if os.path.isdir(ENGINE) else []
    human = next((os.path.join(ENGINE, n) for n in sorted(names) if "human" in n and n.endswith(".bin.gz")), None)
    normal = next((os.path.join(ENGINE, n) for n in sorted(names) if n.startswith("kata1-") and n.endswith(".bin.gz")), None)
    return exe, normal, human


_GPUS = None


def gpu_names():
    """그래픽 장치 이름(윈도 Win32_VideoController). 한 번만 묻는다."""
    global _GPUS
    if _GPUS is None:
        try:
            out = subprocess.run(["powershell", "-NoProfile", "-NonInteractive", "-Command", "(Get-CimInstance Win32_VideoController).Name"],
                                 capture_output=True, text=True, timeout=20, creationflags=NOWIN).stdout
            _GPUS = [l.strip() for l in out.splitlines() if l.strip()]
        except Exception:
            _GPUS = []
    return _GPUS


def discrete_gpu():
    """NVIDIA · AMD 따로 그래픽이면 참(KATAGO_STRONG=1 이면 늘 참). 인텔 내장 그래픽에서 b28 은 너무 느려 쓰지 않는다."""
    if os.environ.get("KATAGO_STRONG") == "1":
        return True
    return any(k in n.lower() for n in gpu_names() for k in ("nvidia", "geforce", "quadro", "radeon rx", "radeon pro"))


def strong_model():
    """복기 · 형세판단용: 따로 그래픽이고 큰 모델(kata1-b28* · b40*)이 있으면 그것, 아니면 보통 모델(2026-11-29 — RTX 2070 SUPER 에 b28 권함)."""
    if not discrete_gpu():
        return find_files()[1]
    names = sorted(os.listdir(ENGINE)) if os.path.isdir(ENGINE) else []
    for pre in ("kata1-b28", "kata1-b40"):
        n = [x for x in names if x.startswith(pre) and x.endswith(".bin.gz")]
        if n:
            return os.path.join(ENGINE, n[-1])
    return find_files()[1]


def is_prep_line(line):
    l = line.lower()
    if "loaded tuning" in l:  # 이미 있는 튜닝 파일을 읽음 — 준비 작업 아님
        return False
    return any(k in l for k in ("timing cache", "tuning", "tuner", "building engine", "creating new"))


class Gtp:
    """GTP 엔진 하나. 명령은 한 번에 하나씩(잠금)."""

    def __init__(self):
        self.lock = threading.Lock()
        self.proc = None
        self.state = "off"
        self.message = "엔진을 아직 켜지 않았어요."
        self.version = ""
        self.t0 = 0.0      # 지금 도는 GTP 명령(genmove · dead)이 시작한 때(0 = 없음) — /status busy
        self.prep = False  # 준비된 뒤 그래픽 준비(타이밍 캐시 · 조율) 줄을 봄 — 판 크기를 처음 쓸 때(12-05 QA P1-4, bridge.rs 와 같음)

    def start(self):
        exe, normal, human = find_files()
        if not (exe and normal and human):
            miss = [n for n, v in (("katago 실행 파일", exe), ("보통 모델 kata1-*.bin.gz", normal), ("사람 흉내 모델 *human*.bin.gz", human)) if not v]
            self.state, self.message = "error", "엔진 폴더(" + ENGINE + ")에 없는 것: " + ", ".join(miss)
            return
        if self.state != "starting":
            self.state, self.message = "starting", "KataGo 를 켜는 중(처음에는 그래픽 조율로 몇 분 걸릴 수 있어요)…"
        sys.stderr.write("[katago] 실행 파일 " + exe + "\n")
        self.exe = exe
        cmd = [exe, "gtp", "-model", normal, "-human-model", human, "-config", PLAY_CFG]
        try:
            self.proc = subprocess.Popen(cmd, cwd=ENGINE, stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.PIPE,
                                         text=True, encoding="utf-8", errors="replace", bufsize=1, creationflags=NOWIN)
        except OSError as e:
            self.proc = None
            return self._next(str(e))
        threading.Thread(target=self._watch_err, args=(self.proc,), daemon=True).start()

    def _next(self, why):
        """준비되기 전에 꺼진 판은 빼고 다음 판(TensorRT → CUDA → OpenCL)으로 다시 켠다."""
        BAD_EXE.add(self.exe)
        if find_files()[0]:
            name = os.path.basename(os.path.dirname(self.exe)) or "katago"
            sys.stderr.write("[katago] %s 판이 켜지지 않아(%s) 다음 판으로\n" % (name, why))
            self.state, self.message = "starting", "%s 판이 켜지지 않아 다른 판으로 켜는 중…" % name
            return self.start()
        self.state, self.message = "error", "KataGo 가 켜지지 않았어요(%s). 다리 창의 [katago] 줄을 보세요." % why

    def _watch_err(self, proc):
        for line in proc.stderr:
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
            elif self.state == "starting" and (("tun" in line.lower() and "loaded tuning" not in line.lower()) or is_prep_line(line)):
                self.message = "엔진 준비 중(처음 한 번, 몇 분): " + line[-80:]
            elif self.state == "ready" and is_prep_line(line):
                self.prep = True
        if proc is not self.proc:
            return
        if self.state == "starting":
            proc.wait()
            return self._next("끝 코드 %s" % proc.returncode)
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
        # 한국 규칙은 엔진을 켠 뒤 한 번만(clear_board 뒤에도 남음) — 수마다 보내면 로그에 「Changed rules to Japanese」 가 수마다 찍힘.
        # KataGo 는 korean 을 japanese 와 같은 규칙으로 다룬다(의도한 것). 덤은 규칙 뒤에 매번.
        if getattr(self, "_rules_proc", None) is not self.proc:
            try:
                self._cmd("kata-set-rules korean")
            except RuntimeError:
                pass
            self._rules_proc = self.proc
        self._cmd("komi %s" % float(q.get("komi", 6.5)))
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
        r = q.get("rank", "1d")
        rank = RANKS.get(r, "rank_1d")
        color = "B" if str(q.get("color", "W")).upper().startswith("B") else "W"
        with self.lock:
            self.t0 = time.time()
            try:
                self.sync(q)
                self._cmd("kata-set-param humanSLProfile " + rank)
                for k, v in mode_for(r, q.get("size")).items():
                    self._cmd("kata-set-param %s %s" % (k, v))
                # 수마다 뜸(katago_play.cfg delayMoveScale) — QA 시험(noDelay)이면 끔
                nd = bool(q.get("noDelay"))
                self._cmd("kata-set-param delayMoveScale %s" % (0 if nd else 1.0))
                self._cmd("kata-set-param delayMoveMax %s" % (0 if nd else 3.0))
                return self._cmd("genmove " + color)
            finally:
                self.t0, self.prep = 0.0, False

    def dead(self, q):
        with self.lock:
            self.t0 = time.time()
            try:
                self.sync(q)
                out = self._cmd("final_status_list dead")
            finally:
                self.t0, self.prep = 0.0, False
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
        while True:
            exe, normal, _ = find_files()
            if not (exe and normal):
                raise RuntimeError("복기용 엔진 · 보통 모델이 없어요")
            normal = strong_model() or normal
            sys.stderr.write("[review] 실행 파일 %s · 모델 %s\n" % (exe, os.path.basename(normal)))
            try:
                self.proc = subprocess.Popen([exe, "analysis", "-model", normal, "-config", REVIEW_CFG], cwd=ENGINE,
                                             stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.PIPE,
                                             text=True, encoding="utf-8", errors="replace", bufsize=1, creationflags=NOWIN)
            except OSError as e:
                sys.stderr.write("[review] 켜지 못함(%s) — 다음 판으로\n" % e)
                BAD_EXE.add(exe)
                continue
            # DLL 없음 · 드라이버 문제는 몇 초 안에 꺼진다 → 그 판은 빼고 다음 판(TensorRT → CUDA → OpenCL)
            t0 = time.time()
            while self.proc.poll() is None and time.time() - t0 < 4:
                time.sleep(0.1)
            if self.proc.poll() is None:
                break
            sys.stderr.write("[review] %s 판이 켜지자마자 꺼짐(끝 코드 %s) — 다음 판으로\n" % (os.path.basename(os.path.dirname(exe)), self.proc.returncode))
            BAD_EXE.add(exe)
        threading.Thread(target=self._read, daemon=True).start()
        threading.Thread(target=lambda: [sys.stderr.write("[review] " + l) for l in self.proc.stderr], daemon=True).start()

    def _read(self):
        for line in self.proc.stdout:
            try:
                r = json.loads(line)
            except ValueError:
                continue
            if "action" in r:  # terminate 응답은 버림
                continue
            job = self.jobs.get(r.get("id"))
            if not job:
                continue
            if job.get("live"):  # /analyze/start: 중간 보고마다 마지막 것만 남김
                job["snap"] = self.shape(r)
                job["seq"] += 1
                if not r.get("isDuringSearch"):
                    job["done"] = True
                job["t"] = time.time()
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


    @staticmethod
    def body(q, jid):
        moves = [[c, v] for c, v in q.get("moves") or []]
        init = [["B", v] for v in q.get("setupB") or []] + [["W", v] for v in q.get("setupW") or []]
        n = int(q.get("size", 19))
        first = moves[0][0] if moves else ("W" if init and not q.get("setupW") else "B")
        return {"id": jid, "moves": moves, "initialStones": init, "initialPlayer": first, "rules": "korean",
                "komi": float(q.get("komi", 6.5)), "boardXSize": n, "boardYSize": n, "includeOwnership": True,
                "analyzeTurns": [len(moves)], "maxVisits": int(q.get("visits", 200)),
                "overrideSettings": {"maxTime": float(q.get("maxTime", 8))}}

    @staticmethod
    def shape(r):
        """분석 결과 → 화면 모양(후보 8수 · 방문 수 · 첫 느낌 · 수순). 중간 보고도 같은 모양."""
        if "error" in r:
            return {"error": r["error"]}
        ri = r.get("rootInfo") or {}
        mi = sorted(r.get("moveInfos") or [], key=lambda m: m.get("order", 0))[:8]
        return {"winrate": ri.get("winrate"), "scoreLead": ri.get("scoreLead"), "visits": ri.get("visits"),
                "ownership": r.get("ownership"), "ownershipStdev": r.get("ownershipStdev"), "partial": bool(r.get("isDuringSearch")),
                "moves": [{"move": m["move"], "winrate": m.get("winrate"), "scoreLead": m.get("scoreLead"), "visits": m.get("visits"),
                           "prior": m.get("prior"), "pv": (m.get("pv") or [])[:8]} for m in mi]}

    def live_start(self, q):
        """실시간 분석(중간 보고) — 0.4초마다 엔진이 보내는 중간 결과를 남겨 두고 GET /analyze?id= 로 읽게 한다.
        같은 쪽(q.who)이 새로 부르면 앞 것은 멈춘다(그래픽을 한 판에만)."""
        with self.lock:
            self.ensure()
            for k, j in list(self.jobs.items()):
                if j.get("live") and (j.get("who") == q.get("who") or time.time() - j["t"] > 120):
                    self._stop(k)
            self.n += 1
            jid = "l%d" % self.n
            b = self.body(q, jid)
            b["reportDuringSearchEvery"] = float(q.get("every", 0.4))
            b["includeOwnershipStdev"] = True
            self.jobs[jid] = {"live": True, "who": q.get("who"), "done": False, "snap": None, "seq": 0, "t": time.time()}
            self.proc.stdin.write(json.dumps(b) + "\n")
            self.proc.stdin.flush()
            return jid

    def live_get(self, jid):
        j = self.jobs.get(jid)
        if not j or not j.get("live"):
            return None
        out = dict(j["snap"] or {"moves": [], "partial": True})
        out.update({"id": jid, "done": j["done"], "seq": j["seq"]})
        if j["done"]:
            self.jobs.pop(jid, None)
        return out

    def _stop(self, jid):
        j = self.jobs.pop(jid, None)
        if j and self.proc and self.proc.poll() is None:
            self.proc.stdin.write(json.dumps({"id": "t" + jid, "action": "terminate", "terminateId": jid}) + "\n")
            self.proc.stdin.flush()

    def live_stop(self, jid):
        with self.lock:
            self._stop(jid)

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
                                    "busy": round(time.time() - GTP.t0, 1) if GTP.t0 else 0, "prep": GTP.prep,
                                    "ranks": list(RANKS), "engineDir": ENGINE, "strong": os.path.basename(strong_model() or ""), "gpus": gpu_names(), "discrete": discrete_gpu(),
                                    "files": {"exe": bool(exe), "normal": bool(normal), "human": bool(human)}})
        if u.path == "/analyze":
            r = REVIEW.live_get((parse_qs(u.query).get("id") or [""])[0])
            return self._send(200, r) if r else self._send(404, {"error": "그런 분석이 없어요"})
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
            if self.path == "/analyze/start":  # 실시간 분석 — 중간 보고(2026-12-05 사용자 결정: GTP 따로 대신 analysis 중간 보고)
                return self._send(200, {"id": REVIEW.live_start(q)})
            if self.path == "/analyze/stop":
                REVIEW.live_stop(q.get("id", ""))
                return self._send(200, {"ok": True})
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
