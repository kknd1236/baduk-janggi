#!/usr/bin/env python3
"""배경 음악(국악 잔잔한 연주곡) 곡 목록 — 유튜브에서 영상을 찾아 bgm_data.js 로 쓴다.

  PYTHONIOENCODING=utf-8 python docs/hall/tools/find_bgm.py            # 영상이 없는 곡만 찾기(이미 찾은 것은 그대로)
  PYTHONIOENCODING=utf-8 python docs/hall/tools/find_bgm.py --offline  # 검색 없이 이미 찾은 영상으로 다시 쓰기
  PYTHONIOENCODING=utf-8 python docs/hall/tools/find_bgm.py --all      # 전부 다시 찾기
  PYTHONIOENCODING=utf-8 python docs/hall/tools/find_bgm.py --check    # 있는 영상이 아직 퍼가기 되는지만 확인

old_game_training 의 tools/find_music.py(길보드)와 같은 방법:
  · 유튜브 검색 결과(ytInitialData)의 앞쪽 영상 가운데 제목에 꼭 들어갈 낱말이 있고 길이가 맞는 것을 고른다.
  · 공식 채널(국립국악원 · 국립부산국악원 · 국립남도국악원 · 국악방송 · KBS 등, OFFICIAL)의 영상을 먼저 고르고,
    없을 때만 다른 채널을 쓴다(자료에 official: false 로 남김).
  · 퍼가기 확인: oEmbed 가 200 이고, 영상 쪽 정보(ytInitialPlayerResponse)의 playableInEmbed 가 true 인 것만 넣는다.
결과: ../bgm_data.js (window.BJ_BGM) — 표준 라이브러리만 쓴다. 찾은 영상은 bgm_found.json 에 남겨 다시 찾지 않는다.
"""
import json
import os
import re
import sys
import time
import urllib.parse
import urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "..", "bgm_data.js")
FOUND = os.path.join(HERE, "bgm_found.json")
UA = {"User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/124 Safari/537.36",
      "Accept-Language": "ko-KR,ko;q=0.9,en;q=0.8"}

OFFICIAL = ["국립국악원", "National Gugak Center", "국립부산국악원", "국립남도국악원", "국립민속국악원", "국악방송",
            "KBS", "EBS", "아리랑", "Arirang", "국립국악관현악단", "서울돈화문국악당", "문화재청", "국가유산청", "한국문화재재단",
            "국가유산진흥원", "KTV", "KOEI", "コーエーテクモ", "Koei Tecmo"]

