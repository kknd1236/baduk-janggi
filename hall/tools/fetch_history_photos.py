#!/usr/bin/env python3
"""「그 시절」 지면(history.html) 사진 — 위키미디어 공용에서 받아 photos/ 에 두고 출처를 history_photos.js 로

  PYTHONIOENCODING=utf-8 python docs/hall/tools/fetch_history_photos.py

사진마다 공용의 작가(Artist) · 라이선스(LicenseShortName)를 API 로 읽어 그대로 적는다(손으로 적지 않음).
그림은 폭 960px 미리보기(원본이 작으면 원본)로 받는다. 이미 받은 파일은 다시 받지 않는다(출처만 다시 읽음).
2026-11-28 사용자 허락: 12장, 약 2MB 이하.
"""
import json
import os
import re
import time
import urllib.error
import urllib.parse
import urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
IMG = os.path.join(HERE, "..", "photos")
OUT = os.path.join(HERE, "..", "history_photos.js")
H = {"User-Agent": "baduk-hall-doc/1.0 (education docs)"}

PHOTOS = {
    "shusaku.jpg": "Honinbo Shusaku.jpg",
    "goseigen-kitani.jpg": "Go Seigen and Kitani Minoru.jpg",
    "shusai.jpg": "Honinbo Shusai.jpg",
    "kamakura-jubango.png": "Kamakura - juban-go.png",
    "cho-chikun.jpg": "Cho Chikun at World Go Festival20190630.jpg",
    "ing1989-final.jpg": "Nie Weiping vs Cho Hunhyun.jpg",
    "cho-hunhyun.jpg": "Cho Hunhyun.jpg",
    "lee-changho.jpg": "Changho-Dinerchtein.jpg",
    "lee-sedol-2016.jpg": "Lee Se-Dol - 2016 (cropped).jpg",
    "ke-jie.png": "Ke Jie (柯洁) 2019 (cropped).png",
    "janggi-park.jpg": "Korean.leisure-Janggi-01.jpg",
    "janggi-game.jpg": "Janggi game.jpg",
}


def get(url, data=False):
    for i in range(6):
        try:
            r = urllib.request.urlopen(urllib.request.Request(url, headers=H), timeout=60)
            return r.read() if data else json.load(r)
        except urllib.error.HTTPError as e:
            if e.code == 429:
                time.sleep(8 * (i + 1))
                continue
            raise


def main():
    os.makedirs(IMG, exist_ok=True)
    out = {}
    for local, title in PHOTOS.items():
        r = get("https://commons.wikimedia.org/w/api.php?format=json&action=query&prop=imageinfo&iiprop=url|size|extmetadata&iiurlwidth=960&titles="
                + urllib.parse.quote("File:" + title))
        page = list(r["query"]["pages"].values())[0]
        if "imageinfo" not in page:
            print("  없음", title)
            continue
        ii = page["imageinfo"][0]
        m = ii["extmetadata"]
        art = re.sub(r"\s+", " ", re.sub(r"<[^>]+>", "", m.get("Artist", {}).get("value", ""))).strip() or "작가 미상"
        if art == "Unknown authorUnknown author":
            art = "Unknown author"
        lic = m.get("LicenseShortName", {}).get("value", "")
        dst = os.path.join(IMG, local)
        if not os.path.exists(dst):
            src = ii.get("thumburl") if ii.get("width", 0) > 960 else ii["url"]
            open(dst, "wb").write(get(src, data=True))
            time.sleep(2)
        out[local] = {"file": title, "artist": art, "license": lic,
                      "page": "https://commons.wikimedia.org/wiki/File:" + urllib.parse.quote(title.replace(" ", "_"))}
        print(f"  {local:24} {os.path.getsize(dst):>8} {lic:14} {art}")
    with open(OUT, "w", encoding="utf-8") as f:
        f.write("/* tools/fetch_history_photos.py 가 만든 파일 — 「그 시절」 사진의 위키미디어 공용 출처 */\nwindow.HISTORY_PHOTOS = ")
        f.write(json.dumps(out, ensure_ascii=False, indent=1))
        f.write(";\n")


if __name__ == "__main__":
    main()
