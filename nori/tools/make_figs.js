// 놀이판 교재 그림(docs/nori/<장>/img/*.svg) 만들기.  node make_figs.js
// 패 그림은 놀이와 같은 hall/cards.js · hall/hwatu.js 의 SVG(또는 그것이 가리키는 도안 파일)를 그림 안에 담는다
// (<img> 로 여는 SVG 는 바깥 파일을 못 읽음). 패 그림이 바뀌면 이 스크립트만 다시 돌리면 된다.
const fs = require("fs");
const path = require("path");
const { HALL, Cards, Hwatu } = require("./load.js");
const ROOT = process.argv[2] || path.join(__dirname, "..");   // 인자: 다른 곳에 시험으로 만들 때

const FONT = "'Gowun Batang','Batang','AppleMyungjo',serif";
const INK = "#2b2118", RED = "#a8281f", GOLD = "#a5813a", PAPER = "#f4ecd8", FELT = "#1f4d3a", BLANKET = "#56633f", WHITE = "#fbf6e9";

// 패 SVG 를 그림 안에 넣기. 패 SVG 가 바깥 파일(cards/SA.svg 등)을 가리키면: 파일이 있으면 <symbol> 로 한 번만 담아 다시 쓰고,
// 아직 없으면 글자 패(나중에 이 스크립트를 다시 돌리면 바뀜).
const MIME = { ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg", ".webp": "image/webp" };
let symbols = new Map();
const missing = new Set(), bigSrc = new Set();
const letter = (label, color, x, y, w, h) => `<svg x="${x}" y="${y}" width="${w}" height="${h}" viewBox="0 0 100 140" preserveAspectRatio="none"><rect x="1" y="1" width="98" height="138" rx="9" fill="#fbf6e9" stroke="#8a7a58" stroke-width="2"/><text x="50" y="84" font-size="${label.length > 2 ? 34 : 46}" font-weight="bold" text-anchor="middle" fill="${color}">${label}</text></svg>`;
function nest(svg, x, y, w, h, label, color) {
  const m = svg.match(/<image href="(?!data:)([^"]+)"([^>]*)\/>/);
  const place = (t) => t.replace(/<svg /, `<svg x="${x}" y="${y}" width="${w}" height="${h}" `);
  if (!m) return place(svg);
  const p = path.join(HALL, m[1]);
  if (!fs.existsSync(p)) { missing.add(m[1]); return letter(label, color, x, y, w, h); }
  const id = "p-" + m[1].replace(/\W/g, "-");
  // 축소본(make_thumbs.py 가 만든 thumbs/<폴더>-<이름>.webp)이 있으면 그것을 — 도안 SVG 를 그대로 담으면 너무 큼
  const thumb = path.join(__dirname, "thumbs", m[1].replace(/\.svg$/, ".webp").replace("/", "-"));
  const src = fs.existsSync(thumb) && fs.statSync(thumb).mtimeMs >= fs.statSync(p).mtimeMs ? thumb : (bigSrc.add(m[1]), p);
  if (!symbols.has(id)) symbols.set(id, `<image id="${id}"${m[2]} href="data:${MIME[path.extname(src).toLowerCase()]};base64,${fs.readFileSync(src).toString("base64")}"/>`);
  return place(svg.replace(m[0], `<use href="#${id}"/>`));
}

/* ── 서양 카드: 'SA' 'H10' 'DK' · '??' 뒷면 ── */
const RANK = { A: 1, J: 11, Q: 12, K: 13 };
const SUIT = { S: "♠", H: "♥", D: "♦", C: "♣" };
const cardOf = (t) => (t === "??" ? null : { s: t[0], r: RANK[t.slice(1)] || +t.slice(1) });
// 작은 패는 도안의 귀퉁이 글자가 안 읽혀서, 놀이 화면(.ncard-idx)처럼 왼쪽 위에 큰 글자 · 무늬를 덧그림
const corner = (t, x, y, w) => {
  if (t === "??" || w >= 70) return "";
  const col = "HD".includes(t[0]) ? RED : INK, r = t.slice(1), k = w / 56;
  return `<rect x="${x + 1.5 * k}" y="${y + 2 * k}" width="${(r === "10" ? 24 : 19) * k}" height="${33 * k}" rx="${3 * k}" fill="#fbf6e9" opacity=".94"/>` +
    `<text x="${x + (r === "10" ? 13.5 : 11) * k}" y="${y + 17 * k}" font-family="Georgia,serif" font-weight="bold" font-size="${(r === "10" ? 14 : 16) * k}" text-anchor="middle" fill="${col}">${r}</text>` +
    `<text x="${x + (r === "10" ? 13.5 : 11) * k}" y="${y + 31 * k}" font-size="${14 * k}" text-anchor="middle" fill="${col}">${SUIT[t[0]]}</text>`;
};
const card = (t, x, y, w = 56) => nest(Cards.svg(cardOf(t)), x, y, w, Math.round(w * 1.4), t === "??" ? "▩" : SUIT[t[0]] + t.slice(1), "HD".includes(t[0]) ? "#a8281f" : "#2b2118") + corner(t, x, y + (Math.round(w * 1.4) - w * 1.5 * (Math.round(w * 1.4) / (w * 1.5) < 1 ? 1 : 0)) * 0, w);
/* ── 화투: 'm01g' · '??' 뒷면 ── */
const hwa = (id, x, y, w = 40) => { const c = id === "??" ? null : Hwatu.byId(id); return nest(Hwatu.svg(c), x, y, w, Math.round(w * 1.6), c ? c.month + "월" : "▩", "#2b2118"); };