# 테이프: (열쇠, 이름, 한 줄, [(곡, 한 줄, 검색 낱말, 제목에 꼭 있어야 할 낱말들, 최소 초, 최대 초)])
TAPES = [
    ("jeongak", "정악 · 대금", "궁중과 선비의 음악 — 느리고 고요한 정악, 대금 독주",
     [("수제천", "「하늘처럼 영원한 수명」 — 정악의 으뜸, 피리가 이끄는 관악합주", "수제천 국립국악원", ["수제천"], 240, 2400),
      ("영산회상 — 상령산", "선비들이 풍류방에서 타던 모음곡의 첫 곡", "영산회상 상령산 국립국악원", ["상령산"], 240, 2400),
      ("영산회상", "줄풍류 — 거문고 · 가야금 · 대금이 함께", "영산회상 국립국악원 토요명품공연", ["영산회상"], 300, 3600),
      ("청성곡", "대금 독주 — 높고 맑은 소리(청성자진한잎)", "청성곡 대금 독주", ["청성"], 150, 1500),
      ("평조회상", "관악 영산회상 — 넉넉하고 느린 가락", "평조회상 국립국악원", ["평조회상"], 240, 3600),
      ("보허자", "「허공을 걷는 이」 — 고려 때 들어온 당악", "보허자 국립국악원", ["보허자"], 240, 2400),
      ("여민락", "세종이 지은 「백성과 함께 즐김」", "여민락 국립국악원 토요명품공연", ["여민락"], 180, 4800),
      ("천년만세", "가곡 반주 뒤에 타던 경쾌한 정악", "천년만세 국립국악원", ["천년만세"], 150, 1800)]),
    ("sanjo", "가야금 · 거문고 산조 · 민요", "느린 진양조에서 휘모리로 — 한 사람이 혼자 타는 민속 기악, 민요 가락 연주",
     [("가야금 산조 (성금연류)", "느린 진양조로 시작하는 가야금 독주", "가야금 산조 성금연류", ["산조"], 300, 3600),
      ("가야금 산조 (김죽파류)", "가장 길고 깊은 가야금 산조", "가야금산조 김죽파류", ["산조"], 300, 3600),
      ("거문고 산조 (한갑득류)", "술대로 내리치는 묵직한 거문고 소리", "거문고 산조 한갑득류", ["거문고"], 300, 3600),
      ("거문고 산조 (신쾌동류)", "거문고 산조의 다른 가락", "거문고산조 신쾌동류", ["거문고"], 300, 3600),
      ("대금 산조", "대금으로 부는 산조 — 청이 떨리는 소리", "대금산조 서용석류", ["대금"], 300, 3600),
      ("아리랑 (가야금 연주)", "가야금으로 타는 아리랑", "아리랑 가야금 연주", ["아리랑"], 120, 1500),
      ("도라지 (가야금 연주)", "민요 도라지타령 가락", "도라지타령 가야금 연주", ["도라지"], 90, 1200),
      ("한오백년 (연주)", "강원 민요 — 느린 한의 가락", "한오백년 가야금 연주", ["한오백년"], 120, 1500)]),
    ("haegeum", "해금 · 명상 국악", "두 줄 해금과 잔잔한 퓨전 국악 — 쉬며 듣는 소리",
     [("해금 산조", "두 줄로 타는 해금의 산조", "해금산조 지영희류", ["해금"], 300, 3600),
      ("해금 독주 — 비 오는 날", "잔잔한 해금 독주곡", "해금 연주 잔잔한 국악", ["해금"], 150, 3600),
      ("명상 국악", "대금 · 가야금이 어우러진 명상 음악", "국악 명상 음악 가야금", ["명상"], 300, 4800),
      ("국악 자장가", "편히 쉬는 국악 연주", "국악 연주 휴식 가야금 대금", ["국악"], 300, 3600),
      ("대금 명상", "대금 한 대로 길게 부는 소리", "대금 명상 음악", ["대금"], 300, 3600),
      ("생황 · 단소 — 수룡음", "생황과 단소의 이중주", "수룡음 생황 단소 병주", ["수룡음"], 120, 2400)]),
    ("guqin", "고금(古琴) · 다도 음악", "일곱 줄 고금과 찻자리 음악 — 대국 전 마음을 고르는 소리",
     [("유수(流水)", "고금 명곡 — 흐르는 물", "古琴 流水", ["流水"], 180, 1800),
      ("광릉산(廣陵散)", "고금 명곡 — 혜강이 마지막에 탔다는 곡", "古琴 广陵散", ["广陵散"], 240, 1800),
      ("평사낙안(平沙落雁)", "모래톱에 내려앉는 기러기", "古琴 平沙落雁", ["平沙落雁"], 180, 1800),
      ("매화삼농(梅花三弄)", "매화를 세 번 노래함", "古琴 梅花三弄", ["梅花三弄"], 180, 1800),
      ("다도 음악", "찻자리에서 듣는 잔잔한 연주", "다도 음악 국악 차 명상", ["차"], 300, 3600),
      ("고산유수(高山流水)", "백아와 종자기의 지음(知音) 이야기", "古琴 高山流水", ["高山流水"], 180, 1800)]),
    # 2026-11-28 사용자: 「코에이의 삼국지풍도 괜찮고 국악풍도 괜찮고」 — 그 시절 PC 게임 「삼국지」(코에이) 음악
    ("samguk", "삼국지 · 동양풍", "그 시절 코에이 「삼국지」 음악 — 천하를 겨루는 판 앞에서",
     [("삼국지 II", "코에이 「삼국지 II」(1989) 음악", "삼국지2 코에이 음악 BGM", ["삼국지"], 90, 3600),
      ("삼국지 III", "칸노 요코가 지은 「삼국지 III」(1992) 음악", "三國志III BGM 菅野よう子", ["三國志"], 90, 3600),
      ("삼국지 IV", "칸노 요코 「삼국지 IV」(1994) — 대륙의 바람", "三國志IV BGM 菅野よう子", ["三國志"], 90, 3600),
      ("삼국지 V", "「삼국지 V」(1995) 음악", "三國志V BGM", ["三國志"], 90, 3600),
      ("삼국지 VI", "「삼국지 VI」(1998) 음악", "三國志VI BGM", ["三國志"], 90, 3600),
      ("삼국지 VII", "「삼국지 VII」(2000) 음악", "三國志VII BGM", ["三國志"], 90, 3600),
      ("삼국지 관현악", "코에이 「삼국지」 음악을 관현악으로", "三國志 オーケストラ 光栄", ["三國志"], 120, 5400)]),
    # 2026-11-29 음악 콘셉트(수련장 세션): 기원 바둑 = 낮은 거문고 · 가야금, 느리고 여백 많은 곡
    ("hyeonak", "거문고 · 가야금 — 기원", "낮은 거문고와 가야금의 느린 줄풍류 — 여백이 많은 기원의 소리",
     [("현악영산회상", "거문고가 이끄는 줄풍류 — 느리고 여백 많은 가락", "현악영산회상 국립국악원 토요명품공연", ["영산회상"], 300, 4800),
      ("중광지곡", "선비의 방에서 타던 줄풍류", "중광지곡 국립국악원", ["중광지곡"], 300, 4800),
      ("거문고 다스름", "거문고 줄을 고르는 짧고 낮은 가락", "거문고 다스름", ["다스름"], 60, 1500),
      ("거문고 산조 — 진양조", "가장 느린 장단의 거문고", "거문고 산조 진양조", ["거문고"], 240, 3600),
      ("가야금 정악", "가야금으로 타는 느린 정악", "가야금 정악 독주", ["가야금"], 180, 3600),
      ("자진한잎", "가곡 선율을 기악으로 옮긴 느린 정악", "자진한잎 국립국악원", ["자진한잎"], 180, 2400)]),
    # 야외 장기 = 장구 장단을 절제해서 넣은 산뜻한 풍류(시끌벅적하지 않게 — 취타 · 사물놀이는 넣지 않음)
    ("pungnyu", "풍류 · 장구 — 마당 · 장터", "장구 장단이 가볍게 받쳐 주는 산뜻한 풍류 — 마당과 장터의 소리",
     # 길군악은 찾은 영상이 시끄러운 취타와 붙어 있어 뺌(11-29)
     [("길타령", "길군악에 이어지는 흥겨운 가락", "길타령 국립국악원", ["길타령"], 90, 1800),
      ("계면가락도드리", "가볍게 되풀이되는 도드리 장단", "계면가락도드리 국립국악원", ["도드리"], 120, 1800),
      ("양청도드리", "밝은 도드리 가락", "양청도드리 국립국악원", ["도드리"], 120, 1800),
      ("경풍년", "「풍년을 기뻐함」 — 밝은 관악", "경풍년 국립국악원", ["경풍년"], 120, 1800),
      ("가야금 병주", "두 대의 가야금이 장구 장단에 맞춰 주고받는 가락", "가야금 병주 국립국악원", ["병주"], 120, 1800),
      ("해금 민요 연주", "해금으로 타는 경쾌한 민요 가락", "해금 민요 연주 국악방송", ["해금"], 90, 1800)]),
    # AI 대국 · 분석 = 멜로디가 거의 없는 명상형 — 중요한 수를 고민할 때 튀지 않게
    ("myeongsang", "명상 · 여백 — 대국 · 분석", "멜로디를 아낀 긴 숨의 소리 — 수를 읽을 때 방해하지 않게",
     [("대금 명상", "멜로디를 아낀 긴 대금 소리", "대금 명상 1시간", ["대금"], 1200, 10800),
      ("가야금 명상", "느리게 사라지는 가야금 줄소리", "가야금 명상 음악 1시간", ["명상"], 1200, 10800),
      ("단소 명상", "단소 한 대의 긴 숨", "단소 명상 음악", ["단소"], 300, 7200),
      ("생황 명상", "생황의 화음이 길게 이어지는 소리", "생황 명상", ["생황"], 300, 7200),
      ("집중 국악", "공부 · 집중용 잔잔한 국악", "집중 국악 명상 음악 공부", ["국악"], 1200, 10800)]),
]

