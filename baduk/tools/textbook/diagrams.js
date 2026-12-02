#!/usr/bin/env node
/* 교재 도식(손그림 SVG) — 글자판이 없는 장(표 · 계획 · 도구)에 그린 그림. 12-03 rules-visual 이어서.
   바깥 그림 없이 여기서 직접 그린다. 판 그림은 각 교재의 그리기 도구(svgify.py · draw_boards.js · book_build.js)가 맡고,
   여기는 흐름 · 표 색 · 시간 막대 같은 도식만. 교재 뷰어는 그림 뒤에 밝은 종이색을 깔아 밝은 · 어두운 화면 모두 같은 색으로 보인다.
   node docs/baduk/tools/textbook/diagrams.js   → 아래 FILES 의 svg 를 새로 쓴다(README 는 손으로 한 줄씩 넣음) */
"use strict";
const fs = require("fs"), path = require("path");
const DOCS = path.join(__dirname, "..", "..", "..");
const esc = s => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

// 색 — 교재 판 그림과 같은 집안
const K = { paper: "#fbf6ea", board: "#e3bd6f", ink: "#3a2a12", mute: "#6b5326", line: "#c9b48a", red: "#b3261e", green: "#1f5f4a", blue: "#2b5c8a", gold: "#8a5a00", cream: "#fff4cf", warn: "#f3d9a4", soft: "#efe4c8" };
const FONT = 'font-family="sans-serif"';

function doc(w, h, title, body) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" role="img" ${FONT}>\n<title>${esc(title)}</title>\n` +
    `<defs><marker id="ah" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto"><path d="M0 0L10 5L0 10z" fill="${K.mute}"/></marker>` +
    `<marker id="ahr" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto"><path d="M0 0L10 5L0 10z" fill="${K.red}"/></marker></defs>\n` +
    `<rect width="${w}" height="${h}" rx="6" fill="${K.paper}"/>\n` + body.join("\n") + "\n</svg>\n";
}
const T = (x, y, s, o = {}) => `<text x="${x}" y="${y}" font-size="${o.size || 14}"${o.anchor ? ` text-anchor="${o.anchor}"` : ""}${o.bold ? ' font-weight="700"' : ""} fill="${o.fill || K.ink}"${o.serif ? ' font-family="serif"' : ""}>${esc(s)}</text>`;
const R = (x, y, w, h, fill, o = {}) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${o.rx == null ? 6 : o.rx}" fill="${fill}"${o.stroke ? ` stroke="${o.stroke}" stroke-width="${o.sw || 1.5}"` : ""}${o.dash ? ` stroke-dasharray="${o.dash}"` : ""}/>`;
const A = (x1, y1, x2, y2, red) => `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${red ? K.red : K.mute}" stroke-width="1.8" marker-end="url(#${red ? "ahr" : "ah"})"/>`;
const stone = (x, y, r, black) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${black ? "#181818" : "#fbfaf5"}" stroke="${black ? "#000" : "#4a4030"}" stroke-width="1"/>`;
// 상자 + 가운데 글(여러 줄)
function box(x, y, w, h, lines, o = {}) {
  const out = [R(x, y, w, h, o.fill || K.cream, { stroke: o.stroke || K.line, sw: o.sw, dash: o.dash })];
  const n = lines.length, lh = o.lh || 18, y0 = y + h / 2 - (n - 1) * lh / 2 + 5;
  lines.forEach((l, i) => out.push(T(x + w / 2, y0 + i * lh, l, { anchor: "middle", size: i === 0 ? (o.size || 14) : (o.size2 || 12), bold: i === 0 && o.bold !== false, fill: i === 0 ? (o.color || K.ink) : (o.color2 || K.mute) })));
  return out.join("");
}

const FILES = {};

