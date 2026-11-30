# 교재 그림용 패 축소본 만들기: hall/cards/*.svg · hall/hwatu/*.svg → tools/thumbs/*.webp
#   python make_thumbs.py        (윈도의 Edge 머리 없는 모드로 한 장에 그려 찍고 PIL 로 자름)
# 까닭: 교재 그림(.svg, <img> 로 열림)은 바깥 파일을 못 읽어 패 도안을 그림 안에 담아야 하는데,
#       도안 SVG 를 그대로 담으면 그림 42개가 26MB 가 됨. 축소본(WebP)이면 몇 MB.
# 도안이 바뀌면 이것 → node make_figs.js 순서로 다시.
import os, glob, subprocess, tempfile, pathlib
from PIL import Image

HERE = pathlib.Path(__file__).resolve().parent
HALL = HERE.parent.parent / "hall"
OUT = HERE / "thumbs"
OUT.mkdir(exist_ok=True)
EDGE = next((p for p in [r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe", r"C:\Program Files\Microsoft\Edge\Application\msedge.exe",
                         r"C:\Program Files\Google\Chrome\Application\chrome.exe"] if os.path.exists(p)), None)
SETS = [("cards", 150, 225), ("hwatu", 120, 192)]   # 폭 · 높이(px) — 교재 그림의 패 크기의 약 3배
COLS = 12

for folder, w, h in SETS:
    files = sorted(glob.glob(str(HALL / folder / "*.svg")))
    if not files:
        print(folder, "도안 없음 — 건너뜀"); continue
    rows = (len(files) + COLS - 1) // COLS
    W, H = COLS * w, rows * h
    html = "<html><body style='margin:0;background:transparent'>" + "".join(
        f"<img src='{pathlib.Path(f).as_uri()}' style='position:absolute;left:{(i % COLS) * w}px;top:{(i // COLS) * h}px;width:{w}px;height:{h}px'>"
        for i, f in enumerate(files)) + "</body></html>"
    tmp = pathlib.Path(tempfile.mkdtemp())
    (tmp / "p.html").write_text(html, encoding="utf-8")
    shot = tmp / "shot.png"
    subprocess.run([EDGE, "--headless=new", "--disable-gpu", "--hide-scrollbars", "--allow-file-access-from-files",
                    "--default-background-color=00000000", f"--window-size={W},{H}", "--force-device-scale-factor=1",
                    "--virtual-time-budget=8000", f"--user-data-dir={tmp / 'ud'}", f"--screenshot={shot}", (tmp / "p.html").as_uri()],
                   check=True, capture_output=True, timeout=120)
    im = Image.open(shot).convert("RGBA")
    for i, f in enumerate(files):
        x, y = (i % COLS) * w, (i // COLS) * h
        im.crop((x, y, x + w, y + h)).save(OUT / f"{folder}-{pathlib.Path(f).stem}.webp", "WEBP", quality=82, method=6)
    print(folder, len(files), "장 →", OUT)