# 방마다 먼저 트는 테이프(차례로 이어 틀기) — bgm.js 가 방 페이지의 <html data-bgm="…"> 를 본다
# 2026-11-29 음악 콘셉트: 바둑은 고요하고 깊게, 장기는 밝고 친근하게. 공간 소리(빗소리 · 바람 · 새 · 물)는 ambient.js 가 함께 쓴다.
#   기원(바둑방) = 거문고 · 가야금 → 고금 → 정악 · 정원(야외 바둑) = 대금 · 피리(정악) → 고금
#   사랑방(장기방) = 산조 · 민요(가야금) → 해금 → 삼국지 · 마당 · 장터(야외 장기) = 풍류 · 장구 → 산조
#   대국실 · 분석(play) = 명상 → 고금 · 강의 · 문제 · 교재(study) = 고금 → 명상
ROOMS = {"hall": ["haegeum", "jeongak", "samguk"], "baduk": ["hyeonak", "guqin", "jeongak", "samguk"], "baduk-garden": ["jeongak", "guqin"],
         "janggi": ["sanjo", "haegeum", "samguk"], "janggi-yard": ["pungnyu", "sanjo"], "play": ["myeongsang", "guqin"],
         "study": ["guqin", "myeongsang"], "videos": ["haegeum"],
         "other": ["jeongak", "guqin", "samguk", "sanjo", "haegeum"]}