// ═══ 바둑 07 ① 다음 수 맞히기 — 같은 곳 ○ · 3칸 안 △ · 다른 곳 × ═══
FILES["baduk/07-follow-games/img/07-01.svg"] = () => {
  const C = 26, cols = 13, rows = 9, L = 22, Tp = 16, W = L * 2 + C * (cols - 1), BH = Tp + C * (rows - 1) + 16;
  const X = i => L + i * C, Y = j => Tp + j * C, mx = 5, my = 4;   // 실제 수 자리
  const b = [R(6, 4, W - 12, BH, K.board, { rx: 5 })];
  b.push(`<rect x="${X(mx - 3) - C / 2}" y="${Y(my - 3) - C / 2}" width="${C * 7}" height="${C * 7}" rx="5" fill="#fff4cf" fill-opacity=".55" stroke="${K.gold}" stroke-width="1.6" stroke-dasharray="5 4"/>`);
  for (let i = 0; i < cols; i++) b.push(`<line x1="${X(i)}" y1="${Y(0) - 8}" x2="${X(i)}" y2="${Y(rows - 1) + 8}" stroke="${K.ink}" stroke-width=".8"/>`);
  for (let j = 0; j < rows; j++) b.push(`<line x1="${X(0) - 8}" y1="${Y(j)}" x2="${X(cols - 1) + 8}" y2="${Y(j)}" stroke="${K.ink}" stroke-width=".8"/>`);
  // 둘레 돌 몇 개(판 느낌)
  [[1, 1, 1], [2, 6, 0], [9, 2, 0], [10, 6, 1], [3, 3, 0], [7, 6, 1]].forEach(([i, j, bk]) => b.push(stone(X(i), Y(j), 11, bk)));
  // 실제 수
  b.push(`<circle cx="${X(mx)}" cy="${Y(my)}" r="11.5" fill="#181818" stroke="${K.red}" stroke-width="2.4"/>`, T(X(mx), Y(my) + 5, "실", { anchor: "middle", size: 12, bold: true, fill: "#fff" }));
  // 내가 고른 곳 예: △(3칸 안) · ×(밖)
  const tri = (x, y) => `<path d="M${x} ${y - 10}L${x + 10} ${y + 7}L${x - 10} ${y + 7}z" fill="none" stroke="${K.blue}" stroke-width="3" stroke-linejoin="round"/>`;
  const cross = (x, y) => `<path d="M${x - 8} ${y - 8}L${x + 8} ${y + 8}M${x + 8} ${y - 8}L${x - 8} ${y + 8}" stroke="${K.red}" stroke-width="3.5" stroke-linecap="round"/>`;
  b.push(tri(X(7), Y(2)), cross(X(11), Y(3)));
  // 범례
  const ly = BH + 22;
  b.push(R(6, ly - 6, W - 12, 104, "#fff", { stroke: K.line }));
  b.push(`<circle cx="30" cy="${ly + 14}" r="10" fill="none" stroke="${K.green}" stroke-width="3"/>`, T(50, ly + 19, "같은 곳 — 2점", { bold: true }), T(W - 18, ly + 19, "실제 수(실)와 같은 점", { anchor: "end", size: 12, fill: K.mute }));
  b.push(tri(30, ly + 46), T(50, ly + 51, "같은 언저리 — 1점", { bold: true }), T(W - 18, ly + 51, "점선 네모 = 3칸 안", { anchor: "end", size: 12, fill: K.mute }));
  b.push(cross(30, ly + 78), T(50, ly + 83, "다른 곳 — 0점", { bold: true, fill: K.red }), T(W - 18, ly + 83, "왜 거기인지 한 줄 적기", { anchor: "end", size: 12, fill: K.mute }));
  return doc(W, ly + 104, "다음 수 맞히기 채점 — 실제 수와 같은 곳 ○ 2점, 둘레 3칸 안 △ 1점, 다른 곳 × 0점", b);
};