const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;");
const text = (x, y, s, o = {}) => `<text x="${x}" y="${y}" font-size="${o.size || 18}" fill="${o.fill || INK}" text-anchor="${o.anchor || "middle"}"${o.bold ? ' font-weight="bold"' : ""}>${esc(s)}</text>`;
const rect = (x, y, w, h, o = {}) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${o.r ?? 8}" fill="${o.fill || "none"}" stroke="${o.stroke || "none"}" stroke-width="${o.sw || 1.5}"${o.dash ? ' stroke-dasharray="6 4"' : ""}/>`;
const line = (x1, y1, x2, y2, o = {}) => `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${o.stroke || INK}" stroke-width="${o.sw || 2}"/>`;
const arrow = (x1, y1, x2, y2, o = {}) => {
  const a = Math.atan2(y2 - y1, x2 - x1), p = (d) => `${(x2 - 10 * Math.cos(a + d)).toFixed(1)},${(y2 - 10 * Math.sin(a + d)).toFixed(1)}`;
  return line(x1, y1, x2, y2, o) + `<polygon points="${x2},${y2} ${p(0.4)} ${p(-0.4)}" fill="${o.stroke || INK}"/>`;
};
const W = 480;
let count = 0;
function save(rel, h, body, alt, w = W) {
  const p = path.join(ROOT, rel);
  fs.mkdirSync(path.dirname(p), { recursive: true });
  fs.writeFileSync(p, `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" font-family="${FONT}" role="img" aria-label="${esc(alt)}">` +
    "<defs>" + [...symbols].filter(([id]) => body.includes(`href="#${id}"`)).map(([, v]) => v).join("") + "</defs>" +
    `<rect width="${w}" height="${h}" rx="10" fill="${PAPER}"/>` + body + "</svg>\n");
  count++;
}

// 가로로 늘어놓은 패 + 아래 설명. items: 패 문자열 목록
const cardsRow = (list, x, y, w, gap = 6) => list.map((t, i) => card(t, x + i * (w + gap), y, w)).join("");
const hwaRow = (list, x, y, w, gap = 4) => list.map((t, i) => hwa(t, x + i * (w + gap), y, w)).join("");
const rowW = (n, w, gap) => n * w + (n - 1) * gap;
const center = (n, w, gap, total = W) => (total - rowW(n, w, gap)) / 2;

// 위에서 아래로 가는 순서도. steps: [제목, 설명?]
function flow(rel, steps, alt) {
  let y = 14, body = "";
  steps.forEach(([title, sub], i) => {
    const h = sub ? 62 : 42;
    body += rect(30, y, W - 60, h, { fill: WHITE, stroke: GOLD, sw: 2 }) + text(W / 2, y + 27, title, { size: 19, bold: true });
    if (sub) body += text(W / 2, y + 50, sub, { size: 16, fill: "#5a4a36" });
    y += h;
    if (i < steps.length - 1) { body += arrow(W / 2, y + 3, W / 2, y + 25); y += 28; }
  });
  save(rel, y + 14, body, alt);
}
// 줄마다 「이름 · 패 · 한마디」 — 족보표
function ladder(rel, rows, draw, cw, ch, alt, nameW = 150) {
  let y = 10, body = "";
  rows.forEach(([name, list, note], i) => {
    const h = ch + 16;
    body += rect(8, y, W - 16, h, { fill: i % 2 ? "#ece2c8" : WHITE, r: 6 });
    body += text(18, y + h / 2 - (note ? 4 : -6), name, { anchor: "start", size: 18, bold: true });
    if (note) body += text(18, y + h / 2 + 18, note, { anchor: "start", size: 14, fill: "#6a5942" });
    body += draw(list, nameW + 12, y + 8, cw);
    y += h + 4;
  });
  save(rel, y + 6, body, alt);
}
// 놀이판 자리: 펠트/담요 위 상자들
const table = (h, fill) => rect(10, 10, W - 20, h - 20, { fill, r: 40, stroke: "#4a2418", sw: 6 });
const seat = (x, y, w, h, title, sub, o = {}) => rect(x, y, w, h, { fill: o.fill || WHITE, stroke: o.stroke || GOLD, sw: 2 }) +
  text(x + w / 2, y + (sub ? h / 2 - 4 : h / 2 + 6), title, { size: o.size || 18, bold: true }) + (sub ? text(x + w / 2, y + h / 2 + 18, sub, { size: 14, fill: "#5a4a36" }) : "");
const lt = (x, y, s, o = {}) => text(x, y, s, { fill: WHITE, ...o });   // 어두운 바닥 위 글

/* ════════ 서양 카드 기초 ════════ */
{
  let b = "";
  [["S", "스페이드", "♠"], ["H", "하트", "♥"], ["D", "다이아", "♦"], ["C", "클로버", "♣"]].forEach(([s, n], i) => {
    const x = 24 + i * 112;
    b += card(s + "A", x, 14, 96) + text(x + 48, 172, n, { bold: true }) + text(x + 48, 192, s === "H" || s === "D" ? "빨강" : "검정", { size: 15, fill: s === "H" || s === "D" ? RED : INK });
  });
  save("cards-basics/img/suits.svg", 206, b, "무늬 넷: 스페이드, 하트, 다이아, 클로버");
  const ranks = ["A", "2", "3", "4", "5", "6", "7", "8", "9", "10", "J", "Q", "K"];
  b = ranks.slice(0, 7).map((r, i) => card("H" + r, 10 + i * 67, 12, 60)).join("") + ranks.slice(7).map((r, i) => card("H" + r, 44 + i * 67, 106, 60)).join("");
  b += text(W / 2, 212, "A → 2 → 3 … 10 → J → Q → K (한 무늬 13장)", { size: 17 });
  save("cards-basics/img/ranks.svg", 228, b, "하트 한 무늬 열세 장: A, 2부터 10, J, Q, K");
  b = ["SJ", "HQ", "CK", "DA"].map((t, i) => card(t, 24 + i * 112, 12, 96)).join("") +
    ["J 잭", "Q 퀸", "K 킹", "A 에이스"].map((t, i) => text(72 + i * 112, 172, t, { bold: true })).join("") +
    ["젊은 기사", "왕비", "임금", "1 (또는 맨 위)"].map((t, i) => text(72 + i * 112, 194, t, { size: 15, fill: "#5a4a36" })).join("");
  save("cards-basics/img/faces.svg", 208, b, "그림 카드 J Q K 와 에이스 A");
  b = "";
  ["S", "H", "D", "C"].forEach((s, row) => ranks.forEach((r, i) => (b += card(s + r, 8 + i * 36, 10 + row * 50, 33))));
  b += text(W / 2, 228, "4무늬 × 13장 = 52장 (한 벌)", { size: 18, bold: true });
  save("cards-basics/img/deck52.svg", 244, b, "한 벌 52장");
}

