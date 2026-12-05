# -*- coding: utf-8 -*-
"""KataGo 백엔드 고르기 — CUDA 판과 TensorRT 판을 같은 PC(RTX 2070 SUPER 8GB 기준)에서 실제로 재고 빠른 쪽을 적는다.

두 가지를 잰다.
  1) 실시간(GTP 대국 · 조언): `katago benchmark` — 스레드 수별 visits/s, 가장 빠른 스레드 수
  2) 기보 전체(analysis JSON): 한 판(서고 SGF)을 모든 수 한꺼번에 보내 끝날 때까지 걸린 시간 · 국면/초

쓰는 법(RTX PC 에서, 엔진 폴더는 저장소에 넣지 말 것):
  engine/katago/bin-cuda/katago.exe   ← katago-v1.x-cuda12.x-cudnn9.x-windows-x64.zip 풀어 둠
  engine/katago/bin-trt/katago.exe    ← katago-v1.x-trt10.x-cuda12.x-windows-x64.zip 풀어 둠(TensorRT DLL 필요)
  python -X utf8 docs/baduk/tools/katago_gpu_bench.py            # 둘 다, b28 · b18 모델
  python -X utf8 docs/baduk/tools/katago_gpu_bench.py --quick    # 짧게(스레드 넷 · 방문 400)

결과: engine/katago/bench_result.json(잰 값 전부)과 engine/katago/backend.txt(고른 폴더 이름 한 줄 — katago_bridge.py 가 읽음).
TensorRT 는 처음 켤 때 모델마다 엔진을 짓느라 몇 분 걸린다 — 그 시간은 따로(`first_load_s`) 적고 비교에서 뺀다.
"""
import argparse
import json
import os
import re
import subprocess
import sys
import time

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, "..", "..", ".."))
ENGINE = os.path.join(ROOT, "engine", "katago")
SGF_DIR = os.path.join(ROOT, "docs", "hall", "library_sgf")
REVIEW_CFG = os.path.join(HERE, "katago_review.cfg")
BACKENDS = [("cuda", "bin-cuda"), ("tensorrt", "bin-trt")]
NOWIN = subprocess.CREATE_NO_WINDOW if os.name == "nt" else 0


def models():
    names = sorted(os.listdir(ENGINE))
    out = []
    for pre in ("kata1-b28", "kata1-b18"):
        n = [x for x in names if x.startswith(pre) and x.endswith(".bin.gz")]
        if n:
            out.append(os.path.join(ENGINE, n[-1]))
    return out


def vram():
    try:
        r = subprocess.run(["nvidia-smi", "--query-gpu=name,memory.total,memory.used,driver_version", "--format=csv,noheader"],
                           capture_output=True, text=True, timeout=20, creationflags=NOWIN)
        return r.stdout.strip()
    except Exception as e:
        return "nvidia-smi 없음 (%s)" % e


def bench_gtp(exe, model, threads, visits):
    """katago benchmark — 「numSearchThreads = N: ... visits/s = X」 줄을 읽는다."""
    t0 = time.time()
    r = subprocess.run([exe, "benchmark", "-model", model, "-config", os.path.join(os.path.dirname(exe), "default_gtp.cfg"), "-v", str(visits), "-t", ",".join(map(str, threads))],
                       cwd=os.path.dirname(exe), capture_output=True, text=True, encoding="utf-8", errors="replace",
                       timeout=3600, creationflags=NOWIN)
    txt = r.stdout + r.stderr
    rows = {}
    for m in re.finditer(r"numSearchThreads\s*=\s*(\d+):.*?visits/s\s*=\s*([\d.]+)", txt):
        rows[int(m.group(1))] = float(m.group(2))
    if not rows:
        return {"error": txt[-1500:]}
    best = max(rows, key=rows.get)
    return {"visits_per_s": rows, "best_threads": best, "best_visits_per_s": rows[best], "wall_s": round(time.time() - t0, 1)}


def sgf_moves(path):
    s = open(path, encoding="utf-8", errors="replace").read()
    size = int((re.search(r"SZ\[(\d+)\]", s) or [0, 19])[1])
    cols = "ABCDEFGHJKLMNOPQRST"
    mv = []
    for c, v in re.findall(r";\s*([BW])\[([a-s]{0,2})\]", s):
        if len(v) != 2:
            mv.append([c, "pass"])
            continue
        x, y = ord(v[0]) - 97, ord(v[1]) - 97
        mv.append([c, "%s%d" % (cols[x], size - y)])
    return size, mv