// ═══ 바둑 07 ② 복기 — 꺾인 곳 셋 → 꼬리표 → 다시 볼 장 ═══
FILES["baduk/07-follow-games/img/07-02.svg"] = () => {
  const W = 460, gx = 40, gy = 34, gw = 400, gh = 120;
  const b = [T(16, 22, "흑 승률(내가 흑)", { size: 12, fill: K.mute }), T(W - 16, 22, "손해 그래프", { anchor: "end", size: 12, bold: true, fill: K.mute })];
  b.push(R(gx, gy, gw, gh, "#fff", { stroke: K.line, rx: 3 }));
  b.push(`<line x1="${gx}" y1="${gy + gh / 2}" x2="${gx + gw}" y2="${gy + gh / 2}" stroke="${K.line}" stroke-dasharray="4 4"/>`, T(gx - 6, gy + gh / 2 + 4, "50", { anchor: "end", size: 11, fill: K.mute }), T(gx - 6, gy + 12, "100", { anchor: "end", size: 11, fill: K.mute }), T(gx - 6, gy + gh, "0", { anchor: "end", size: 11, fill: K.mute }));
  // 승률 꺾은선: 세 번 크게 꺾임
  const pts = [[0, 52], [20, 55], [40, 58], [55, 60], [62, 36], [80, 40], [100, 44], [118, 47], [126, 22], [150, 27], [175, 30], [200, 33], [212, 12], [230, 14], [250, 15]];
  const px = p => gx + 6 + p[0] / 250 * (gw - 12), py = p => gy + gh - p[1] / 100 * gh;
  b.push(`<polyline points="${pts.map(p => px(p).toFixed(1) + "," + py(p).toFixed(1)).join(" ")}" fill="none" stroke="${K.ink}" stroke-width="2.2" stroke-linejoin="round"/>`);
  const dips = [[4, "①"], [8, "②"], [12, "③"]];
  dips.forEach(([k, n]) => { const p = pts[k]; b.push(`<circle cx="${px(p)}" cy="${py(p)}" r="12" fill="none" stroke="${K.red}" stroke-width="2.4"/>`, T(px(p), py(p) - 17, n, { anchor: "middle", size: 15, bold: true, fill: K.red })); });
  b.push(T(gx + gw / 2, gy + gh + 18, "수 →", { anchor: "middle", size: 11, fill: K.mute }));
  // 꼬리표 → 장
  const tags = [["①", "방향", "03 정석"], ["②", "약한 돌", "04 전투"], ["③", "끝내기", "06 끝내기"]];
  const ty = gy + gh + 34, cw = 128, gap = (W - 3 * cw) / 4;
  tags.forEach(([n, tag, ch], i) => {
    const x = gap + i * (cw + gap);
    b.push(box(x, ty, cw, 34, [n + " 꼬리표: " + tag], { fill: K.warn, stroke: K.gold, size: 13 }));
    b.push(A(x + cw / 2, ty + 36, x + cw / 2, ty + 58));
    b.push(box(x, ty + 60, cw, 30, ["→ " + ch], { fill: "#fff", size: 13, color: K.green }));
  });
  const fy = ty + 106;
  b.push(R(14, fy, W - 28, 44, K.soft, { stroke: K.line }));
  b.push(T(W / 2, fy + 18, "셋만 고르기 · 꼬리표: 순서 · 방향 · 약한 돌 · 수읽기 · 끝내기", { anchor: "middle", size: 12.5 }));
  b.push(T(W / 2, fy + 36, "한 달 모아 세기 → 가장 많은 꼬리표가 「약점 주간」(08장)", { anchor: "middle", size: 12.5, bold: true, fill: K.red }));
  return doc(W, fy + 56, "복기 — 손해 그래프에서 크게 꺾인 곳 셋을 고르고, 꼬리표를 붙여 다시 볼 장을 정함", b);
};