/* ════════ 화투 기초 ════════ */
{
  for (const [file, from] of [["months-1.svg", 1], ["months-2.svg", 7]]) {
    let b = "";
    for (let m = from; m < from + 6; m++) {
      const y = 10 + (m - from) * 98;
      const list = Hwatu.CARDS.filter((c) => c.month === m).map((c) => c.id);
      b += rect(8, y, W - 16, 92, { fill: (m - from) % 2 ? "#ece2c8" : WHITE });
      b += text(56, y + 42, m + "월", { size: 22, bold: true }) + text(56, y + 70, Hwatu.MONTHS[m], { size: 17 });
      list.forEach((id, i) => {
        const x = 112 + i * 90, c = Hwatu.byId(id);
        b += hwa(id, x, y + 6, 40) + text(x + 60, y + 56, c.bi ? "비광" : c.ssangpi ? "쌍피" : c.typeName, { size: 15 });
      });
    }
    save("hwatu-basics/img/" + file, 10 + 6 * 98 + 4, b, from + "월부터 " + (from + 5) + "월까지 화투 패");
  }
  const kinds = [
    ["광 5장", ["m01g", "m03g", "m08g", "m11g", "m12g"], "붉은 동그라미 光"],
    ["열끗 9장", ["m02y", "m04y", "m05y", "m06y", "m07y"], "동물 · 물건"],
    ["", ["m08y", "m09y", "m10y", "m12y"], ""],
    ["띠 10장", ["m01t", "m02t", "m03t", "m04t", "m05t"], "긴 띠 한 줄"],
    ["", ["m06t", "m07t", "m09t", "m10t", "m12t"], ""],
    ["피", ["m01p1", "m05p1", "m11s", "m12s"], "풀 · 잎만 / 뒤 둘은 쌍피"]
  ];
  let b = "", y = 10;
  kinds.forEach(([n, list, note]) => {
    if (n) b += text(20, y + 30, n, { anchor: "start", size: 18, bold: true }) + text(20, y + 52, note.split(" / ")[0], { anchor: "start", size: 13, fill: "#6a5942" }) + (note.includes(" / ") ? text(20, y + 70, note.split(" / ")[1], { anchor: "start", size: 13, fill: "#6a5942" }) : "");
    b += hwaRow(list, 168, y, 52, 8);
    y += 92;
  });
  save("hwatu-basics/img/kinds.svg", y + 4, b, "광, 열끗, 띠, 피 알아보기");
}

/* ════════ 블랙잭 ════════ */
{
  let b = "";
  [["H7", "7", "숫자대로"], ["S10", "10", "숫자대로"], ["CJ", "10", "J 도 10"], ["DQ", "10", "Q 도 10"], ["HK", "10", "K 도 10"], ["SA", "1 · 11", "A 는 골라서"]].forEach(([t, v, n], i) => {
    const x = 14 + i * 77;
    b += card(t, x, 12, 68) + text(x + 34, 134, v, { size: 22, bold: true, fill: RED }) + text(x + 34, 156, n, { size: 13 });
  });
  save("blackjack/img/values.svg", 168, b, "블랙잭 카드 값: 2부터 10은 숫자, J Q K는 10, A는 1 또는 11");

  b = table(330, FELT);
  b += lt(W / 2, 42, "딜러", { bold: true }) + card("S9", 178, 52, 56) + card("??", 246, 52, 56) + lt(392, 96, "앞장만 보임", { size: 15 });
  b += lt(W / 2, 168, "블랙잭 3 : 2 · 딜러는 17 에서 멈춤", { size: 15, fill: "#e6d29a" });
  b += lt(W / 2, 200, "나 (합 13)", { bold: true }) + card("H8", 178, 212, 56) + card("C5", 246, 212, 56);
  b += lt(W / 2, 310, "히트 · 스탠드 · 더블 가운데 고른다", { size: 16 });
  save("blackjack/img/table.svg", 330, b, "블랙잭 판: 위에 딜러(뒷장 하나 엎음), 아래에 내 패");

  flow("blackjack/img/flow.svg", [
    ["① 돈 걸기", "100냥부터"], ["② 두 장씩", "딜러 한 장은 엎어 둠"], ["③ 딜러 앞장이 A 면 인슈어런스 묻기", "A · 10 끗이면 딜러 블랙잭부터 확인"],
    ["④ 내 차례", "히트 · 스탠드 · 더블 · 스플릿"], ["⑤ 딜러 차례", "16 이하 받고, 17 이상 멈춤"], ["⑥ 견주기 · 돈 받기", "21 에 가까운 쪽이 이김"]
  ], "블랙잭 한 판 순서");

  // 실제 한 판
  const step = (y, label, mine, dealer, note) => rect(8, y, W - 16, 132, { fill: WHITE }) + text(20, y + 24, label, { anchor: "start", bold: true }) +
    text(20, y + 56, "딜러", { anchor: "start", size: 15 }) + cardsRow(dealer, 62, y + 34, 40, 4) +
    text(258, y + 56, "나", { anchor: "start", size: 15 }) + cardsRow(mine, 282, y + 34, 40, 4) + text(W / 2, y + 120, note, { size: 15, fill: RED });
  b = step(8, "① 받기", ["H6", "C5"], ["S9", "??"], "내 합 11 — 더블을 할 수 있는 좋은 패") +
    step(148, "② 더블", ["H6", "C5", "DK"], ["S9", "??"], "돈을 두 배로, 한 장만 받아 21!") +
    step(288, "③ 딜러 열기", ["H6", "C5", "DK"], ["S9", "C8"], "딜러 17 은 멈춤 → 21 이 이김");
  save("blackjack/img/round.svg", 428, b, "한 판 따라가기: 11에서 더블해 21로 이김");

  b = text(20, 30, "블랙잭: 처음 두 장이 A + 10 끗 → 3:2", { anchor: "start", bold: true }) + cardsRow(["SA", "HK"], 20, 42, 56) +
    text(176, 88, "100냥 걸면 150냥 땀", { anchor: "start", fill: RED });
  b += text(20, 156, "세 장으로 만든 21 은 블랙잭이 아님 → 1:1", { anchor: "start", bold: true }) + cardsRow(["H7", "S4", "DK"], 20, 168, 56);
  b += text(20, 282, "소프트 17: A 를 11 로 세고 있음", { anchor: "start", bold: true }) + cardsRow(["CA", "D6"], 20, 294, 56) +
    text(156, 322, "10 을 받아도 A 가 1 로 바뀌어", { anchor: "start", size: 15 }) + text(156, 346, "11 + 6 = 17 → 안 터짐", { anchor: "start", size: 15 });
  b += cardsRow(["CA", "D6", "SQ"], 20, 384, 56) + text(220, 428, "= 하드 17", { anchor: "start", bold: true });
  save("blackjack/img/blackjack-soft.svg", 474, b, "블랙잭과 소프트 합");

  b = text(W / 2, 28, "8, 8 (합 16) 을 두 손으로", { bold: true }) + cardsRow(["H8", "S8"], center(2, 56, 6), 40, 56) + arrow(W / 2 - 40, 126, 130, 156) + arrow(W / 2 + 40, 126, 350, 156) +
    cardsRow(["H8", "D3"], 70, 164, 56) + cardsRow(["S8", "CK"], 292, 164, 56) + text(129, 266, "1번 손 11", {}) + text(351, 266, "2번 손 18", {}) + text(W / 2, 294, "건 돈을 한 몫 더 냅니다. 손마다 따로 이기고 짐", { size: 15 });
  save("blackjack/img/split.svg", 308, b, "스플릿: 같은 두 장을 두 손으로 나누기");
}

