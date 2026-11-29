#!/usr/bin/env python3
"""「그 시절」 지면(history.html) 사진 — 위키미디어 공용에서 받아 photos/ 에 두고 출처를 history_photos.js 로

  PYTHONIOENCODING=utf-8 python docs/hall/tools/fetch_history_photos.py

사진마다 공용의 작가(Artist) · 라이선스(LicenseShortName)를 API 로 읽어 그대로 적는다(손으로 적지 않음).
그림은 폭 960px 미리보기(원본이 작으면 원본)로 받는다. 이미 받은 파일은 다시 받지 않는다(출처만 다시 읽음).
2026-11-28 사용자 허락: 12장, 약 2MB 이하.
2026-11-28 두 번째 허락: 36장 더(바둑 25 · 장기 11), 960px 판 약 7.6MB — 받은 뒤 폭 720px JPEG 로 줄임(새 사진만, Pillow).
2026-11-29 네 번째 허락: 11장(서울 1945 · 옛 동아일보 사옥 · KBS · 커제 · 조훈현 · 시애틀 바둑 센터 · 기보 그림 3 · 서울 장기 2024 · 하얼빈), 약 1.9MB → 720px JPEG.
2026-11-28 세 번째 허락: 5장(Chang Hao · Kitani 1955 · Segoe · Kawabata 1938 · 조치훈–고바야시 1986 기보 그림), 800px 판 약 1.5MB → 720px JPEG.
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
    # ── 두 번째 묶음(지면 여러 호) ──
    "dosaku.jpg": "Honinbo Dosaku.png",
    "kiyonaga-go-1781.jpg": "Go LCCN2009615541.jpg",
    "kuniyoshi-guanyu-1853.jpg": "Utagawa Kuniyoshi print-Guan Yu-bone scraping operation-LOC.png",
    "shusai-shuei-karigane.jpg": "Honinbo Shusai, Honinbo Shuei, Karigane Junichi.jpg",
    "hashimoto-1950.jpg": "19500519 HashimotoUtaro-Honninnboukeishousiki.jpg",
    "hashimoto-1955.jpg": "Hashimoto-Utaro-1.jpg",
    "sakata-1955.jpg": "Sakata-Eio-1.jpg",
    "iwamoto-1954.jpg": "Iwamoto Kaoru.jpg",
    "takagawa-1952.jpg": "Kaku Takagawa 520821 Scan10011-1.JPG",
    "sakata-1961.jpg": "Eio Sakata.jpg",
    "goseigen-rinkaiho.jpg": "Go Seigen teaching to a young Rin Kaiho.jpg",
    "seoul-1904.jpg": "Korea-History-Goban Game in Seoul Korea 1904 (LOC).jpg",
    "sinan-stones.jpg": "Stone Pieces for Baduk (Board Game) (17173187033).jpg",
    "kisan-game.jpg": "Koreangame.jpg",
    "seo-bongsoo.jpg": "Seo bongsoo.jpg",
    "yoo-changhyuk.jpg": "Yoo Changhyuk cropped.jpg",
    "lee-changho-2007.jpg": "Lee ChangHo.JPG",
    "lee-sedol-2012.jpg": "Lee Se-dol 2012.jpg",
    "park-junghwan.jpg": "(청주MBC뉴스) 청남대 바둑전쟁 박정환 9단 웃다.jpg",
    "fan-hui.jpg": "FanHui.jpg",
    "alphago-logo.svg": "Alphago logo Original.svg",
    "alphago-rack.jpg": "AlphaGo computer rack.jpg",
    "nie-weiping-2023.jpg": "Nie Weiping 2023.jpg",
    "gu-li-2024.jpg": "Gu Li 2024.jpg",
    "kobayashi-kato-1986.png": "Go game Kobayashi-Kato.png",
    "hwang-munsu.jpg": "황문수九단.JPG",
    "janggi-korea-1910s.jpg": "Playing chess, Korea, (s.d.) (Taylor box21num24).jpg",
    "janggi-1898-a.jpg": "Chess and playing cards (1898) (14598119248).jpg",
    "janggi-1898-b.jpg": "Chess and playing cards (1898) (14598051340).jpg",
    "janggi-tapgol.jpg": "Janggi near Tapgol Park, Seoul.jpg",
    "janggi-jongmyo.jpg": "Janggi players in park.JPG",
    "janggi-seoul-2006.jpg": "Janggi-seoul.jpg",
    "janggi-seoul-2024.jpg": "20240601 144028 People playing Janggi, Seoul 05.jpg",
    "janggi-pieces.jpg": "Janggipieces.jpg",
    "janggi-board.jpg": "Janggi board.jpg",
    "janggi-ansan.jpg": "Ansan Cultural Center 61.JPG",
    # ── 세 번째 묶음(2026-11-28 사용자 허락: 5장, 800px 판 약 1.5MB) ──
    "chang-hao-2019.jpg": "Chang Hao 20190630.jpg",
    "kitani-1955.jpg": "Kitani Minoru 1955.jpg",
    "segoe-1956.jpg": "Segoe Kensaku.jpg",
    "kawabata-1938.jpg": "Yasunari Kawabata 1938.jpg",
    "cho-kobayashi-1986.jpg": "Cho-Kobayashi-19860312-13-1-50.jpg",
    # ── 네 번째 묶음(2026-11-29 사용자 허락: 11장, 약 1.9MB) ──
    "seoul-1945.jpg": "Seoul on Independence Day in 1945.jpg",
    "donga-old-building.jpg": "Ilmin Museum of Art building.JPG",
    "kbs-hq.jpg": "Korea Broadcasting System (KBS) 한국방송공사 (5481447848).jpg",
    "ke-jie-2019.jpg": "Ke Jie (柯洁) 2019.png",
    "cho-hunhyun-small.jpg": "Chohunhyun1.jpg",
    "seattle-go-center.jpg": "Seattle Go Center 13 MAR 2007.jpg",
    "iwamoto-goseigen-1952.jpg": "Iwamoto Kaoru vs Go Seigen - décembre 1952 - coups 1 à 37.png",
    "leesedol-78-screen.jpg": "Lee-sedol-alphago-divine-move.jpg",
    "guli-leesedol-2012.jpg": "Gu Li vs Lee Sedol - 5 novembre 2012 - coups 159 à 164.png",
    "janggi-seoul-2024b.jpg": "20240601 144028 People playing Janggi, Seoul 06.jpg",
    "harbin-2009.jpg": "Snow sculpture Harbin 2009.jpg",
}
FIRST = 12  # 앞의 12장은 받은 그대로 둔다


def shrink(path):
    """새 사진은 폭 720px JPEG(품질 82)로 — 파일 이름이 .jpg 이면 PNG 원본도 JPEG 로 바꿔 저장"""
    if not path.endswith(".jpg"):
        return
    from PIL import Image
    im = Image.open(path)
    im.load()
    if im.mode not in ("RGB", "L"):
        bg = Image.new("RGB", im.size, (255, 255, 255))
        bg.paste(im.convert("RGBA"), mask=im.convert("RGBA").split()[-1])
        im = bg
    if im.width > 720:
        im = im.resize((720, round(im.height * 720 / im.width)), Image.LANCZOS)
    im.save(path, "JPEG", quality=82, optimize=True)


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
        except urllib.error.URLError:
            time.sleep(8 * (i + 1))


def main():
    os.makedirs(IMG, exist_ok=True)
    out = {}
    for local, title in PHOTOS.items():
        r = get("https://commons.wikimedia.org/w/api.php?format=json&action=query&prop=imageinfo&iiprop=url|size|extmetadata&iiurlwidth=800&titles="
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
            src = ii.get("thumburl") if ii.get("width", 0) > 800 else ii["url"]
            open(dst, "wb").write(get(src, data=True))
            if list(PHOTOS).index(local) >= FIRST:
                shrink(dst)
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