// ═══ 바둑 08 ① 하루 차림표 — 시간 막대 · 바쁜 날 줄이는 순서 ═══
FILES["baduk/08-plan/img/08-01.svg"] = () => {
  const W = 460, x0 = 16, bw = W - 32, y = 40, h = 54;
  const parts = [["1 사활", "5문제 · 10~15분", 13, K.red, "#fff"], ["2 끝내기", "2문제 · 5~10분", 8, K.gold, "#fff"], ["3 대국", "1판 · 20~30분", 25, K.green, "#fff"], ["4 복기", "꺾인 곳 셋 · 10분", 10, K.blue, "#fff"]];
  const sum = parts.reduce((a, p) => a + p[2], 0);
  const b = [T(16, 24, "하루 40~60분, 주 5일", { bold: true, size: 15 }), T(W - 16, 24, "막대 길이 = 시간", { anchor: "end", size: 12, fill: K.mute })];
  let x = x0;
  parts.forEach(([a, c, m, col, tc]) => {
    const w = bw * m / sum;
    b.push(R(x + 1, y, w - 2, h, col, { rx: 4 }), T(x + w / 2, y + 22, a, { anchor: "middle", bold: true, fill: tc, size: w < 70 ? 12 : 14 }));
    b.push(T(x + w / 2, y + 40, c.split(" · ")[1], { anchor: "middle", size: 11, fill: tc }));
    b.push(T(x + w / 2, y + h + 16, c.split(" · ")[0], { anchor: "middle", size: 11.5, fill: K.mute }));
    x += w;
  });
  // 바쁜 날
  const by = y + h + 40;
  b.push(R(14, by, W - 28, 112, "#fff", { stroke: K.line }));
  b.push(T(28, by + 22, "바쁜 날 줄이는 순서", { bold: true }));
  const steps = [["4 복기", K.blue], ["3 대국", K.green], ["2 끝내기", K.gold]];
  steps.forEach(([s, col], i) => {
    const sx = 28 + i * 106;
    b.push(R(sx, by + 34, 88, 30, "#fff", { stroke: col, sw: 2 }), T(sx + 44, by + 54, s, { anchor: "middle", size: 13, fill: col, bold: true }));
    b.push(`<line x1="${sx + 8}" y1="${by + 60}" x2="${sx + 80}" y2="${by + 38}" stroke="${K.red}" stroke-width="1.6" opacity=".7"/>`);
    if (i < 2) b.push(A(sx + 90, by + 49, sx + 104, by + 49));
    b.push(T(sx + 44, by + 82, (i + 1) + "번째로 뺌", { anchor: "middle", size: 11, fill: K.mute }));
  });
  b.push(R(346, by + 30, 90, 38, K.red, { rx: 6 }), T(391, by + 54, "1 사활", { anchor: "middle", bold: true, fill: "#fff" }));
  b.push(T(391, by + 86, "끝까지 남김", { anchor: "middle", size: 12, bold: true, fill: K.red }));
  b.push(T(28, by + 102, "아무리 바빠도 사활 5문제 — 쉬지 않는 것이 양보다 중요", { size: 12, fill: K.mute }));
  return doc(W, by + 124, "하루 차림표 — 사활 · 끝내기 · 대국 · 복기 시간 막대, 바쁜 날은 복기 → 대국 → 끝내기 순으로 빼고 사활은 남김", b);
};

// ═══ 바둑 08 ② 12주 큰 그림 — 달 셋 × 주 넷, 접바둑 점수 ═══
FILES["baduk/08-plan/img/08-02.svg"] = () => {
  const W = 460, cw = 140, gap = 10, x0 = 15, y0 = 50, rh = 62;
  const weeks = [
    ["01 기초 점검", 4, ""], ["02 포석 순서", 4, ""], ["03 정석 1~3", 4, ""], ["약점 주간 ①", 4, "weak"],
    ["04 약한 돌", 3, ""], ["04 공격 · 타개", 3, ""], ["05 눈 · 수상전", 2.5, ""], ["약점 주간 ②", 2.5, "weak"],
    ["06 끝내기 순서", 0, ""], ["07 기보 맞히기", 0, ""], ["전체 복습", 0, ""], ["점검 주간", 0, "check"]];
  const b = [T(16, 22, "12주: 5급 → 1급", { bold: true, size: 15 }), T(W - 16, 22, "● = AI 와 접바둑 점수", { anchor: "end", size: 12, fill: K.mute })];
  ["1~4주", "5~8주", "9~12주"].forEach((m, c) => b.push(T(x0 + c * (cw + gap) + cw / 2, 42, m, { anchor: "middle", size: 12, bold: true, fill: K.mute })));
  weeks.forEach(([t, st, kind], i) => {
    const c = (i / 4) | 0, r = i % 4, x = x0 + c * (cw + gap), y = y0 + r * (rh + 6);
    const fill = kind === "weak" ? K.warn : kind === "check" ? "#d6e8dc" : "#fff", stroke = kind === "weak" ? K.gold : kind === "check" ? K.green : K.line;
    b.push(R(x, y, cw, rh, fill, { stroke, sw: kind ? 2 : 1.2 }));
    b.push(T(x + 10, y + 19, (i + 1) + "주", { size: 12, bold: true, fill: K.mute }), T(x + 44, y + 19, t, { size: 12.5, bold: !!kind }));
    if (st) {
      const n = Math.ceil(st);
      for (let k = 0; k < n; k++) b.push(stone(x + 18 + k * 17, y + 42, 7, true));
      b.push(T(x + cw - 10, y + 47, st === 2.5 ? "2~3점" : st + "점", { anchor: "end", size: 12, fill: K.mute }));
    } else {
      b.push(stone(x + 18, y + 42, 7, true), stone(x + 35, y + 42, 7, false), T(x + cw - 10, y + 47, "호선", { anchor: "end", size: 12, bold: true, fill: K.green }));
    }
  });
  const fy = y0 + 4 * (rh + 6) + 6;
  b.push(R(14, fy, W - 28, 58, K.soft, { stroke: K.line }));
  b.push(T(W / 2, fy + 22, "같은 점수 5판 중 4승 → 한 점 줄이기", { anchor: "middle", size: 13, bold: true, fill: K.green }));
  b.push(T(W / 2, fy + 44, "5판 중 0승 → 한 점 늘리기 (표보다 이 규칙이 먼저)", { anchor: "middle", size: 13, bold: true, fill: K.red }));
  return doc(W, fy + 70, "12주 큰 그림 — 4주 · 8주는 약점 주간, 12주는 점검 주간, 접바둑은 4점 → 3점 → 2~3점 → 호선", b);
};