/* ════════ 바카라 ════════ */
{
  let b = table(330, FELT);
  b += seat(30, 30, 200, 110, "플레이어 패", "", { fill: "#e9edf7" }) + seat(250, 30, 200, 110, "뱅커 패", "", { fill: "#f7e9e6" });
  b += seat(40, 160, 128, 56, "플레이어 페어", "11 : 1", { size: 15 }) + seat(176, 160, 128, 56, "타이", "8 : 1", { size: 16 }) + seat(312, 160, 128, 56, "뱅커 페어", "11 : 1", { size: 15 });
  b += seat(40, 228, 196, 72, "플레이어", "1 : 1", { size: 20 }) + seat(244, 228, 196, 72, "뱅커", "1 : 0.95", { size: 20 });
  save("baccarat/img/table.svg", 330, b, "바카라 판: 다섯 칸에 걸기");

  b = "";
  [[["H7", "S8"], "7 + 8 = 15 → 끗수 5"], [["DK", "C9"], "10(0) + 9 = 9 → 끗수 9"], [["SA", "HQ", "D4"], "1 + 0 + 4 = 5 → 끗수 5"], [["C6", "H4"], "6 + 4 = 10 → 끗수 0"]].forEach(([list, t], i) => {
    const y = 10 + i * 92;
    b += rect(8, y, W - 16, 86, { fill: WHITE }) + cardsRow(list, 20, y + 8, 50, 6) + text(196, y + 50, t, { anchor: "start", size: 18, bold: true });
  });
  save("baccarat/img/points.svg", 382, b, "끗수 세기: 합의 끝자리만");

  flow("baccarat/img/flow.svg", [
    ["① 플레이어 · 뱅커 두 장씩", "플 → 뱅 → 플 → 뱅"], ["② 어느 쪽이든 8 · 9 (내추럴)?", "그러면 바로 견주기"],
    ["③ 플레이어: 0~5 받고 6·7 섬", "자동 — 내가 고를 것 없음"], ["④ 뱅커: 표에 따라 받거나 섬", "플레이어 셋째 장을 봄"], ["⑤ 끗수가 큰 쪽 승 · 같으면 타이", ""].filter(Boolean)
  ], "바카라 한 판 순서");

  // 뱅커 셋째 장 표
  b = text(W / 2, 28, "뱅커 셋째 장 (● 받음 · － 섬)", { bold: true }) + text(44, 62, "뱅커", { size: 15 });
  b += text(270, 52, "플레이어 셋째 장의 끗", { size: 15 });
  for (let p = 0; p <= 9; p++) b += text(108 + p * 36, 76, p, { bold: true });
  const draws = { 2: "1111111111", 3: "1111111101", 4: "0011111100", 5: "0000111100", 6: "0000001100", 7: "0000000000" };
  [["0~2", 2], ["3", 3], ["4", 4], ["5", 5], ["6", 6], ["7", 7]].forEach(([label, k], i) => {
    const y = 88 + i * 36;
    b += text(44, y + 25, label, { bold: true });
    for (let p = 0; p <= 9; p++) {
      const on = draws[k][p] === "1";
      b += rect(91 + p * 36, y + 2, 34, 32, { fill: on ? "#cfe3c6" : WHITE, stroke: "#b9a57f", r: 4 }) + text(108 + p * 36, y + 25, on ? "●" : "－", { size: 15 });
    }
  });
  b += text(W / 2, 324, "플레이어가 섰으면 뱅커는 0~5 받고 6·7 섬", { size: 16 });
  save("baccarat/img/third.svg", 340, b, "뱅커 셋째 장 규칙표");

  const hand = (y, title, p, bk, note) => rect(8, y, W - 16, 140, { fill: WHITE }) + text(20, y + 24, title, { anchor: "start", bold: true }) +
    text(20, y + 66, "플", { anchor: "start" }) + cardsRow(p, 46, y + 36, 46, 4) + text(250, y + 66, "뱅", { anchor: "start" }) + cardsRow(bk, 276, y + 36, 46, 4) + text(W / 2, y + 126, note, { size: 15, fill: RED });
  b = hand(8, "① 두 장씩", ["H2", "S3"], ["DK", "C4"], "플 5 → 한 장 더 / 뱅 4 → 플 셋째를 보고 정함") +
    hand(156, "② 플레이어 셋째 = 3", ["H2", "S3", "D3"], ["DK", "C4"], "뱅 4 는 셋째가 2~7 이면 받음 → 받음") +
    hand(304, "③ 뱅커 셋째 = 5", ["H2", "S3", "D3"], ["DK", "C4", "H5"], "플 8 : 뱅 9 → 뱅커 승");
  save("baccarat/img/round.svg", 452, b, "바카라 한 판 따라가기");

  b = text(20, 30, "페어: 처음 두 장의 글자가 같음", { anchor: "start", bold: true }) + cardsRow(["SK", "HK"], 20, 42, 56) + text(160, 88, "K-K → 페어 ○ (11 : 1)", { anchor: "start" }) +
    cardsRow(["CK", "DQ"], 20, 138, 56) + text(160, 184, "K-Q → 페어 ✕ (끗만 같음)", { anchor: "start" });
  save("baccarat/img/pair.svg", 230, b, "페어 판정");
}

