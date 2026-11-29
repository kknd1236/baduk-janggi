"""check_katago_recheck.py — 걸린 (문제, 첫 수)만 높은 visits 로 다시 본다(2026-11-28).
   python docs/baduk/tools/check_katago_recheck.py docs/baduk/tools 짝파일 400 > 결과.jsonl   (짝파일 줄: 「id 수」, 예 「f25 B19」)
   FIXROWS=wallfix.json 이면 그 문제 그림을 바꿔 본다. 줄: {q, own(지키는 쪽 돌 소유 평균, 흑 쪽 +), pv}
"""
"""python recheck.py tools폴더 pairs.txt visits > out.jsonl — 걸린 (문제, 첫 수)만 높은 visits 로 다시. 줄: id move 소유평균"""
import sys, json, os
sys.path.insert(0, sys.argv[1]); import check_katago as K
pairs=[l.split() for l in open(sys.argv[2]) if l.strip()]; V=int(sys.argv[3])
probs={p["id"]:p for p in K.load_js("tsumego_data.js","TSUMEGO")}
if os.environ.get("FIXROWS"):
    for pid,v in json.load(open(os.environ["FIXROWS"])).items(): probs[pid]["rows"]=v["rows"]
eng=K.Engine(V); N=19
for k in range(0,len(pairs),16):
    qs=[];meta={}
    for pid,mv in pairs[k:k+16]:
        p=probs[pid]; stones,defs,komi=K.tsumego_board(p)
        q={"id":pid+":"+mv,"initialStones":stones,"rules":"chinese","komi":komi,"boardXSize":N,"boardYSize":N,"initialPlayer":"B","maxVisits":V,"includeOwnership":True,"moves":[["B",mv]]}
        qs.append(q);meta[q["id"]]=defs
    R=eng.ask_many(qs)
    for qid,r in R.items():
        defs=meta[qid]; o=r["ownership"]; m=sum(o[y*N+x] for x,y in defs)/len(defs)
        pv=(r.get("moveInfos") or [{}])[0].get("pv",[])[:8]
        print(json.dumps({"q":qid,"own":round(m,2),"pv":pv},ensure_ascii=False),flush=True)