// ═══ 바둑 부록 ① KataGo 다리 ═══
FILES["baduk/appendix-a-tools/img/a-01.svg"] = () => {
  const W = 460;
  const b = [];
  b.push(box(130, 14, 200, 50, ["대국실 (브라우저)", "hall/play.html"], { fill: "#fff" }));
  b.push(`<line x1="230" y1="66" x2="230" y2="94" stroke="${K.mute}" stroke-width="1.8" marker-end="url(#ah)" marker-start="url(#ah)"/>`);
  b.push(T(240, 84, "127.0.0.1:8766 (막히면 8767)", { size: 11.5, fill: K.mute }));
  b.push(box(110, 96, 240, 50, ["다리 katago_bridge.py", "python 으로 켬 · 표준 라이브러리만"], { fill: K.cream, stroke: K.gold }));
  b.push(`<line x1="230" y1="148" x2="230" y2="174" stroke="${K.mute}" stroke-width="1.8" marker-end="url(#ah)" marker-start="url(#ah)"/>`);
  b.push(box(130, 176, 200, 46, ["katago.exe", "v1.18.1 · OpenCL"], { fill: "#2f2a22", stroke: "#2f2a22", color: "#fff", color2: "#e8dcc0" }));
  b.push(A(190, 224, 116, 258), A(270, 224, 344, 258));
  b.push(box(14, 260, 206, 76, ["사람 흉내 모델", "humanv0 · katago_play.cfg", "rank_1d → 「아마 1~2단」"], { fill: "#fff", stroke: K.green, sw: 2, color: K.green }));
  b.push(box(240, 260, 206, 76, ["보통 모델", "kata1-b18 · katago_review.cfg", "최강으로 읽기"], { fill: "#fff", stroke: K.blue, sw: 2, color: K.blue }));
  b.push(box(14, 346, 206, 34, ["→ 대국 상대"], { fill: K.soft, size: 13, color: K.green }));
  b.push(box(240, 346, 206, 34, ["→ 대국 뒤 복기 · 승률 그래프"], { fill: K.soft, size: 13, color: K.blue }));
  b.push(T(W / 2, 402, "다리가 꺼져 있으면 「AI 준비 중」 — 사람끼리 두기만 돼요", { anchor: "middle", size: 12, fill: K.mute }));
  return doc(W, 416, "KataGo 다리 — 대국실이 127.0.0.1:8766 의 다리를 거쳐 katago.exe 와 이야기하고, 사람 흉내 모델은 대국, 보통 모델은 복기에 씀", b);
};