def bench_analysis(exe, model, visits, sgf):
    """analysis 엔진에 한 판 전체(analyzeTurns 모두)를 한 번에 — 첫 응답까지(모델 적재) · 끝까지 시간."""
    size, mv = sgf_moves(sgf)
    cfg = os.path.join(os.path.dirname(exe), "bench_analysis.cfg")
    base = open(REVIEW_CFG, encoding="utf-8").read()
    open(cfg, "w", encoding="utf-8").write(re.sub(r"numAnalysisThreads\s*=\s*\d+", "numAnalysisThreads = 8", base)
                                         .replace("numSearchThreadsPerAnalysisThread = 8", "numSearchThreadsPerAnalysisThread = 4"))
    t0 = time.time()
    p = subprocess.Popen([exe, "analysis", "-model", model, "-config", cfg], cwd=os.path.dirname(exe),
                         stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.DEVNULL,
                         text=True, encoding="utf-8", errors="replace", bufsize=1, creationflags=NOWIN)
    # 모델 적재(TensorRT 엔진 짓기 포함)를 따로 재려고 빈 판 하나 먼저
    p.stdin.write(json.dumps({"id": "warm", "moves": [], "rules": "korean", "komi": 6.5, "boardXSize": size, "boardYSize": size,
                              "maxVisits": 8}) + "\n")
    p.stdin.flush()
    p.stdout.readline()
    load = time.time() - t0
    t1 = time.time()
    p.stdin.write(json.dumps({"id": "game", "moves": mv, "rules": "korean", "komi": 6.5, "boardXSize": size, "boardYSize": size,
                              "analyzeTurns": list(range(len(mv) + 1)), "maxVisits": visits}) + "\n")
    p.stdin.flush()
    got = 0
    while got < len(mv) + 1:
        line = p.stdout.readline()
        if not line:
            break
        if '"id":"game"' in line.replace(" ", ""):
            got += 1
    took = time.time() - t1
    p.stdin.close()
    p.wait(30)
    return {"sgf": os.path.basename(sgf), "positions": got, "visits": visits, "first_load_s": round(load, 1),
            "game_s": round(took, 1), "positions_per_s": round(got / took, 2) if took else None}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--quick", action="store_true")
    a = ap.parse_args()
    threads = [8, 16, 24, 32] if a.quick else [4, 8, 12, 16, 24, 32, 48]
    visits = 400 if a.quick else 800
    sgfs = sorted(f for f in os.listdir(SGF_DIR) if f.endswith(".sgf"))
    sgf = os.path.join(SGF_DIR, sgfs[-1])
    res = {"when": time.strftime("%Y-%m-%d %H:%M"), "gpu": vram(), "backends": {}}
    for name, folder in BACKENDS:
        exe = os.path.join(ENGINE, folder, "katago.exe")
        if not os.path.isfile(exe):
            res["backends"][name] = {"missing": exe}
            print("[%s] 없음: %s" % (name, exe))
            continue
        res["backends"][name] = {}
        for m in models():
            k = os.path.basename(m).split("-s")[0]
            print("[%s] %s — 실시간(benchmark) 재는 중…" % (name, k), flush=True)
            bench_gtp(exe, m, [threads[0]], 16)          # TensorRT 엔진 짓기 · 캐시 데우기(잰 값 버림)
            g = bench_gtp(exe, m, threads, visits)
            print("   ", g, flush=True)
            print("[%s] %s — 기보 전체(analysis) 재는 중…" % (name, k), flush=True)
            an = bench_analysis(exe, m, 200, sgf)
            print("   ", an, flush=True)
            res["backends"][name][k] = {"gtp": g, "analysis": an}
    # 고르기: 큰 모델(b28) 기준, 실시간 visits/s 와 기보 국면/초를 반씩
    score = {}
    for name, per in res["backends"].items():
        if "missing" in per or not per:
            continue
        k = next((x for x in per if "b28" in x), sorted(per)[0])   # 큰 모델 기준
        g, an = per[k]["gtp"], per[k]["analysis"]
        if "error" in g or not an.get("positions_per_s"):
            continue
        score[name] = (g["best_visits_per_s"], an["positions_per_s"])
    if score:
        top = {n: (v / max(s[0] for s in score.values()) + p / max(s[1] for s in score.values())) / 2 for n, (v, p) in score.items()}
        pick = max(top, key=top.get)
        res["pick"] = pick
        res["pick_score"] = top
        open(os.path.join(ENGINE, "backend.txt"), "w", encoding="utf-8").write(dict(BACKENDS)[pick] + "\n")
        print("고른 백엔드:", pick, top)
    else:
        print("비교할 백엔드가 없어요 — bin-cuda · bin-trt 중 하나라도 풀어 두세요.")
    json.dump(res, open(os.path.join(ENGINE, "bench_result.json"), "w", encoding="utf-8"), ensure_ascii=False, indent=1)


if __name__ == "__main__":
    sys.exit(main())
