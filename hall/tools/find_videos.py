#!/usr/bin/env python3
"""영상실 · 대청 영상 선반의 목록 — 퍼가기(embed)가 되는지 확인해 videos_data.js 로 쓴다(2026-11-28).

  python -X utf8 docs/hall/tools/find_videos.py            # 채널 ID · 대표 영상 찾기 + 퍼가기 확인
  python -X utf8 docs/hall/tools/find_videos.py --offline  # 검색 없이 지난번 결과(videos_found.json)로 다시 쓰기

· 영상(v): oEmbed 200 + playableInEmbed 가 true 인지 본다. 재생목록(p): oEmbed 200 이고, 그 안에서 퍼가기로 나오는 첫 영상(v0)을 찾아 거기서부터 튼다
  (첫 영상이 회원 전용이면 재생목록 전체가 막혀 보이므로).
· 채널: 채널 쪽에서 채널 ID(UC…)를 읽어 「올린 영상」 재생목록(UU…)을 텔레비전에서 틀고(최근 영상부터),
  그 재생목록이 퍼가기로 안 열리면 채널의 최근 영상 가운데 퍼가기 되는 한 편을 대표로 튼다.
· 어느 것도 안 되면 ok: false — 화면에는 「유튜브에서 보기」만 남는다.
표준 라이브러리만 쓴다. find_bgm.py 의 확인 함수를 같이 쓴다.
"""
import json
import os
import re
import sys
import time
import urllib.parse

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import find_bgm as fb  # noqa: E402

OUT = os.path.join(HERE, "..", "videos_data.js")
FOUND = os.path.join(HERE, "videos_found.json")

GROUPS = [
    ("ebs", "EBS 바둑교실", "敎", "양상국 9단이 25년 동안 진행한 EBS 의 바둑 강좌 — EBS 공식 채널의 영상과 재생목록", [
        {"v": "ZT73pcHNUx8", "t": "「EBS 바둑교실」 25년 진행, 양상국 9단 인터뷰", "by": "EBS", "len": "2:38"},
        {"p": "PLpuzWnAKjQgDBz4i5mkHU7qwbkC19Czou", "t": "바둑교실 — 재생목록", "by": "EBSCulture (EBS 교양)"},
        {"p": "PLpuzWnAKjQgAPf_QtphnvTDo2LhixOAmM", "t": "바둑교실: Season 2009", "by": "EBSCulture (EBS 교양)"},
        {"p": "PLpuzWnAKjQgBtQbYsB2AAHF6Dqzjk237Q", "t": "바둑교실: Season 2012", "by": "EBSCulture (EBS 교양)"},
        {"v": "1-qfZRxHH2I", "t": "바둑교실 1097회 — 바둑입문 · 기본정석 (2012.2.12.)", "by": "EBSCulture (EBS 교양)", "len": "14:44"},
        {"v": "BwPkOZGKBMI", "t": "바둑교실 1140회 — 이것만은 알고 두자 (2012.12.9.)", "by": "EBSCulture (EBS 교양)", "len": "7:06"}]),
    ("kbs", "KBS 바둑왕전", "王", "1980년에 시작한 KBS 1TV 텔레비전 속기 기전 — 「KBS 같이삽시다」가 올린 옛 방송", [
        {"v": "l8SNqh12Cho", "t": "제12기 KBS 바둑왕전 결승 1국 — 조훈현 vs 유창혁 (1994.1.30.)", "by": "KBS 같이삽시다", "len": "1:37:11"},
        {"v": "lnU6Ne_yRyE", "t": "제12기 KBS 바둑왕전 결승 2국 — 유창혁 vs 조훈현 (1994.2.6.)", "by": "KBS 같이삽시다", "len": "1:24:23"}]),
    ("baduk", "바둑 채널", "碁", "채널을 고르면 그 채널이 올린 영상을 최근 것부터 틉니다", [
        {"ch": "https://www.youtube.com/channel/UCuubyHGMhdMcvDQd3H6L7DQ", "t": "쉬운바둑", "by": "이호재 원장 · 포석부터 끝내기까지 초중급 눈높이 — 5급 복습"},
        {"ch": "https://www.youtube.com/channel/UCBZbbD4GDJ2wMg3JC4Iw9eQ", "t": "백홍석 9단의 백프로 바둑", "by": "기력별 포석 · 사활 강의"},
        {"ch": "https://www.youtube.com/channel/UCcwmK7LwNKFJaHbJXZSB0uQ", "t": "까꿍프로", "by": "매일 저녁 생방송 · 웃긴 실전 반전"},
        {"ch": "https://www.youtube.com/@badukheesung", "t": "바둑희성", "by": "이희성 9단 · AI 로 공부하는 해설"},
        {"ch": "https://www.youtube.com/@baduk_tv_Classic", "t": "바둑TV 클래식", "by": "2016년 이전 바둑TV 프로그램 — 옛 방송"},
        {"ch": "https://www.youtube.com/@kbaduktv", "t": "K바둑", "by": "신진서 · 박정환 · 최정 실시간 대국"}]),
    ("janggi", "장기 채널", "將", "장기 강좌 재생목록과 장기 채널", [
        {"p": "PL-q7uYkyJZJOzcqM0guN0oXCZ1kEURmQV", "t": "장기 초급 강좌", "by": "BrainTV 「브레인 아카데미」 · 기본 원리 · 행마 · 포진"},
        {"ch": "https://www.youtube.com/channel/UCc2o8GpqzLGejqLUSPWm3hQ", "t": "최정곤장기", "by": "장기 프로 9단 · 기력 향상 방송"},
        {"ch": "https://www.youtube.com/channel/UCGv9Ymv7jQ9uh_PvxgseJfQ", "t": "김경중 명인 장기", "by": "명인전 3회 · 국수전 3연패의 김경중 9단 강좌 · 생방송"}]),
]