// ═══ 바둑 부록 ② SGF 좌표 a~s 와 교재 좌표 A~T · 1~19 ═══
FILES["baduk/appendix-a-tools/img/a-02.svg"] = () => {
  const C = 17, L = 40, Tp = 40, N = 19, BW = C * 18;
  const W = L * 2 + BW + 4, X = i => L + i * C, Y = j => Tp + j * C;
  const b = [R(L - 16, Tp - 16, BW + 32, BW + 32, K.board, { rx: 4 })];
  for (let i = 0; i < N; i++) {
    b.push(`<line x1="${X(i)}" y1="${Y(0)}" x2="${X(i)}" y2="${Y(18)}" stroke="${K.ink}" stroke-width="${i % 18 ? .7 : 1.4}"/>`);
    b.push(`<line x1="${X(0)}" y1="${Y(i)}" x2="${X(18)}" y2="${Y(i)}" stroke="${K.ink}" stroke-width="${i % 18 ? .7 : 1.4}"/>`);
  }
  for (const i of [3, 9, 15]) for (const j of [3, 9, 15]) b.push(`<circle cx="${X(i)}" cy="${Y(j)}" r="2.4" fill="${K.ink}"/>`);
  const sgf = "abcdefghijklmnopqrs", cols = "ABCDEFGHJKLMNOPQRST";
  for (let i = 0; i < N; i++) {
    b.push(T(X(i), Tp - 22, sgf[i], { anchor: "middle", size: 10.5, fill: K.blue, bold: true }));
    b.push(T(X(i), Y(18) + 31, cols[i], { anchor: "middle", size: 10.5 }));
    b.push(T(L - 26, Y(i) + 4, sgf[i], { anchor: "middle", size: 10.5, fill: K.blue, bold: true }));
    b.push(T(L + BW + 26, Y(i) + 4, String(19 - i), { anchor: "middle", size: 10.5 }));
  }
  const mv = [["pd", 1], ["dp", 2], ["pq", 3], ["dd", 4]];
  mv.forEach(([c, n]) => {
    const i = sgf.indexOf(c[0]), j = sgf.indexOf(c[1]), bk = n % 2 === 1;
    b.push(stone(X(i), Y(j), 7.8, bk), T(X(i), Y(j) + 4, String(n), { anchor: "middle", size: 10, bold: true, fill: bk ? "#fff" : "#111" }));
  });
  const ly = Y(18) + 50;
  const rows = [["B[pd]", "흑 1", "Q16"], ["W[dp]", "백 2", "D4"], ["B[pq]", "흑 3", "Q3"], ["W[dd]", "백 4", "D16"]];
  b.push(R(14, ly, W - 28, 92, "#fff", { stroke: K.line }));
  b.push(T(28, ly + 20, "SGF (파랑, 왼쪽 위부터)", { size: 12, bold: true, fill: K.blue }), T(W - 28, ly + 20, "교재 (가로 A~T · 세로 아래부터)", { anchor: "end", size: 12, bold: true }));
  rows.forEach(([a, n, c], k) => {
    const x = 28 + (k % 2) * ((W - 56) / 2), y = ly + 44 + ((k / 2) | 0) * 26;
    b.push(T(x, y, a, { size: 13, bold: true, fill: K.blue }), T(x + 58, y, n + " = " + c, { size: 13 }));
  });
  return doc(W, ly + 104, "SGF 좌표와 교재 좌표 — pd 는 Q16, dp 는 D4, pq 는 Q3, dd 는 D16", b);
};