/* ════════ 포커 ════════ */
{
  ladder("poker/img/ranks.svg", [
    ["① 로열 플러시", ["SA", "SK", "SQ", "SJ", "S10"], ""], ["② 스트레이트", ["H9", "H8", "H7", "H6", "H5"], "플러시"], ["③ 포카드", ["SQ", "HQ", "DQ", "CQ", "S4"], ""],
    ["④ 풀하우스", ["SK", "HK", "DK", "S7", "H7"], ""], ["⑤ 플러시", ["DA", "DJ", "D8", "D6", "D2"], "같은 무늬"], ["⑥ 스트레이트", ["S9", "D8", "H7", "C6", "S5"], "이어진 끗"],
    ["⑦ 트리플", ["S8", "H8", "D8", "CK", "S3"], ""], ["⑧ 투페어", ["SJ", "HJ", "C5", "D5", "SA"], ""], ["⑨ 원페어", ["S10", "H10", "DK", "C7", "S2"], ""], ["⑩ 하이카드", ["SA", "HJ", "D8", "C5", "S2"], ""]
  ], (l, x, y, w) => cardsRow(l, x, y, w, 4), 52, 73, "포커 족보 열 가지, 위가 셈", 174);

  let b = table(380, FELT);
  b += seat(186, 24, 108, 52, "손님 2", "") + seat(26, 154, 96, 52, "손님 1", "") + seat(358, 154, 96, 52, "손님 3", "");
  b += lt(W / 2, 118, "팟 (모인 돈)", { size: 17 }) + ["H9", "SK", "C4", "??", "??"].map((t, i) => card(t, 134 + i * 43, 128, 40)).join("") + lt(W / 2, 212, "바닥 5장 (함께 씀)", { size: 15 });
  b += lt(W / 2, 262, "나 — 손패 2장", { bold: true }) + card("SA", 186, 274, 52) + card("HK", 242, 274, 52);
  b += lt(70, 330, "Ⓓ 딜러 단추가", { size: 14 }) + lt(70, 350, "돌아갑니다", { size: 14 });
  save("poker/img/table.svg", 380, b, "포커 판: 넷이 앉고 가운데 바닥 카드와 팟");

  flow("poker/img/flow.svg", [
    ["블라인드", "단추 왼쪽 두 사람이 먼저 냄(작은 · 큰)"], ["프리플랍: 손패 2장", "콜 · 레이즈 · 폴드"], ["플랍: 바닥 3장", "체크 · 벳 · 콜 · 레이즈 · 폴드"],
    ["턴: 바닥 4번째", "또 걸기"], ["리버: 바닥 5번째", "마지막 걸기"], ["쇼다운: 패 펴기", "7장 가운데 좋은 5장으로 겨룸"]
  ], "포커 한 판 순서");

  const st = (y, title, board, note) => rect(8, y, W - 16, 116, { fill: WHITE }) + text(20, y + 24, title, { anchor: "start", bold: true }) +
    text(20, y + 66, "내 손", { anchor: "start", size: 14 }) + cardsRow(["SA", "SQ"], 64, y + 36, 40, 3) + text(170, y + 66, "바닥", { anchor: "start", size: 14 }) +
    (board.length ? cardsRow(board, 210, y + 36, 40, 3) : text(300, y + 66, "(아직 없음)", { size: 15 })) + text(W / 2, y + 108, note, { size: 15, fill: RED });
  b = st(8, "① 프리플랍", [], "A-Q 같은 무늬 — 좋은 패. 레이즈") + st(132, "② 플랍", ["S7", "HQ", "S2"], "Q 원페어 + 플러시 드로(♠ 한 장 더)") +
    st(256, "③ 턴", ["S7", "HQ", "S2", "D9"], "아직 ♠ 넷. 상대 벳이 작으면 콜") + st(380, "④ 리버", ["S7", "HQ", "S2", "D9", "S5"], "♠ 다섯 → 플러시! 벳으로 받아 냄");
  save("poker/img/round.svg", 504, b, "포커 한 판 따라가기");

  b = text(W / 2, 28, "바닥", { bold: true }) + cardsRow(["SK", "H8", "D5", "C2", "S9"], center(5, 52, 4), 38, 52, 4);
  b += text(110, 146, "가 : A-K", { bold: true }) + cardsRow(["HA", "DK"], 54, 156, 52) + text(370, 146, "나 : K-Q", { bold: true }) + cardsRow(["CK", "HQ"], 314, 156, 52);
  b += text(W / 2, 262, "둘 다 K 원페어 → 남은 장(키커) A 가 Q 를 이김", { size: 17, fill: RED });
  save("poker/img/kicker.svg", 278, b, "키커 견주기");

  b = text(20, 30, "플러시 드로 — 아웃 9장", { anchor: "start", bold: true }) + text(20, 72, "손", { anchor: "start" }) + cardsRow(["HA", "H7"], 70, 44, 44, 4) +
    text(196, 72, "바닥", { anchor: "start" }) + cardsRow(["H2", "HJ", "SK"], 244, 44, 44, 4) + text(W / 2, 132, "하트 13장 - 보이는 4장 = 9장", { size: 16 });
  b += text(20, 178, "양쪽 스트레이트 드로 — 아웃 8장", { anchor: "start", bold: true }) + text(20, 220, "손", { anchor: "start" }) + cardsRow(["S9", "D8"], 70, 192, 44, 4) +
    text(196, 220, "바닥", { anchor: "start" }) + cardsRow(["H7", "C6", "SK"], 244, 192, 44, 4) + text(W / 2, 280, "10 네 장 + 5 네 장 = 8장", { size: 16 });
  b += text(20, 326, "속 스트레이트 드로 — 아웃 4장", { anchor: "start", bold: true }) + text(20, 368, "손", { anchor: "start" }) + cardsRow(["S9", "D8"], 70, 340, 44, 4) +
    text(196, 368, "바닥", { anchor: "start" }) + cardsRow(["H6", "C5", "SK"], 244, 340, 44, 4) + text(W / 2, 428, "7 네 장만", { size: 16 });
  save("poker/img/outs.svg", 444, b, "아웃 세기 세 가지");

  b = table(330, FELT);
  const pos = [[186, 26, "② 컷오프", "단추 바로 앞"], [26, 138, "③ 단추(Ⓓ)", "가장 좋은 자리"], [186, 250, "① 작은 블라인드", "가장 나쁜 자리"], [334, 138, "④ 큰 블라인드", "돈을 먼저 냄"]];
  b = table(330, FELT) + seat(176, 26, 128, 56, "첫 자리", "프리플랍 맨 먼저") + seat(22, 136, 128, 56, "큰 블라인드", "먼저 냄") + seat(330, 136, 128, 56, "단추 Ⓓ", "가장 좋은 자리", { fill: "#fff1c4" }) + seat(166, 248, 148, 56, "작은 블라인드", "가장 나쁜 자리");
  b += lt(W / 2, 160, "차례는 시계 방향", { size: 16 }) + lt(W / 2, 186, "플랍부터는 단추가 맨 뒤", { size: 16 });
  save("poker/img/position.svg", 330, b, "네 사람 자리: 단추가 가장 좋은 자리");
}