def get(url, timeout=20):
    req = urllib.request.Request(url, headers=UA)
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return r.read().decode("utf-8", "replace")


def oembed_ok_url(url):
    try:
        get("https://www.youtube.com/oembed?format=json&url=" + urllib.parse.quote(url), 15)
        return True
    except Exception:
        return False


def oembed_ok(vid):
    return oembed_ok_url(f"https://www.youtube.com/watch?v={vid}")


def embed_ok(vid):
    """oEmbed 200 + 영상 정보의 playableInEmbed 가 true 인가(모르면 oEmbed 만 믿음)."""
    if not oembed_ok(vid):
        return False
    try:
        html = get(f"https://www.youtube.com/watch?v={vid}&hl=ko", 20)
        m = re.search(r'"playableInEmbed":(true|false)', html)
        if m and m.group(1) == "false":
            return False
        if '"status":"UNPLAYABLE"' in html or '"status":"LOGIN_REQUIRED"' in html:
            return False
    except Exception:
        pass
    return True


def dur_sec(text):
    s = 0
    for x in text.split(":"):
        if x.strip().isdigit():
            s = s * 60 + int(x)
    return s


def search(query):
    html = get("https://www.youtube.com/results?search_query=" + urllib.parse.quote(query) + "&hl=ko")
    m = re.search(r"var ytInitialData = (\{.*?\});</script>", html, re.S)
    if not m:
        return []
    found = []

    def walk(o):
        if isinstance(o, dict):
            if "videoRenderer" in o:
                v = o["videoRenderer"]
                title = "".join(r.get("text", "") for r in v.get("title", {}).get("runs", []))
                length = v.get("lengthText", {}).get("simpleText", "")
                owner = "".join(r.get("text", "") for r in v.get("ownerText", {}).get("runs", []))
                found.append((v.get("videoId"), title, length, owner))
            for x in o.values():
                walk(x)
        elif isinstance(o, list):
            for x in o:
                walk(x)
    walk(json.loads(m.group(1)))
    return found