// ═══ 바둑 부록 ③ 사활 · 끝내기 문제가 만들어지는 길 ═══
FILES["baduk/appendix-a-tools/img/a-03.svg"] = () => {
  const W = 460, cw = 206, xL = 16, xR = 238;
  const b = [T(xL + cw / 2, 24, "사활 269문제", { anchor: "middle", bold: true, size: 15, fill: K.red }), T(xR + cw / 2, 24, "끝내기 180문제", { anchor: "middle", bold: true, size: 15, fill: K.green })];
  const col = (x, items) => {
    let y = 38;
    items.forEach(([lines, kind], i) => {
      const h = lines.length > 1 ? 46 : 32;
      const st = kind === "made" ? { fill: "#e9e4da", stroke: "#9a8f7a", dash: "5 3" } : kind === "src" ? { fill: K.cream, stroke: K.gold, sw: 2 } : kind === "end" ? { fill: K.soft, stroke: K.line } : { fill: "#fff" };
      b.push(box(x, y, cw, h, lines, Object.assign({ size: 13, size2: 11.5 }, st)));
      y += h;
      if (i < items.length - 1) { b.push(A(x + cw / 2, y + 1, x + cw / 2, y + 17)); y += 19; }
    });
  };
  col(xL, [[["find_tsumego.js", "귀 · 변 모양을 무작위로 찾기"]], [["merge_*.js · derive_easy.js", "급 매기기 · 유단 · 입문"]], [["tsumego_src.js", "문제 목록(손으로 쓴 것 + 모은 것)"], "src"], [["build_tsumego.js", "정답 수순을 끝까지 읽기"]], [["hall/tsumego_data.js", "만든 파일 — 손대지 않기"], "made"], [["대청 「오늘의 사활」"], "end"]]);
  col(xR, [[["find_yose.js", "작은 판에 경계 긋기"]], [["merge_yose.js", "어려움 점수로 급 매기기"]], [["yose_src.js", "문제 목록"], "src"], [["build_yose.js + yose_solver.js", "집 계산까지 끝까지 읽기"]], [["hall/yose_data.js", "만든 파일 — 손대지 않기"], "made"], [["대청 「오늘의 끝내기」"], "end"]]);
  b.push(T(W / 2, 412, "고칠 때는 노란 칸(*_src.js)을 고치고 build_*.js 를 다시 돌려요", { anchor: "middle", size: 12, bold: true, fill: K.gold }));
  return doc(W, 426, "사활 · 끝내기 문제가 만들어지는 길 — 찾기 → 모으기 → *_src.js → build_*.js → *_data.js(만든 파일) → 대청", b);
};

// ═══ 장기 08 — 할아버지 단계 사다리 + 4주 ═══
FILES["janggi/08-plan/img/08-01.svg"] = () => {
  const W = 460;
  const b = [T(16, 24, "하루 20분", { bold: true, size: 15 })];
  // 하루 20분 막대
  b.push(R(100, 10, 170, 22, K.green, { rx: 4 }), T(185, 26, "공부 10분 · 교재", { anchor: "middle", size: 12, bold: true, fill: "#fff" }));
  b.push(R(272, 10, 170, 22, K.red, { rx: 4 }), T(357, 26, "연습 10분 · 대국 · 박보", { anchor: "middle", size: 12, bold: true, fill: "#fff" }));
  // 사다리
  const steps = [["1 새싹", "한 수 앞만"], ["2 동네 꼬마", "두 수 앞 함정"], ["3 동네 형", "세 수 앞"], ["4 할아버지", "2초 깊이 읽기"]];
  const sw = 100, sh = 40, bx = 16, base = 250;
  steps.forEach(([n, d], i) => {
    const x = bx + i * (sw + 8), y = base - (i + 1) * sh;
    b.push(R(x, y, sw, base - y, i === 3 ? "#f2d6d2" : ["#e4efe8", "#d6e8dc", "#c7dfcf", ""][i], { stroke: i === 3 ? K.red : K.green, sw: 1.6, rx: 4 }));
    b.push(T(x + sw / 2, y + 20, n, { anchor: "middle", size: 13, bold: true, fill: i === 3 ? K.red : K.green }), T(x + sw / 2, y + 36, d, { anchor: "middle", size: 11, fill: K.mute }));
    if (i < 3) {
      const ax = x + sw - 6, ay = y - 8;
      b.push(`<path d="M${ax - 30} ${ay + 2} Q ${ax + 4} ${ay - 22} ${ax + 22} ${ay - 30}" fill="none" stroke="${K.gold}" stroke-width="1.8" marker-end="url(#ah)"/>`);
      b.push(T(ax - 36, ay - 12, "3판 2승", { size: 11, bold: true, fill: K.gold }));
    }
  });
  b.push(R(bx + 3 * (sw + 8) + 6, 62, sw - 12, 28, "#2f2a22", { rx: 5 }), T(bx + 3 * (sw + 8) + sw / 2, 81, "그다음 FSF", { anchor: "middle", size: 11.5, bold: true, fill: "#fff" }));
  // 4주
  const wy = base + 16, ww = (W - 32 - 18) / 4;
  const wk = [["1주", "01 말 · 02 규칙", "1단계 한 판"], ["2주", "03 상차림 · 05 박보", "1단계 이기기"], ["3주", "04 전술", "2단계(추천 써도 됨)"], ["4주", "06 끝내기 · 07", "2단계 → 3단계 도전"]];
  wk.forEach(([a, c, d], i) => {
    const x = 16 + i * (ww + 6);
    b.push(R(x, wy, ww, 70, "#fff", { stroke: K.line }));
    b.push(T(x + ww / 2, wy + 18, a, { anchor: "middle", bold: true, fill: K.mute, size: 13 }), T(x + ww / 2, wy + 38, c, { anchor: "middle", size: 11 }), T(x + ww / 2, wy + 58, d, { anchor: "middle", size: 11, bold: true, fill: K.green }));
  });
  b.push(T(W / 2, wy + 92, "지면 무르기로 다른 수 → 그래도 어려우면 한 단계 내려도 괜찮아요", { anchor: "middle", size: 12, fill: K.mute }));
  return doc(W, wy + 106, "장기 연습 계획 — 하루 20분(공부 10 · 연습 10), 할아버지 1~4단계는 3판 2승이면 한 단계 위, 4주 차림", b);
};