/* ════════ 고스톱 · 맞고 ════════ */
{
  let b = table(372, BLANKET);
  b += lt(W / 2, 42, "상대 손 10장 (뒷면)", { size: 16 }) + hwaRow(Array(10).fill("??"), center(10, 30, 4), 50, 30);
  b += lt(W / 2, 134, "바닥 8장 · 가운데 더미 20장", { size: 16 }) + hwaRow(["m01p1", "m03t", "m05y", "m06p1"], 70, 144, 40, 6) + hwaRow(["m08y", "m10p1", "m11s", "m12t"], 70, 212, 40, 6) + hwa("??", 330, 176, 44) + lt(352, 266, "더미", { size: 15 });
  b += lt(W / 2, 296, "내 손 10장", { size: 16 }) + hwaRow(["m01g", "m02y", "m03p1", "m04t", "m06t", "m07p1", "m08p2", "m09y", "m10y", "m12g"], center(10, 34, 4), 302, 34);
  save("gostop/img/deal-matgo.svg", 372, b, "맞고 처음 자리: 손 10장씩, 바닥 8장, 더미 20장");

  b = table(330, BLANKET);
  b += lt(120, 42, "상대 왼쪽 7장", { size: 16 }) + hwaRow(Array(7).fill("??"), 30, 50, 22, 3) + lt(360, 42, "상대 오른쪽 7장", { size: 16 }) + hwaRow(Array(7).fill("??"), 272, 50, 22, 3);
  b += lt(W / 2, 126, "바닥 6장 · 더미 21장", { size: 16 }) + hwaRow(["m01p1", "m03t", "m05y", "m08y", "m10p1", "m11s"], 90, 136, 38, 5) + hwa("??", 372, 136, 38);
  b += lt(W / 2, 236, "내 손 7장", { size: 16 }) + hwaRow(["m01g", "m02y", "m04t", "m06t", "m07p1", "m09y", "m12g"], center(7, 38, 5), 246, 38, 5);
  save("gostop/img/deal-gostop.svg", 330, b, "고스톱 처음 자리: 손 7장씩, 바닥 6장, 더미 21장");

  flow("gostop/img/flow.svg", [
    ["① 손에서 한 장 내기", "같은 달이 바닥에 있으면 짝"], ["② 더미에서 한 장 뒤집기", "역시 같은 달이면 짝"], ["③ 짝지은 패를 내 앞에 가져옴", "광 · 열끗 · 띠 · 피로 나눠 놓임"],
    ["④ 점수가 났나? (맞고 7점 · 고스톱 3점)", "아니면 다음 사람"], ["⑤ 고 또는 스톱", "스톱하면 돈 셈, 고면 계속"]
  ], "한 차례 순서");

  const ex = (y, title, floor, mine, got, note) => rect(8, y, W - 16, 128, { fill: WHITE }) + text(20, y + 24, title, { anchor: "start", bold: true }) +
    text(20, y + 62, "바닥", { anchor: "start", size: 14 }) + hwaRow(floor, 60, y + 34, 32) + text(178, y + 62, "낸·뒤집", { anchor: "start", size: 14 }) + hwaRow(mine, 238, y + 34, 32) +
    text(318, y + 62, "→ 먹음", { anchor: "start", size: 14 }) + (got.length ? hwaRow(got, 374, y + 34, 22, 2) : text(400, y + 62, "없음", { size: 16, fill: RED })) + text(20, y + 114, note, { anchor: "start", size: 14, fill: RED });
  b = ex(8, "① 보통 먹기", ["m03t", "m07p1"], ["m03g", "m05p1"], ["m03g", "m03t"], "낸 3월로 바닥 3월을 먹음. 뒤집은 5월은 바닥에 남음") +
    ex(144, "② 쪽", ["m07p1"], ["m05y", "m05p1"], ["m05y", "m05p1"], "낸 패를 뒤집은 패가 바로 먹음 → 피 1장 받음") +
    ex(280, "③ 뻑 (쌈)", ["m03p1"], ["m03t", "m03g"], [], "먹으려던 3월을 또 뒤집음 → 석 장이 바닥에 남음") +
    ex(416, "④ 따닥", ["m06y", "m06t"], ["m06p1", "m06p2"], ["m06y", "m06t", "m06p1", "m06p2"], "두 장 있는 달을 내고 또 뒤집음 → 넉 장 + 피") ;
  save("gostop/img/eat.svg", 552, b, "먹기, 쪽, 뻑, 따닥");

  b = text(20, 30, "폭탄: 손에 석 장 + 바닥에 한 장", { anchor: "start", bold: true }) + text(20, 74, "손", { anchor: "start" }) + hwaRow(["m10y", "m10t", "m10p1"], 50, 44, 34) +
    text(186, 74, "바닥", { anchor: "start" }) + hwaRow(["m10p2"], 230, 44, 34) + text(284, 74, "→ 넉 장 다 + 2배", { anchor: "start", size: 16, fill: RED });
  b += text(20, 140, "흔들기: 손에 석 장(바닥에 없음)", { anchor: "start", bold: true }) + text(20, 184, "손", { anchor: "start" }) + hwaRow(["m02y", "m02t", "m02p1"], 50, 154, 34) +
    text(186, 184, "보여 주고 냄 → 이기면 2배", { anchor: "start", size: 16, fill: RED });
  b += text(20, 250, "총통: 처음 손에 같은 달 넉 장", { anchor: "start", bold: true }) + hwaRow(["m04y", "m04t", "m04p1", "m04p2"], 50, 262, 34) + text(220, 292, "→ 그 자리에서 승", { anchor: "start", size: 16, fill: RED });
  save("gostop/img/bomb.svg", 330, b, "폭탄, 흔들기, 총통");

  const sc = [
    ["삼광 3점", ["m01g", "m03g", "m08g"]], ["비삼광 2점", ["m01g", "m03g", "m12g"]], ["사광 4점", ["m01g", "m03g", "m08g", "m11g"]], ["오광 15점", ["m01g", "m03g", "m08g", "m11g", "m12g"]],
    ["고도리 5점", ["m02y", "m04y", "m08y"]], ["홍단 3점", ["m01t", "m02t", "m03t"]], ["청단 3점", ["m06t", "m09t", "m10t"]], ["초단 3점", ["m04t", "m05t", "m07t"]],
    ["열끗 5장 1점", ["m05y", "m06y", "m07y", "m10y", "m12y"]], ["띠 5장 1점", ["m01t", "m04t", "m06t", "m09t", "m12t"]]
  ];
  ladder("gostop/img/score.svg", sc.map(([n, l]) => [n, l, ""]), (l, x, y, w) => hwaRow(l, x, y, w, 6), 42, 67, "고스톱 점수가 되는 묶음", 160);

  b = text(W / 2, 28, "피 10장 = 1점 · 한 장마다 +1점", { bold: true });
  b += hwaRow(["m01p1", "m01p2", "m02p1", "m03p1", "m04p1", "m05p1", "m06p1", "m07p1"], center(8, 40, 6), 44, 40, 6);
  b += text(W / 2, 140, "+ 쌍피 1장(2장으로 셈) = 모두 10장 → 1점", { size: 17 }) + hwaRow(["m11s"], W / 2 - 20, 152, 40);
  b += text(W / 2, 250, "쌍피: 11월 · 12월(번개 문) · 9월 국진(골라 씀)", { size: 15 }) + hwaRow(["m11s", "m12s", "m09y"], center(3, 40, 10), 264, 40, 10);
  save("gostop/img/pi.svg", 340, b, "피와 쌍피 세기");

  b = text(20, 28, "판이 끝났을 때 내가 먹은 패", { anchor: "start", bold: true });
  b += text(20, 72, "광", { anchor: "start" }) + hwaRow(["m01g", "m03g", "m08g"], 70, 40, 32);
  b += text(20, 132, "열끗", { anchor: "start" }) + hwaRow(["m02y", "m04y", "m05y"], 70, 100, 32);
  b += text(20, 192, "띠", { anchor: "start" }) + hwaRow(["m01t", "m02t", "m03t", "m04t", "m06t"], 70, 160, 32);
  b += text(20, 252, "피", { anchor: "start" }) + hwaRow(["m01p1", "m02p1", "m03p1", "m04p1", "m05p1", "m06p1", "m07p1", "m08p1", "m11s"], 70, 220, 32);
  b += text(460, 72, "삼광 3", { anchor: "end", size: 16 }) + text(460, 192, "홍단 3 + 띠5장 1", { anchor: "end", size: 15 }) + text(460, 296, "피 10장 → 1", { anchor: "end", size: 16 });
  save("gostop/img/example.svg", 308, b, "점수 계산 연습 패");
}