# 2026-11-28 사용자: 「바둑 강의 중 김성룡 및 바둑연우 많이 넣어 줘」 — 두 채널에서 주제별로 모은다(채널 안 검색).
# 묶음은 교재 장과 맞춘다(01 기초 · 02 포석 · 03 정석 · 04 전투(행마) · 05 사활 · 06 끝내기 · 07 실전). 묶음마다 채널당 최대 PER_CH 편.
LECTURE_CHANNELS = [("UCfA0tTDLNooBB0ymdoI5M7w", "김성룡 바둑랩"), ("UCfC7lLfshm-GGKengvBm_HQ", "바둑연우")]
LECTURE_GROUPS = [
    ("lec_basic", "입문 · 초급", "入", "처음 배우는 사람 · 18~10급 — 교재 01장 「기초」와 함께", ["입문", "초급", "기초", "초보", "급 탈출", "배우기"]),
    ("lec_fuseki", "포석", "布", "판의 첫 수들 — 교재 02장 「포석」과 함께", ["포석", "기본 포석", "중국식 포석"]),
    ("lec_joseki", "정석", "定", "귀의 약속된 수순 — 교재 03장 「정석」과 함께", ["정석", "삼삼", "화점 정석", "소목 정석"]),
    ("lec_fight", "행마 · 전투", "戰", "돌의 걸음과 싸움 — 교재 04장 「전투」와 함께", ["행마", "맥", "전투", "수상전"]),
    ("lec_life", "사활", "活", "살고 죽기 — 교재 05장 「사활」 · 대청 사활 창과 함께", ["사활", "사활 문제", "필수사활"]),
    ("lec_yose", "끝내기", "終", "마무리 집 계산 — 교재 06장 「끝내기」 · 대청 끝내기 창과 함께", ["끝내기", "끝내기 강좌", "끝내기 계산"]),
    ("lec_game", "실전 해설", "局", "실제 대국 해설 · 복기 — 교재 07장 「기보 따라 두기」와 함께", ["실전", "해설", "복기"]),
]
PER_CH = 8
# 제목에 이 낱말 가운데 하나가 있어야 그 묶음에 넣는다(실전 해설은 제한 없음) — 채널 안 검색이 주제와 먼 대국 해설도 섞어 주므로
TITLE_MUST = {"lec_basic": ["입문", "초급", "기초", "초보", "배우기", "급 "], "lec_fuseki": ["포석"], "lec_joseki": ["정석", "삼삼", "3.3"],
              "lec_fight": ["행마", "맥", "전투", "수상전", "타개", "공격"], "lec_life": ["사활"], "lec_yose": ["끝내기"]}
TITLE_BAD = ["리뷰", "오픈", "광고", "공지", "예고", "모집", "이벤트"]


def channel_search(cid, q):
    html = fb.get(f"https://www.youtube.com/channel/{cid}/search?query=" + urllib.parse.quote(q) + "&hl=ko", 25)
    m = re.search(r"var ytInitialData = (\{.*?\});</script>", html, re.S)
    if not m:
        return []
    out = []

    def walk(o):
        if isinstance(o, dict):
            if "videoRenderer" in o:
                v = o["videoRenderer"]
                out.append((v.get("videoId"), "".join(r.get("text", "") for r in v.get("title", {}).get("runs", [])),
                            v.get("lengthText", {}).get("simpleText", "")))
            for x in o.values():
                walk(x)
        elif isinstance(o, list):
            for x in o:
                walk(x)
    walk(json.loads(m.group(1)))
    return out


def lectures():
    """주제 묶음마다 두 채널의 강의 영상(퍼가기 확인된 것만)."""
    used, groups = set(), []
    for key, name, kanji, about, qs in LECTURE_GROUPS:
        items = []
        for cid, cname in LECTURE_CHANNELS:
            n = 0
            for q in qs:
                if n >= PER_CH:
                    break
                try:
                    found = channel_search(cid, q)
                except Exception as e:
                    print("  검색 실패", cname, q, e)
                    continue
                for vid, title, length in found:
                    if n >= PER_CH:
                        break
                    if not vid or vid in used or "#shorts" in title.lower() or not length:
                        continue
                    if any(b in title for b in TITLE_BAD):
                        continue
                    if key in TITLE_MUST and not any(w in title for w in TITLE_MUST[key]):
                        continue
                    sec = fb.dur_sec(length)
                    if not (120 <= sec <= 90 * 60):
                        continue
                    if not fb.embed_ok(vid):
                        continue
                    used.add(vid); n += 1
                    items.append({"v": vid, "t": title, "by": cname, "len": length, "ok": True,
                                  "url": "https://www.youtube.com/watch?v=" + vid, "cid": cid})
                    time.sleep(.3)
                time.sleep(.6)
            print(f"  {name} · {cname}: {n}편")
        groups.append({"key": key, "name": name, "kanji": kanji, "about": about + " · 김성룡 바둑랩 · 바둑연우", "items": items, "lecture": True})
    return groups


