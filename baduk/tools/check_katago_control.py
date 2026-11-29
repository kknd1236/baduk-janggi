"""check_katago_control.py — 사활 대조 질문(2026-11-29): 흑이 두지 않고 백이 먼저 두면 어떻게 되나.
   python docs/baduk/tools/check_katago_control.py docs/baduk/tools id,id,... 200 > 결과.jsonl
   줄: {id, own(지키는 쪽 돌 소유 평균, 흑 쪽 +), pv}
   읽는 법: 틀린 수 뒤 KataGo 가 「흑 성공」(own > 0.5)이라 했을 때
     · 대조도 흑 성공(백이 먼저 두어도 지키는 쪽이 죽음) → KataGo 판(바깥을 막은 벽)에서는 문제가 성립하지 않음 = 판 모형 차이(우리 답의 잘못이 아님).
       우리 풀이기는 바깥 빈 점(,)에 닿으면 산다고 보는데, KataGo 판은 그 바깥을 공격 쪽 벽으로 막았기 때문.
     · 대조는 흑 실패(own < −0.5) → 문제는 성립하는데 그 「틀린 수」로도 흑이 이김 = 정답이 하나 더 있음(우리 나무의 잘못).
"""
import json
import os
import sys

sys.path.insert(0, sys.argv[1])
import check_katago as K

ids = [x for x in sys.argv[2].split(",") if x]
V = int(sys.argv[3])
probs = {p["id"]: p for p in K.load_js("tsumego_data.js", "TSUMEGO")}
eng = K.Engine(V)
N = 19
qs, meta = [], {}
for pid in ids:
    stones, defs, komi = K.tsumego_board(probs[pid])
    q = {"id": pid, "initialStones": stones, "rules": "chinese", "komi": komi, "boardXSize": N, "boardYSize": N,
         "initialPlayer": "W", "maxVisits": V, "includeOwnership": True, "moves": []}
    qs.append(q)
    meta[pid] = defs
for k in range(0, len(qs), 16):
    R = eng.ask_many(qs[k:k + 16])
    for qid, r in R.items():
        defs = meta[qid]
        o = r["ownership"]
        m = sum(o[y * N + x] for x, y in defs) / len(defs)
        pv = (r.get("moveInfos") or [{}])[0].get("pv", [])[:8]
        print(json.dumps({"id": qid, "own": round(m, 2), "pv": pv}, ensure_ascii=False), flush=True)
eng.p.stdin.close()