// ═══ 오목 06 — 하루 20분 · 4주 · 세기 올리기 ═══
FILES["omok/06-plan/img/06-d1.svg"] = () => {
  const W = 460, x0 = 16, bw = W - 32;
  const b = [T(16, 24, "하루 20분쯤", { bold: true, size: 15 }), T(W - 16, 24, "자주 하는 게 많이 하는 것보다 좋아요", { anchor: "end", size: 12, fill: K.mute })];
  const parts = [["5분", "틀린 모양 다시 보기", 5, K.gold], ["5분", "묘수풀이", 5, K.blue], ["10분", "한 판 + 되짚기", 10, K.green]];
  let x = x0;
  parts.forEach(([m, t, v, col]) => { const w = bw * v / 20; b.push(R(x + 1, 36, w - 2, 46, col, { rx: 4 }), T(x + w / 2, 55, m, { anchor: "middle", bold: true, fill: "#fff" }), T(x + w / 2, 73, t, { anchor: "middle", size: 11.5, fill: "#fff" })); x += w; });
  const wy = 100, ww = (W - 32 - 18) / 4;
  const wk = [["1주", "다섯 · 사 · 삼", "알아보기", "자유룰 하루 2판"], ["2주", "사삼 만들기", "삼 · 사 막기", "묘수풀이 + 1판"], ["3주", "렌주룰 금수", "주형 이름", "흑 · 백 번갈아"], ["4주", "VCF 읽기", "금수 이용", "묘수풀이 + 되짚기"]];
  wk.forEach(([a, g1, g2, p], i) => {
    const xx = 16 + i * (ww + 6);
    b.push(R(xx, wy, ww, 92, "#fff", { stroke: K.line }));
    b.push(T(xx + ww / 2, wy + 20, a, { anchor: "middle", bold: true, size: 13, fill: K.mute }), T(xx + ww / 2, wy + 42, g1, { anchor: "middle", size: 11.5 }), T(xx + ww / 2, wy + 58, g2, { anchor: "middle", size: 11.5 }), T(xx + ww / 2, wy + 80, p, { anchor: "middle", size: 11, bold: true, fill: K.green }));
    if (i < 3) b.push(A(xx + ww + 1, wy + 46, xx + ww + 6, wy + 46));
  });
  const fy = wy + 108;
  b.push(R(14, fy, W - 28, 42, K.soft, { stroke: K.line }));
  b.push(T(W / 2, fy + 26, "세 판에 두 판쯤 이기면 한 단계 위 · 흑과 백을 둘 다 해 보기", { anchor: "middle", size: 12.5, bold: true }));
  return doc(W, fy + 54, "오목 연습 계획 — 하루 20분(다시 보기 5 · 묘수풀이 5 · 한 판 10), 4주 목표, 세 판에 두 판이면 한 단계 위", b);
};

for (const [rel, make] of Object.entries(FILES)) {
  const file = path.join(DOCS, rel);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, make());
  console.log("그림", rel);
}