BAD = ["해설", "강의", "레슨", "배우기", "리뷰", "#shorts", "악보", "감상편", "교과서", "연습용", "친해지기", "청소년이 꼭"]


def official(owner):
    return any(k.lower() in owner.lower() for k in OFFICIAL)


def pick(query, must, lo, hi, used):
    cand = []
    for vid, title, length, owner in search(query)[:20]:
        if not vid or vid in used:
            continue
        if not all(w.lower() in title.lower() for w in must) or any(b in title for b in BAD):
            continue
        sec = dur_sec(length) if length else 0
        if not (lo <= sec <= hi):
            continue
        cand.append((0 if official(owner) else 1, vid, title, length, owner))
    cand.sort(key=lambda c: c[0])
    for rank, vid, title, length, owner in cand[:6]:
        if embed_ok(vid):
            return {"id": vid, "title": title, "channel": owner, "len": length, "official": rank == 0}
        time.sleep(.4)
    return None


def main():
    try:
        sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    except Exception:
        pass
    args = set(sys.argv[1:])
    old = {}
    if os.path.exists(FOUND):
        with open(FOUND, encoding="utf-8") as f:
            old = json.load(f)
    if "--check" in args:
        bad = [k for k, v in old.items() if v and not embed_ok(v["id"])]
        for k in bad:
            print("퍼가기 안 됨:", k, old[k]["id"])
            old[k] = None
        print(f"확인 {len(old)}개 · 막힘 {len(bad)}개")
    elif "--offline" not in args:
        used = {v["id"] for v in old.values() if v}
        for key, _, _, songs in TAPES:
            for title, _, q, must, lo, hi in songs:
                k = f"{key}/{title}"
                if old.get(k) and "--all" not in args:
                    continue
                try:
                    v = pick(q, must, lo, hi, used)
                except Exception as e:
                    print("검색 실패:", k, e)
                    v = None
                old[k] = v
                if v:
                    used.add(v["id"])
                with open(FOUND, "w", encoding="utf-8") as f:
                    json.dump(old, f, ensure_ascii=False, indent=1)
                print(("○ " if v else "× ") + k, (v or {}).get("channel", ""), (v or {}).get("len", ""))
                time.sleep(.8)
    with open(FOUND, "w", encoding="utf-8") as f:
        json.dump(old, f, ensure_ascii=False, indent=1)

    tapes = []
    for key, name, about, songs in TAPES:
        out = []
        for title, note, *_ in songs:
            v = old.get(f"{key}/{title}")
            if v:
                out.append({"title": title, "note": note, "video": v})
        tapes.append({"key": key, "name": name, "about": about, "songs": out})
    data = {"made": time.strftime("%Y-%m-%d"), "tapes": tapes, "rooms": ROOMS,
            "src": "유튜브 공개 영상(퍼가기 허용 확인) — 국립국악원 등 공식 채널을 먼저 골랐고, 채널 이름은 곡마다 적었습니다."}
    with open(OUT, "w", encoding="utf-8") as f:
        f.write("/* 배경 음악 곡 목록 — tools/find_bgm.py 가 만든다(손으로 고치지 말 것). */\n")
        f.write("window.BJ_BGM = " + json.dumps(data, ensure_ascii=False, separators=(",", ":")) + ";\n")
    n = sum(len(t["songs"]) for t in tapes)
    print(f"bgm_data.js — 테이프 {len(tapes)}개 · {n}곡")


if __name__ == "__main__":
    main()
