#!/usr/bin/env python3
"""기보 서고에 더하는 판 — Andries Brouwer 공개 기보 모음에서 SGF 를 받아 hall/library_sgf/ 에 둔다(수순 그대로).

  PYTHONIOENCODING=utf-8 python docs/hall/tools/fetch_library_sgf.py
  그다음 build_library.py (--katago) 로 library_data.js 를 다시 묶는다.

모음은 「기보는 퍼블릭 도메인」이라고 밝힌다(https://homepages.cwi.nl/~aeb/go/games/).
2026-11-28 사용자 허락: 22판, 약 40KB. 이미 받은 파일은 다시 받지 않는다.
판 크기가 없으면 SZ[19] 를 더한다(07장 SGF 와 같은 방식).
"""
import os
import re
import time
import urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "..", "library_sgf")
AEB = "https://homepages.cwi.nl/~aeb/go/games/games/"
H = {"User-Agent": "baduk-hall-doc/1.0 (education docs)"}

# 파일 이름(id) → 모음 안 경로. 이름 앞부분이 build_library.py 의 묶음(GROUPS)을 정한다.
FILES = {
    "castle_shusaku_1849": "Shusaku/245.sgf", "castle_shusaku_1850": "Shusaku/269.sgf", "castle_shusaku_1852": "Shusaku/324.sgf",
    "castle_dosaku_1667": "Dosaku/022.sgf", "castle_dosaku_1668": "Dosaku/035.sgf",
    "kamakura_1939_1": "Go_Seigen/1939-09-28.sgf", "kamakura_1939_2": "Go_Seigen/1939-12-26.sgf",
    "kamakura_1940": "Go_Seigen/1940-03-15.sgf", "kamakura_1941_10": "Go_Seigen/1941-06-04.sgf",
    "cjsupergo1985_nie_kobayashi": "CJSuperGo/CJSG-01-13.sgf", "cjsupergo1985_nie_kato": "CJSuperGo/CJSG-01-14.sgf",
    "cjsupergo1985_nie_fujisawa": "CJSuperGo/CJSG-01-15.sgf",
    "fujitsu2011_park": "Fujitsu/24/31.sgf",
    "mlily2016_ke_lee_1": "Mlily/02/F1.sgf", "mlily2016_ke_lee_2": "Mlily/02/F2.sgf", "mlily2016_ke_lee_3": "Mlily/02/F3.sgf",
    "mlily2016_ke_lee_4": "Mlily/02/F4.sgf", "mlily2016_ke_lee_5": "Mlily/02/F5.sgf",
    "master2017_park_1": "AlphaGo/NewYear2017/T15.sgf", "master2017_ke_1": "AlphaGo/NewYear2017/T18.sgf",
    "master2017_park_2": "AlphaGo/NewYear2017/T20.sgf", "master2017_park_3": "AlphaGo/NewYear2017/T24.sgf",
    # 2026-11-28 사용자 허락(그 시절 지면 요청): 15판, 약 30KB — 서봉수 · 유창혁 · 이세돌 · 신진서 · 조훈현
    "fujitsu1993_yoo_cho": "Fujitsu/06/23.sgf", "fujitsu2002_lee_yoo": "Fujitsu/15/23.sgf",
    "lg2020_shin_park_1": "LG/24/F1.sgf", "lg2020_shin_park_2": "LG/24/F2.sgf",
    "samsung2003_cho_wang_1": "Samsung/07/F1.sgf", "samsung2003_cho_wang_2": "Samsung/07/F2.sgf",
}
FILES.update({"ing1993_seo_otake_%d" % (i + 1): "Ing/02/%d.sgf" % (27 + i) for i in range(5)})
FILES.update({"ing1996_yoo_yoda_%d" % (i + 1): "Ing/03/%d.sgf" % (27 + i) for i in range(4)})


def main():
    os.makedirs(OUT, exist_ok=True)
    total = 0
    for gid, path in FILES.items():
        dst = os.path.join(OUT, gid + ".sgf")
        if not os.path.exists(dst):
            url = AEB + path
            try:
                raw = urllib.request.urlopen(urllib.request.Request(url, headers=H), timeout=40).read()
            except Exception as e:
                print("  못 받음", gid, url, e)
                continue
            t = raw.decode("utf-8", errors="replace").replace("\r", "")
            if "SZ[" not in t:
                t = t.replace("(;", "(;GM[1]FF[4]SZ[19]", 1)
            open(dst, "w", encoding="utf-8").write(t)
            time.sleep(1)
        n = len(re.findall(r";\s*[BW]\[", open(dst, encoding="utf-8").read()))
        total += os.path.getsize(dst)
        print(f"  {gid:30} {n:4}수  {os.path.getsize(dst):6}B  ← {path}")
    print("모두", len(FILES), "판,", total, "바이트")


if __name__ == "__main__":
    main()