def list_ok(pid):
    return fb.oembed_ok_url("https://www.youtube.com/playlist?list=" + pid)


def first_playable(pid):
    """재생목록에서 퍼가기로 실제 나오는 첫 영상(회원 전용 · 막힌 영상은 건너뜀). 텔레비전은 그 영상부터 재생목록을 이어 튼다."""
    try:
        html = fb.get("https://www.youtube.com/playlist?list=" + pid + "&hl=ko", 25)
    except Exception:
        return None
    seen = []
    for v in re.findall(r'"videoId":"([\w-]{11})"', html):
        if v not in seen:
            seen.append(v)
    for v in seen[:8]:
        if fb.embed_ok(v):
            return v
        time.sleep(.3)
    return None


def channel(url):
    """채널 ID 와 최근 영상 ID 몇 개."""
    html = fb.get(url.rstrip("/") + "/videos?hl=ko", 25)
    m = re.search(r'"externalId":"(UC[\w-]{22})"', html) or re.search(r'"channelId":"(UC[\w-]{22})"', html)
    vids = []
    for v in re.findall(r'"videoId":"([\w-]{11})"', html):
        if v not in vids:
            vids.append(v)
    return (m.group(1) if m else None), vids[:8]


def check(it):
    out = dict(it)
    if "v" in it:
        out["ok"] = fb.embed_ok(it["v"])
        out["url"] = "https://www.youtube.com/watch?v=" + it["v"]
    elif "p" in it:
        out["url"] = "https://www.youtube.com/playlist?list=" + it["p"]
        out["v0"] = first_playable(it["p"]) if list_ok(it["p"]) else None
        out["ok"] = bool(out["v0"])
    else:
        out["url"] = it["ch"]
        out["ok"] = False
        try:
            cid, vids = channel(it["ch"])
        except Exception as e:
            print("  채널 못 읽음:", it["t"], e)
            cid, vids = None, []
        if cid:
            out["cid"] = cid
            out["url"] = "https://www.youtube.com/channel/" + cid
            up = "UU" + cid[2:]
            if list_ok(up):
                v0 = first_playable(up)
                if v0:
                    out["p"], out["v0"], out["ok"] = up, v0, True
        for v in vids:
            if fb.embed_ok(v):
                out["v"] = v   # 대표 영상(재생목록이 안 될 때 틀고, 썸네일로도 쓴다)
                out["ok"] = True
                break
            time.sleep(.3)
    return out


def main():
    try:
        sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    except Exception:
        pass
    found = {}
    if os.path.exists(FOUND):
        with open(FOUND, encoding="utf-8") as f:
            found = json.load(f)
    if "--offline" not in sys.argv:
        for key, *_rest, items in GROUPS:
            for it in items:
                r = check(it)
                found[f"{key}/{it['t']}"] = r
                print(("○ " if r["ok"] else "× ") + it["t"], r.get("p", ""), r.get("v", ""))
                time.sleep(.6)
        with open(FOUND, "w", encoding="utf-8") as f:
            json.dump(found, f, ensure_ascii=False, indent=1)
    lec = found.get("__lectures__")
    if "--offline" not in sys.argv or not lec:
        if "--no-lectures" not in sys.argv:
            lec = lectures()
            found["__lectures__"] = lec
            with open(FOUND, "w", encoding="utf-8") as f:
                json.dump(found, f, ensure_ascii=False, indent=1)
    groups = list(lec or [])   # 강의 묶음이 맨 앞(대청 영상 선반 · 영상실 편성 단추)
    for key, name, kanji, about, items in GROUPS:
        groups.append({"key": key, "name": name, "kanji": kanji, "about": about,
                       "items": [found.get(f"{key}/{it['t']}", dict(it, ok=False, url=it.get("ch", ""))) for it in items]})
    data = {"made": time.strftime("%Y-%m-%d"), "groups": groups}
    with open(OUT, "w", encoding="utf-8") as f:
        f.write("/* 영상실 · 대청 영상 선반 목록 — tools/find_videos.py 가 만든다(손으로 고치지 말 것). ok = 퍼가기 확인됨 */\n")
        f.write("window.BJ_VIDEOS = " + json.dumps(data, ensure_ascii=False, separators=(",", ":")) + ";\n")
    print("videos_data.js —", sum(len(g["items"]) for g in groups), "편 (강의", sum(len(g["items"]) for g in groups if g.get("lecture")), "편)")


if __name__ == "__main__":
    main()