/* ════════ 섯다 ════════ */
{
  const DECK = ["m01g", "m01t", "m02y", "m02t", "m03g", "m03t", "m04y", "m04t", "m05y", "m05t", "m06y", "m06t", "m07y", "m07t", "m08g", "m08y", "m09y", "m09t", "m10y", "m10t"];
  let b = "";
  for (let m = 1; m <= 10; m++) {
    const x = 10 + ((m - 1) % 5) * 93, y = 10 + Math.floor((m - 1) / 5) * 96;
    b += rect(x, y, 88, 90, { fill: WHITE }) + hwaRow(DECK.slice((m - 1) * 2, m * 2), x + 4, y + 4, 38, 4) + text(x + 44, y + 84, m + "월", { size: 15, bold: true });
  }
  b += text(W / 2, 222, "1 · 3 · 8월에 광, 4 · 7 · 9월에 열끗이 하나씩 (특수패용)", { size: 15 });
  save("seotda/img/deck.svg", 236, b, "섯다 패 20장");

  ladder("seotda/img/ranks.svg", [
    ["38광땡", ["m03g", "m08g"], "가장 셈"], ["18광땡", ["m01g", "m08g"], ""], ["13광땡", ["m01g", "m03g"], ""], ["장땡 (10땡)", ["m10y", "m10t"], ""], ["9땡 … 삥땡", ["m09y", "m09t"], "같은 달 두 장"],
    ["알리 1·2", ["m01t", "m02y"], ""], ["독사 1·4", ["m01t", "m04t"], ""], ["구삥 1·9", ["m01t", "m09t"], ""], ["장삥 1·10", ["m01t", "m10t"], ""], ["장사 4·10", ["m04t", "m10y"], ""], ["세륙 4·6", ["m04t", "m06t"], ""],
    ["갑오 (9끗)", ["m02t", "m07t"], "끗 가운데 최고"], ["8끗 … 1끗", ["m02t", "m06t"], "두 달 합의 끝자리"], ["망통 (0끗)", ["m02t", "m08y"], "가장 약함"]
  ], (l, x, y, w) => hwaRow(l, x + 40, y, w, 10), 40, 64, "섯다 족보, 위가 셈", 170);

  ladder("seotda/img/special.svg", [
    ["땡잡이", ["m03t", "m07t"], "1~9땡을 잡음"], ["암행어사", ["m04y", "m07y"], "13 · 18광땡을 잡음"], ["구사", ["m04t", "m09t"], "알리 아래면 재경기"], ["멍텅구리 구사", ["m04y", "m09y"], "장땡 아래면 재경기"]
  ], (l, x, y, w) => hwaRow(l, x + 60, y, w, 10), 46, 74, "섯다 특수패 넷", 190);

  b = table(372, BLANKET);
  b += seat(26, 26, 132, 46, "손님 1", "") + seat(174, 26, 132, 46, "손님 2", "") + seat(322, 26, 132, 46, "손님 3", "");
  [46, 194, 342].forEach((x) => (b += hwaRow(["??", "??"], x, 80, 42, 6)));
  b += lt(W / 2, 188, "판돈 (모두 삥을 낸 뒤 시작)", { size: 18 });
  b += lt(W / 2, 236, "나 — 두 장", { bold: true }) + hwaRow(["m03g", "??"], W / 2 - 55, 248, 52, 6);
  b += lt(W / 2, 354, "한 장 받고 걸기 → 둘째 장 받고 걸기 → 펴기", { size: 15 });
  save("seotda/img/table.svg", 372, b, "섯다 판: 넷이 두 장씩");

  flow("seotda/img/flow.svg", [
    ["① 모두 삥(기본 판돈) 내기", "100 · 500 · 1,000냥 가운데 고름"], ["② 한 장씩 → 첫 걸기", "체크 · 삥 · 콜 · 올리기 · 다이"], ["③ 둘째 장 → 마지막 걸기", "「쪼기」로 천천히 볼 수 있음"],
    ["④ 남은 사람이 패를 폄", "족보가 높은 사람이 판돈"], ["구사 재경기면", "판돈 그대로, 남은 사람만 다시"]
  ], "섯다 한 판 순서");

  const st = (y, title, mine, note) => rect(8, y, W - 16, 108, { fill: WHITE }) + text(20, y + 26, title, { anchor: "start", bold: true }) + hwaRow(mine, 20, y + 36, 40, 6) + text(126, y + 72, note, { anchor: "start", size: 15, fill: RED });
  b = st(8, "① 첫 장: 1광", ["m01g"], "좋은 시작! 광땡 · 알리 · 땡 기대 → 삥") + st(124, "② 둘째 장: 3광 → 13광땡", ["m01g", "m03g"], "아주 센 패. 올리기") +
    st(240, "③ 상대 펴 보니 9땡", ["m09y", "m09t"], "13광땡이 9땡을 이겨 판돈을 가져감");
  save("seotda/img/round.svg", 356, b, "섯다 한 판 따라가기");

  const vs = (y, a, an, c, cn, res) => rect(8, y, W - 16, 106, { fill: WHITE }) + hwaRow(a, 24, y + 6, 40, 6) + text(67, y + 96, an, { size: 15 }) + text(146, y + 46, "대", { size: 18 }) +
    hwaRow(c, 176, y + 6, 40, 6) + text(219, y + 96, cn, { size: 15 }) + text(282, y + 46, res, { anchor: "start", size: 16, bold: true, fill: RED });
  b = vs(8, ["m03t", "m07t"], "땡잡이", ["m09y", "m09t"], "9땡", "땡잡이 승") + vs(120, ["m04y", "m07y"], "암행어사", ["m01g", "m08g"], "18광땡", "암행어사 승") +
    vs(232, ["m04t", "m09t"], "구사", ["m02y", "m02t"], "2땡", "2땡 승(재경기 X)") + vs(344, ["m04y", "m09y"], "멍텅구리", ["m05y", "m05t"], "5땡", "재경기");
  save("seotda/img/special-fight.svg", 458, b, "특수패 겨루기 보기");
}

/* ════════ 놀이판 안내 ════════ */
{
  let b = seat(150, 14, 180, 50, "놀이판 (대청)", "");
  b += arrow(200, 66, 130, 100) + arrow(280, 66, 350, 100);
  b += seat(24, 104, 212, 120, "양관 카드방", "", { fill: "#dcebe3" }) + seat(244, 104, 212, 120, "뒷방 화투판", "", { fill: "#e6e8d3" });
  b += text(130, 192, "블랙잭 · 바카라 · 포커", { size: 16 }) + text(350, 192, "고스톱 · 맞고 · 섯다", { size: 16 });
  b += seat(70, 246, 340, 60, "공용 지갑 「냥」 + 치부책", "모든 놀이가 한 주머니를 씀", { fill: "#fff1c4" });
  save("img/map.svg", 320, b, "놀이판의 방과 공용 지갑");
}

if (bigSrc.size) console.log("축소본이 없거나 낡아 도안 SVG 를 그대로 담은 패 " + bigSrc.size + "장 — python make_thumbs.py 를 먼저");
console.log("그림 " + count + "개" + (missing.size ? " (패 파일 " + missing.size + "개가 없어 글자 패로 그림: " + [...missing].slice(0, 3).join(", ") + " …)" : ""));
