#!/usr/bin/env python3
"""장기 영상 목록 — 퍼가기(embed)가 되는지 확인해 docs/hall/janggi_videos.js 로 쓴다(2026-11-28).

  python -X utf8 docs/janggi/tools/find_janggi_videos.py

· 확인은 바둑 영상 목록과 같은 함수(docs/hall/tools/find_videos.py · find_bgm.py)를 쓴다:
  영상(v) = oEmbed 200 + playableInEmbed, 재생목록(p) = 그 안에서 퍼가기 되는 첫 영상(v0), 채널(ch) = 「올린 영상」 재생목록 또는 퍼가기 되는 대표 영상.
· 후보는 웹 검색(2026-11-28)으로 고른 장기 강좌 · 대국 영상. 제목 · 올린 이는 oEmbed 에서 다시 읽는다.
· ok: false 는 화면에서 「유튜브에서 보기」만 남긴다. 영상실에 잇는 일은 화면 세션 몫 — 이 파일은 자료만 만든다.
표준 라이브러리만 쓴다.
"""
import json
import os
import sys
import time
import urllib.parse

HERE = os.path.dirname(os.path.abspath(__file__))
HALL = os.path.abspath(os.path.join(HERE, "..", "..", "hall"))
sys.path.insert(0, os.path.join(HALL, "tools"))
import find_bgm as fb  # noqa: E402
import find_videos as fv  # noqa: E402

OUT = os.path.join(HALL, "janggi_videos.js")

GROUPS = [
    ("learn", "장기 첫걸음", "學", "말 가는 법과 규칙부터 — 교재 01 · 02장과 같이 보기 좋은 영상", [
        {"v": "8sKgEp5YNd4", "t": "장기 두는 법, 규칙"},
        {"v": "RVVYOlqgvmA", "t": "장기기초 — 기물 움직이는 방법과 점수"},
        {"v": "t8Y0wC2ZK0I", "t": "장기 게임의 기본 규칙"},
        {"v": "VQDkix_6YcI", "t": "[탑골TV] 상상교실: 장기의 정석 3강"}]),
    ("skill", "실력 쌓기", "術", "포진 · 수읽기 — 교재 03 · 04장 다음에", [
        {"v": "s5Va_xjqF6A", "t": "장기기초 — 초반에 포진하는 법"},
        {"v": "-ldN6p_jQJE", "t": "초반포진을 마스터하면 장기 두기가 쉬워집니다"},
        {"v": "6DyX_xL0bjk", "t": "포진의 중요성"},
        {"v": "mgGyUWoB7w8", "t": "포진 10가지 유형"},
        {"v": "ioE59L4WlyQ", "t": "수읽기 순서"}]),
    ("myo", "묘수 · 박보", "妙", "짧은 외통 묘수 영상 — 박보 방 · 교재 05장과 같이", [
        {"v": "sX8uu1SLUFg", "t": "차마의 묘수순으로 외통수 만들기 — 박보장기"},
        {"v": "iB39e1m94UY", "t": "상장으로 이기는 쉬운 3수 외통수"},
        {"v": "4BzUo9NOujs", "t": "마장으로 외통 만드는 깔끔한 외통수"},
        {"v": "QLFk2LOWq3g", "t": "차장포장 양수겸장 외통수"},
        {"v": "0W_QOvW6brQ", "t": "세 수에 이기는 묘수"}]),
    ("games", "대국 보기", "局", "프로 · 어린이 · 아마추어 대국 — 교재 07장 「대국 따라 하기」와 같이", [
        {"v": "Y3iyJ57f4qw", "t": "6회 오픈장기 최강전 결승 1경기 — 김동학 vs 박영완"},
        {"v": "B68h04qUkRo", "t": "6회 오픈장기 최강전 결승 2경기 — 박영완 vs 김동학"},
        {"v": "LW1Xaht-JiE", "t": "3회 K-장기챔피언십 결승 5경기 — 임대빈 vs 김동학"},
        {"v": "a3WOcuszltQ", "t": "제1회 어린이 장기왕전 — 이벤트 대국"},
        {"v": "VUs9pp0nllA", "t": "전주시장배 아마 장기왕전 4강"}]),
    ("channels", "장기 채널", "將", "채널을 고르면 그 채널이 올린 영상을 최근 것부터 틉니다", [
        {"ch": "https://www.youtube.com/channel/UCGv9Ymv7jQ9uh_PvxgseJfQ", "t": "김경중 명인 장기", "by": "KBS 장기왕전 여러 번 우승한 김경중 명인"},
        {"ch": "https://www.youtube.com/channel/UCaVNsdlmlipJlRL-Kdibx9Q", "t": "김철장기", "by": "2014 추석 KBS 장기왕전 우승 김철"}]),
    # 웹 검색 · 유튜브 검색으로 찾았으나 퍼가기가 막혀 뺀 것(2026-11-28): 우창균 채널 영상들(p7mYEzuGDV0 · rBcPS7q9C_s · 5nJ9-np4koU · bv-7kO8391Q), BrainTV 브레인 아카데미 재생목록
]


def oembed(url):
    try:
        return json.loads(fb.get("https://www.youtube.com/oembed?format=json&url=" + urllib.parse.quote(url, safe="")))
    except Exception:
        return {}


def main():
    try:
        sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    except Exception:
        pass
    groups = []
    for key, name, kanji, about, items in GROUPS:
        out = []
        for it in items:
            r = fv.check(it)
            if "ch" not in it:
                meta = oembed(r["url"])
                if meta.get("title"):
                    r["t"] = meta["title"]
                r["by"] = it.get("by") or meta.get("author_name", "")
            print(("○" if r.get("ok") else "×"), key, r.get("v") or r.get("p") or r.get("ch"), r["t"][:40], r.get("by", ""))
            out.append(r)
            time.sleep(.3)
        groups.append({"key": key, "name": name, "kanji": kanji, "about": about, "items": out})
    data = {"made": time.strftime("%Y-%m-%d"), "groups": groups}
    with open(OUT, "w", encoding="utf-8") as f:
        f.write("/* 장기 영상 목록 — docs/janggi/tools/find_janggi_videos.py 가 만든다(손으로 고치지 말 것). ok = 퍼가기 확인됨.\n"
                "   모양은 바둑 영상 목록(videos_data.js 의 BJ_VIDEOS)과 같다. */\nwindow.JANGGI_VIDEOS = ")
        json.dump(data, f, ensure_ascii=False)
        f.write(";\n")
    print("→", OUT, sum(len(g["items"]) for g in groups), "개,", sum(1 for g in groups for i in g["items"] if i.get("ok")), "개 퍼가기 됨")


if __name__ == "__main__":
    main()
