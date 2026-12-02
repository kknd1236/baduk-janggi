// 오목 교재 그림 만들기 + 검사: node docs/omok/tools/book_build.js
// 모든 판 그림(SVG)을 만들고, 교재 글의 주장(금수 · 사삼 · 막는 자리 · 이기는 수순 · 주형 좌표)을
// docs/hall/omok_rules.js 로 하나씩 확인한다. 하나라도 틀리면 끝 값 1.
"use strict";
const fs = require("fs"), path = require("path");
const R = require("../../hall/omok_rules.js");
const ROOT = path.join(__dirname, "..");

let checks = 0, fails = 0;
let current = "";
function ok(name, cond, extra) {
  checks++;
  if (!cond) { fails++; console.log("FAIL [" + current + "] " + name + (extra !== undefined ? " → " + JSON.stringify(extra) : "")); }
}
const same = (name, got, want) => ok(name, JSON.stringify(got) === JSON.stringify(want), { got, want });

// ── 판 다루기 ──
const list = s => (s || "").split(/\s+/).filter(Boolean);
const P = name => { const i = R.at(name); if (i < 0 || R.label(i) !== name) throw new Error("좌표 잘못: " + name); return i; };
const L = i => R.label(i);
const names = a => a.map(L).sort();
const sorted = s => list(s).sort();
function board(fig) {
  const b = new Int8Array(R.N2);
  for (const [s, c] of [[fig.b, 1], [fig.w, 2]]) for (const n of list(s)) { const i = P(n); if (b[i]) throw new Error("겹친 돌 " + n + " (" + current + ")"); b[i] = c; }
  return b;
}
const put = (b, n, c) => { const x = Int8Array.from(b); const i = P(n); if (x[i]) throw new Error("이미 돌이 있음 " + n); x[i] = c; return x; };
const forb = (b, n, c, rule) => R.forbidden(b, P(n), c, rule);
const shape = (b, n, c, rule) => R.shape(b, P(n), c, rule);
const wins = (b, n, c, rule) => !!R.winLine(b, P(n), c, rule);
const vcf = (b, c, rule, depth) => R.vcfShortest(b, c, rule, depth || 8);
const empties = b => { const a = []; for (let i = 0; i < R.N2; i++) if (!b[i]) a.push(i); return a; };
// 지금 그 판에 이미 다섯이 있으면 안 됨
function noFive(b) { for (let i = 0; i < R.N2; i++) if (b[i]) for (const d of R.DIRS) if (R.run(b, i, b[i], d).length >= 5) return false; return true; }
// n 에서 d 방향 줄의 다섯 자리 / 열린 삼을 늘리는 자리
const fivesDir = (b, n, d, rule) => names([...new Set(R.fivePointsDir(b, P(n), b[P(n)], rule, d).map(z => z.q))]);
const threeDir = (b, n, d, rule) => names(R.openThreeDir(b, P(n), b[P(n)], rule, d, 0));
const H = [1, 0], V = [0, 1];

// def 차례에서, 두고 나면 att 의 사 연속 승리가 없어지는 자리(다섯을 만드는 반격은 그 자리에서 끝나므로 포함)
function defences(b, att, rule) {
  const def = 3 - att, out = [];
  ok("막기 문제: 가만두면 상대가 이겨야 함", !!vcf(b, att, rule));
  for (const i of empties(b)) {
    if (R.forbidden(b, i, def, rule)) continue;
    if (R.winLine(b, i, def, rule)) { out.push(i); continue; }
    b[i] = def;
    const r = R.vcfShortest(b, att, rule, 8);
    b[i] = 0;
    if (!r) out.push(i);
  }
  return names(out);
}
// att 가 n 에 두면 def 가 무엇을 해도 att 가 이기는가(def 의 모든 응수 → att 의 사 연속)
function forcedAfter(b, n, att, rule) {
  const def = 3 - att, i = P(n);
  if (b[i] || R.forbidden(b, i, att, rule)) return false;
  if (R.winLine(b, i, att, rule)) return true;
  b[i] = att;
  let all = true;
  for (const d of empties(b)) {
    if (R.forbidden(b, d, def, rule)) continue;
    if (R.winLine(b, d, def, rule)) { all = false; break; }
    b[d] = def;
    const r = R.vcfShortest(b, att, rule, 8);
    b[d] = 0;
    if (!r) { all = false; break; }
  }
  b[i] = 0;
  return all;
}
// 사를 이어 부르는 수순 확인: line = "공격 방어 공격 …". 마지막 공격 수는 다섯.
// 마지막에 방어가 금수라 못 막는 경우는 blocked 로 따로 본다.
function sequence(b0, line, att, rule) {
  const b = Int8Array.from(b0), def = 3 - att, m = list(line);
  for (let k = 0; k < m.length; k += 2) {
    const a = P(m[k]);
    ok("수순 " + (k + 1) + " " + m[k] + " 둘 수 있음", !b[a] && !R.forbidden(b, a, att, rule));
    ok("수순 " + (k + 1) + " 때 방어 쪽 다섯 자리 없음(또는 그곳에 둠)", R.winPoints(b, def, rule).every(q => q === a) || !!R.winLine(b, a, att, rule));
    const five = !!R.winLine(b, a, att, rule);
    b[a] = att;
    if (k === m.length - 1) { ok("마지막 " + m[k] + " 는 다섯", five); return b; }
    ok("수순 " + (k + 1) + " " + m[k] + " 는 아직 다섯 아님", !five);
    const pts = R.fivePointsThrough(b, a, att, rule).filter(q => !b[q]);
    ok("수순 " + (k + 1) + " " + m[k] + " 는 사", pts.length >= 1, names(pts));
    const d = P(m[k + 1]);
    ok("수순 " + (k + 2) + " " + m[k + 1] + " 는 그 사를 막는 수", pts.indexOf(d) >= 0, names(pts));
    ok("수순 " + (k + 2) + " " + m[k + 1] + " 둘 수 있음", !b[d] && !R.forbidden(b, d, def, rule));
    b[d] = def;
  }
  return b;
}
// att 가 두면 이기는 첫 수(사 연속) 전부
function vcfFirst(b, att, rule) {
  const out = [];
  for (const f of R.fourMoves(b, att, rule)) {
    const x = Int8Array.from(b); x[f.m] = att;
    const pts = f.five.filter(q => !x[q] && R.winLine(x, q, att, rule));
    if (pts.length >= 2) { out.push(f.m); continue; }
    if (pts.length !== 1) continue;
    const d = pts[0];
    if (R.forbidden(x, d, 3 - att, rule)) { out.push(f.m); continue; }
    x[d] = 3 - att;
    if (!R.winLine(b, d, 3 - att, rule) && R.vcfShortest(x, att, rule, 8)) out.push(f.m);
  }
  return names(out);
}
// 사삼(또는 그보다 센 모양)을 만드는 자리 전부
function fourThreePoints(b, c, rule) {
  return names(empties(b).filter(i => { if (R.forbidden(b, i, c, rule)) return false; const s = R.shape(b, i, c, rule); return s.fours >= 1 && s.threes >= 1; }));
}

// ── 그림 ──
const C = 34;
const STAR = R.STARS;
const esc = s => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const FIGS = [];
var DEF0305 = ["H9", "J9", "K10", "M9"], DEFQ3 = ["J10", "K10", "K11", "N10"];
// fig: { b, w, x(금수 ×), o(좋은 자리 ○), t:{자리: 글자}, n:{자리: 수순 번호}, full, title }
function svg(fig, id) {
  const stones = new Map();
  for (const n of list(fig.b)) stones.set(n, 1);
  for (const n of list(fig.w)) stones.set(n, 2);
  const num = fig.n || {}, txt = fig.t || {};
  const used = [...stones.keys(), ...list(fig.x), ...list(fig.o), ...Object.keys(num), ...Object.keys(txt), ...list(fig.box)];
  const xy = n => { const i = P(n); return [i % 15, (i / 15) | 0]; };
  let x0 = 14, x1 = 0, y0 = 14, y1 = 0;
  for (const n of used) { const [x, y] = xy(n); x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  const grow = (a, z) => {
    a = Math.max(0, a - 1); z = Math.min(14, z + 1);
    while (z - a < 6) { if (a > 0) a--; if (z - a < 6 && z < 14) z++; }
    return [a, z];
  };
  if (fig.full) { x0 = 0; x1 = 14; y0 = 0; y1 = 14; } else { [x0, x1] = grow(x0, x1); [y0, y1] = grow(y0, y1); }
  const left = 34, top = 18, right = 18, bottom = 34;
  const w = left + (x1 - x0) * C + right, h = top + (y1 - y0) * C + bottom;
  const X = x => left + (x - x0) * C, Y = y => top + (y - y0) * C;
  const o = [];
  o.push(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" role="img" font-family="sans-serif">`);
  o.push(`<title>${esc(fig.title || "오목 그림 " + id)}</title>`);
  o.push(`<rect width="${w}" height="${h}" rx="5" fill="#e3bd6f"/>`);
  // 줄: 잘라 낸 쪽은 조금 더 뻗어 「이어진다」를 보인다
  const ext = (at, edge) => at === edge ? 0 : C * 0.35;
  for (let x = x0; x <= x1; x++) o.push(`<line x1="${X(x)}" y1="${Y(y0) - ext(y0, 0)}" x2="${X(x)}" y2="${Y(y1) + ext(y1, 14)}" stroke="#3a2a12" stroke-width="${x === 0 || x === 14 ? 2 : 0.8}"/>`);
  for (let y = y0; y <= y1; y++) o.push(`<line x1="${X(x0) - ext(x0, 0)}" y1="${Y(y)}" x2="${X(x1) + ext(x1, 14)}" y2="${Y(y)}" stroke="#3a2a12" stroke-width="${y === 0 || y === 14 ? 2 : 0.8}"/>`);
  for (const i of STAR) { const x = i % 15, y = (i / 15) | 0; if (x >= x0 && x <= x1 && y >= y0 && y <= y1) o.push(`<circle cx="${X(x)}" cy="${Y(y)}" r="3.5" fill="#3a2a12"/>`); }
  for (let x = x0; x <= x1; x++) o.push(`<text x="${X(x)}" y="${h - 6}" font-size="13" text-anchor="middle" fill="#3a2a12">${R.COLS[x]}</text>`);
  for (let y = y0; y <= y1; y++) o.push(`<text x="12" y="${Y(y) + 4.5}" font-size="13" text-anchor="middle" fill="#3a2a12">${15 - y}</text>`);
  if (fig.box) {   // 12-03: 네모 테두리(두 모서리 자리) — 04 「흑 3수는 5×5 안」
    const [[ax, ay], [bx, by]] = list(fig.box).map(xy), h2 = C / 2;
    o.push(`<rect x="${X(Math.min(ax, bx)) - h2}" y="${Y(Math.min(ay, by)) - h2}" width="${(Math.abs(bx - ax) + 1) * C}" height="${(Math.abs(by - ay) + 1) * C}" rx="6" fill="#fff4cf" fill-opacity=".35" stroke="#8a5a00" stroke-width="2" stroke-dasharray="6 4"/>`);
  }
  for (const [n, c] of stones) {
    const [x, y] = xy(n);
    o.push(`<circle cx="${X(x)}" cy="${Y(y)}" r="15" fill="${c === 1 ? "#181818" : "#fbfaf5"}" stroke="${c === 1 ? "#000" : "#4a4030"}" stroke-width="1"/>`);
  }
  // 수순 번호: 번호 자리의 돌 색은 n[자리] = [번호, 색]
  for (const n of Object.keys(num)) {
    const [x, y] = xy(n), [k, c] = num[n];
    if (stones.has(n)) throw new Error("번호 자리에 이미 돌 " + n + " " + id);
    o.push(`<circle cx="${X(x)}" cy="${Y(y)}" r="15" fill="${c === 1 ? "#181818" : "#fbfaf5"}" stroke="#c0281c" stroke-width="2"/>`);
    o.push(`<text x="${X(x)}" y="${Y(y) + 5.5}" font-size="15" font-weight="bold" text-anchor="middle" fill="${c === 1 ? "#fff" : "#111"}">${k}</text>`);
  }
  for (const n of list(fig.x)) {
    if (stones.has(n) || num[n]) throw new Error("× 자리에 돌 " + n + " " + id);
    const [x, y] = xy(n);
    o.push(`<path d="M${X(x) - 9} ${Y(y) - 9}L${X(x) + 9} ${Y(y) + 9}M${X(x) + 9} ${Y(y) - 9}L${X(x) - 9} ${Y(y) + 9}" stroke="#c0281c" stroke-width="4" stroke-linecap="round" fill="none"/>`);
  }
  for (const n of list(fig.o)) {
    if (stones.has(n) || num[n]) throw new Error("○ 자리에 돌 " + n + " " + id);
    const [x, y] = xy(n);
    o.push(`<circle cx="${X(x)}" cy="${Y(y)}" r="10" fill="#e3bd6f" stroke="#14663f" stroke-width="3.5"/>`);
  }
  for (const n of Object.keys(txt)) {
    if (stones.has(n) || num[n]) throw new Error("글자 자리에 돌 " + n + " " + id);
    const [x, y] = xy(n);
    o.push(`<circle cx="${X(x)}" cy="${Y(y)}" r="11" fill="#fff4cf" stroke="#8a5a00" stroke-width="1.5"/>`);
    o.push(`<text x="${X(x)}" y="${Y(y) + 5}" font-size="14" font-weight="bold" text-anchor="middle" fill="#3a2a12">${esc(txt[n])}</text>`);
  }
  o.push("</svg>");
  return o.join("\n") + "\n";
}
const CH = { "00": "00-history", "01": "01-rules", "02": "02-attack", "03": "03-defense", "04": "04-opening", "05": "05-tactics", "06": "06-plan" };
function figure(id, fig, check) {
  current = id;
  const b = board(fig);
  ok("그림에 이미 끝난 다섯이 없어야 함", fig.finished || noFive(b));
  if (check) check(b, fig);
  FIGS.push({ id, fig });
}

// ═══ 00 역사와 예절 ═══
figure("00-01", { full: true, t: { H8: "천" }, title: "15줄 판과 천원" }, () => {
  same("천원은 H8", P("H8"), 7 * 15 + 7);
  ok("화점 다섯 곳", R.STARS.length === 5 && R.STARS.indexOf(P("H8")) >= 0);
});

// ═══ 01 규칙 ═══
figure("01-01", { full: true, b: "H8", t: { D12: "점", M12: "점", D4: "점", M4: "점" }, title: "화점과 천원" }, () => {
  same("화점 좌표", names(R.STARS), sorted("D4 D12 H8 M4 M12"));
});
figure("01-02", { b: "F8 G8 H8 J8", w: "F9 G9 H9 G7", o: "K8 E8", title: "가로 다섯" }, b => {
  for (const r of ["free", "renju", "korean"]) for (const n of ["E8", "K8"]) ok("다섯 " + n + " " + r, wins(b, n, 1, r));
});
figure("01-03", { b: "F6 G7 H8 J9", w: "G8 H9 J8 F7", o: "E5 K10", title: "대각선 다섯" }, b => {
  for (const n of ["E5", "K10"]) ok("대각선 다섯 " + n, wins(b, n, 1, "free"));
});
// 사의 세 가지
figure("01-04", { b: "F11 G11 H11 J11 F8 G8 H8 J8 F5 G5 J5 K5", w: "E8", o: "E11 K11 K8 H5", title: "열린 사, 닫힌 사, 띈 사" }, b => {
  same("열린 사의 다섯 자리", fivesDir(b, "F11", H, "renju"), sorted("E11 K11"));
  same("닫힌 사의 다섯 자리", fivesDir(b, "F8", H, "renju"), sorted("K8"));
  same("띈 사의 다섯 자리", fivesDir(b, "F5", H, "renju"), sorted("H5"));
});
figure("01-05", { b: "G11 H11 J11 F8 H8 J8 G5 H5 J5", w: "F5", o: "F11 K11 G8", title: "열린 삼, 띈 삼, 닫힌 삼" }, b => {
  same("열린 삼 → 열린 사 자리", threeDir(b, "H11", H, "renju"), sorted("F11 K11"));
  same("띈 삼 → 열린 사 자리", threeDir(b, "H8", H, "renju"), sorted("G8"));
  same("닫힌 삼은 열린 삼 아님", threeDir(b, "H5", H, "renju"), []);
});
// 삼삼
figure("01-06", { b: "F8 G8 H6 H7", x: "H8", title: "삼삼" }, b => {
  same("H8 렌주 삼삼", forb(b, "H8", 1, "renju"), "33");
  same("H8 자유룰 금수 없음", forb(b, "H8", 1, "free"), null);
  same("H8 일반룰 삼삼", forb(b, "H8", 1, "korean"), "33");
  same("열린 삼 둘", shape(b, "H8", 1, "renju").threes, 2);
});
figure("01-07", { b: "E8 F8 G8 H5 H6 H7", w: "D8 H4", x: "H8", title: "사사" }, b => {
  same("H8 사사", forb(b, "H8", 1, "renju"), "44");
  same("사 둘", shape(b, "H8", 1, "renju").fours, 2);
  same("일반룰은 둘 수 있음", forb(b, "H8", 1, "korean"), null);
  ok("일반룰 H8 은 이기는 수", forcedAfter(b, "H8", 1, "korean"));
});
figure("01-08", { b: "D8 F8 G8 K8", x: "H8", title: "한 줄 사사" }, b => {
  same("한 줄 사사", forb(b, "H8", 1, "renju"), "44");
  const x = put(b, "H8", 1);
  same("다섯 자리 E8 · J8", fivesDir(x, "H8", H, "renju"), sorted("E8 J8"));
});
figure("01-09", { b: "C8 D8 E8 G8 H8", x: "F8", title: "장목" }, b => {
  same("F8 장목", forb(b, "F8", 1, "renju"), "overline");
  ok("렌주 흑 장목은 승 아님", !wins(b, "F8", 1, "renju"));
  ok("자유룰은 장목도 승", wins(b, "F8", 1, "free"));
  ok("일반룰은 둘 수 있으나 승 아님", forb(b, "F8", 1, "korean") === null && !wins(b, "F8", 1, "korean"));
});
figure("01-10", { b: "D8 E8 F8 G8 H6 H7 F10 G9", o: "H8", title: "다섯이 금수보다 먼저" }, b => {
  ok("H8 다섯", wins(b, "H8", 1, "renju"));
  same("다섯이면 금수 아님", forb(b, "H8", 1, "renju"), null);
  const x = Int8Array.from(b); x[P("D8")] = 0;
  same("가로 다섯이 없었다면 금수였음", forb(x, "H8", 1, "renju"), "33");
});
figure("01-11", { b: "F8 G8 H6 H7 J5 J6 J7 J9 J10", w: "D8", x: "J8", o: "H8", title: "거짓 금수" }, b => {
  same("J8 은 장목", forb(b, "J8", 1, "renju"), "overline");
  same("H8 은 둘 수 있음(거짓 삼삼)", forb(b, "H8", 1, "renju"), null);
  same("H8 열린 삼은 하나", shape(b, "H8", 1, "renju").threes, 1);
  const x = Int8Array.from(b); for (const n of list("J5 J6 J7 J9 J10")) x[P(n)] = 0;
  same("J 줄 돌이 없으면 삼삼", forb(x, "H8", 1, "renju"), "33");
  const y = put(b, "H8", 1);
  same("가로는 J8 이 막혀 삼이 아님", threeDir(y, "H8", H, "renju"), []);
});
figure("01-12", { w: "F8 G8 H6 H7", o: "H8", title: "백은 삼삼이 돼요" }, b => {
  same("렌주 백 금수 없음", forb(b, "H8", 2, "renju"), null);
  ok("렌주 백 H8 삼삼은 이김", forcedAfter(b, "H8", 2, "renju"));
  same("일반룰 백도 삼삼 금지", forb(b, "H8", 2, "korean"), "33");
});
figure("01-13", { w: "C8 D8 E8 G8 H8", o: "F8", title: "백의 장목" }, b => {
  ok("렌주 백 장목 승", wins(b, "F8", 2, "renju"));
  ok("일반룰 백 장목 승 아님", !wins(b, "F8", 2, "korean"));
  same("일반룰 백 장목 둘 수는 있음", forb(b, "F8", 2, "korean"), null);
});
// 01 문제
figure("01-q1", { b: "E8 F8 G8 H6 H7", w: "D8", t: { H8: "가" }, title: "문제 1" }, b => {
  same("가 = 금수 아님", forb(b, "H8", 1, "renju"), null);
  const s = shape(b, "H8", 1, "renju"); same("가 = 사삼", [s.fours, s.threes], [1, 1]);
});
figure("01-q2", { b: "F6 G7 J8 K8", t: { H8: "나" }, title: "문제 2" }, b => {
  same("나 = 삼삼", forb(b, "H8", 1, "renju"), "33");
});
figure("01-q3", { b: "H5 H6 H7 H9 H10", w: "G5 G6 G7 G9", t: { H8: "다" }, title: "문제 3" }, b => {
  same("다 = 장목", forb(b, "H8", 1, "renju"), "overline");
  ok("자유룰이면 승", wins(b, "H8", 1, "free"));
  ok("일반룰은 승 아님, 둘 수 있음", !wins(b, "H8", 1, "korean") && forb(b, "H8", 1, "korean") === null);
});

// ═══ 02 공격 ═══
figure("02-01", { b: "G8 H8 J8", o: "F8 K8", title: "열린 삼은 다음에 열린 사" }, b => {
  same("열린 사가 되는 자리", threeDir(b, "H8", H, "renju"), sorted("F8 K8"));
  for (const n of ["F8", "K8"]) ok(n + " 열린 사", shape(b, n, 1, "renju").openFour);
});
figure("02-02", { b: "E5 F6 G7 J8 K8", w: "D4", o: "H8", title: "사삼 자리" }, b => {
  for (const r of ["free", "renju", "korean"]) {
    same("H8 둘 수 있음 " + r, forb(b, "H8", 1, r), null);
    const s = shape(b, "H8", 1, r); same("H8 사삼 " + r, [s.five, s.fours, s.openFour, s.threes], [false, 1, false, 1]);
    ok("H8 두면 이김 " + r, forcedAfter(b, "H8", 1, r));
  }
  same("사삼 자리는 H8 하나", fourThreePoints(b, 1, "renju"), ["H8"]);
});
figure("02-03", { b: "E5 F6 G7 J8 K8", w: "D4", n: { H8: [1, 1], J9: [2, 2], G8: [3, 1], F8: [4, 2], L8: [5, 1] }, title: "사삼으로 이기는 수순" }, b => {
  sequence(b, "H8 J9 G8 F8 L8", 1, "renju");
  const x = put(put(b, "H8", 1), "J9", 2);
  ok("3 = G8 은 열린 사", shape(x, "G8", 1, "renju").openFour);
  same("3 의 다섯 자리", fivesDir(put(x, "G8", 1), "G8", H, "renju"), sorted("F8 L8"));
});
figure("02-04", { w: "E11 F10 G9 H5 H6 H7", b: "D12 H4", o: "H8", title: "백의 사사" }, b => {
  const s = shape(b, "H8", 2, "renju"); same("백 H8 사사", s.fours, 2);
  same("렌주 백 금수 없음", forb(b, "H8", 2, "renju"), null);
  ok("백 H8 이김", forcedAfter(b, "H8", 2, "renju"));
  const x = Int8Array.from(b); for (let i = 0; i < R.N2; i++) if (x[i]) x[i] = 3 - x[i];
  same("같은 모양 흑은 사사 금수", forb(x, "H8", 1, "renju"), "44");
  same("일반룰은 흑도 둘 수 있음", forb(x, "H8", 1, "korean"), null);
});
figure("02-05", { b: "F10 G9 H6 H7", o: "H8", title: "자유룰 삼삼 공격" }, b => {
  same("자유룰 삼삼 둘 수 있음", forb(b, "H8", 1, "free"), null);
  same("열린 삼 둘", shape(b, "H8", 1, "free").threes, 2);
  ok("자유룰 H8 이김", forcedAfter(b, "H8", 1, "free"));
  same("렌주 흑은 금수", forb(b, "H8", 1, "renju"), "33");
  same("일반룰도 금수", forb(b, "H8", 1, "korean"), "33");
  const x = Int8Array.from(b); for (let i = 0; i < R.N2; i++) if (x[i]) x[i] = 2;
  ok("렌주 백은 이김", forcedAfter(x, "H8", 2, "renju"));
});
figure("02-06", { b: "E6 F6 G6 E8 F8 G8 H7", w: "D6 D8 F5 F9", t: { H6: "가", H8: "나" }, title: "사삼 유도" }, b => {
  for (const r of ["renju", "korean", "free"]) {
    let s = shape(b, "H8", 1, r); same("처음 H8 은 사 하나뿐 " + r, [s.fours, s.threes], [1, 0]);
    same("처음엔 사삼 자리 없음 " + r, fourThreePoints(b, 1, r), []);
    const x = put(put(b, "H6", 1), "J6", 2);
    s = shape(x, "H8", 1, r); same("가 다음 H8 은 사삼 " + r, [s.fours, s.threes], [1, 1]);
  }
});
figure("02-07", { b: "E6 F6 G6 E8 F8 G8 H7", w: "D6 D8 F5 F9", n: { H6: [1, 1], J6: [2, 2], H8: [3, 1], J8: [4, 2], H9: [5, 1], H5: [6, 2], H10: [7, 1] }, title: "사삼 유도 수순" }, b => {
  sequence(b, "H6 J6 H8 J8 H9 H5 H10", 1, "renju");
  const x = put(put(put(put(b, "H6", 1), "J6", 2), "H8", 1), "J8", 2);
  ok("5 = H9 는 열린 사", shape(x, "H9", 1, "renju").openFour);
});
figure("02-q1", { b: "E7 F7 G8 G9 G10", w: "G11", title: "문제 1" }, b => {
  same("문제 1 답은 G7 하나", fourThreePoints(b, 1, "renju"), ["G7"]);
  ok("G7 이김", forcedAfter(b, "G7", 1, "renju"));
});
figure("02-q2", { w: "G9 H9 J7 J8", b: "F8 G8 K11 E10", title: "문제 2" }, b => {
  same("J9 백 삼삼", shape(b, "J9", 2, "renju").threes, 2);
  ok("J9 백 이김", forcedAfter(b, "J9", 2, "renju"));
  ok("흑은 지금 이길 수가 없음", R.winPoints(b, 1, "renju").length === 0);
  same("일반룰이면 J9 금수", forb(b, "J9", 2, "korean"), "33");
});
figure("02-q3", { b: "E10 F10 G8 G9 K7 K8 K9 L6 M6", w: "K10", t: { G10: "가", K6: "나" }, title: "문제 3" }, b => {
  same("가 = 삼삼", forb(b, "G10", 1, "renju"), "33");
  same("나 = 금수 아님", forb(b, "K6", 1, "renju"), null);
  const s = shape(b, "K6", 1, "renju"); same("나 = 사삼", [s.fours, s.threes], [1, 1]);
  ok("나 두면 이김", forcedAfter(b, "K6", 1, "renju"));
});

// ═══ 03 방어 ═══
figure("03-01", { b: "G8 H8 J8", o: "F8 K8", title: "열린 삼 막기" }, b => {
  same("막는 자리 두 곳", defences(b, 1, "renju"), sorted("F8 K8"));
});
figure("03-02", { b: "F8 H8 J8", o: "E8 G8 K8", title: "띈 삼 막기" }, b => {
  same("막는 자리 세 곳", defences(b, 1, "renju"), sorted("E8 G8 K8"));
});
figure("03-03", { b: "E8 F8 G8 H8", w: "D8 E7 F7 G9", o: "J8", title: "닫힌 사 막기" }, b => {
  same("다섯 자리 하나", names(R.winPoints(b, 1, "renju")), ["J8"]);
  same("막는 자리 하나", defences(b, 1, "renju"), ["J8"]);
});
figure("03-04", { b: "G8 H8 J8", w: "F8", title: "닫힌 삼은 급하지 않음" }, b => {
  ok("닫힌 삼만으로는 사 연속 승리 없음", !vcf(b, 1, "renju"));
});
figure("03-05", { b: "F6 G7 H8 K9 L9", w: "E5", t: { J9: "급" }, title: "사삼이 될 자리를 미리 막기" }, b => {
  same("흑 사삼 자리", fourThreePoints(b, 1, "renju"), ["J9"]);
  const d = defences(b, 1, "renju");
  ok("J9 은 막는 자리", d.indexOf("J9") >= 0, d);
  same("막는 자리 전부", d, DEF0305);
});
figure("03-06", { b: "G8 H8 J8", w: "D5 E5 F5", o: "G5", title: "내 사가 먼저" }, b => {
  ok("백은 G5 열린 사로 이긴다", shape(b, "G5", 2, "renju").openFour && forcedAfter(b, "G5", 2, "renju"));
  ok("백 차례: 흑 삼이 있어도 백이 이김", !!vcf(b, 2, "renju"));
});
figure("03-07", { b: "F8 G8 H6 H7 C13", w: "D12 E11 F10", n: { G9: [1, 2] }, x: "H8", title: "금수를 이용한 방어와 반격" }, b => {
  same("흑 H8 삼삼", forb(b, "H8", 1, "renju"), "33");
  const x = put(b, "G9", 2);
  same("백 사의 다섯 자리는 H8 하나", names(R.winPoints(x, 2, "renju")), ["H8"]);
  same("H8 은 여전히 흑 금수", forb(x, "H8", 1, "renju"), "33");
  ok("흑은 지금 다섯 자리 없음", R.winPoints(x, 1, "renju").length === 0);
  ok("백 승리 수순", !!vcf(b, 2, "renju"));
  same("자유룰이면 흑이 H8 로 막을 수 있음", forb(x, "H8", 1, "free"), null);
});
figure("03-q1", { b: "H6 H8 H9", w: "G7 J9", title: "문제 1" }, b => {
  same("답 세 곳", defences(b, 1, "renju"), sorted("H5 H7 H10"));
});
figure("03-q2", { b: "E5 F6 G7 H8", w: "D4 F5 G6", title: "문제 2" }, b => {
  same("답 J9 하나", defences(b, 1, "renju"), ["J9"]);
});
figure("03-q3", { b: "K7 K8 K9 L10 M10", w: "K6", title: "문제 3" }, b => {
  same("흑 사삼 자리 K10 하나", fourThreePoints(b, 1, "renju"), ["K10"]);
  const d = defences(b, 1, "renju");
  ok("K10 은 답", d.indexOf("K10") >= 0);
  same("답 전부", d, DEFQ3);
});

// 12-03: 두 줄이 만날 점에 먼저 — 흑 G8 H8(가로) · K10 K11(세로)이 만나는 K8. 백 L7 M6 과 이어짐
figure("03-08", { b: "G8 H8 K10 K11", w: "L7 M6", o: "K8", title: "멀리서 미리 막기 — 흑 두 줄이 만나는 K8에 백이 먼저" }, b => {
  const s = shape(b, "K8", 1, "free");
  ok("흑 K8 은 삼 둘(자유룰 삼삼)", s.threes >= 2, s);
  ok("흑 K8 은 렌주룰에선 금수", forb(b, "K8", 1, "renju"));
  const x = put(b, "K8", 2);
  ok("백 K8 은 백 돌 셋으로 이어짐", R.run(x, P("K8"), 2, [1, -1]).length === 3 || R.run(x, P("K8"), 2, [1, 1]).length === 3);
  ok("백 K8 뒤 흑에게 삼삼 · 사삼 자리 없음(자유룰)", empties(x).every(i => { const t = R.shape(x, i, 1, "free"); return t.five || (t.threes + t.fours) < 2; }));
});

// ═══ 04 포석 ═══
// 26주형: 흑 1 = H8, 백 2 = H9(직접) · J9(간접), 흑 3 = 아래 13곳
const DIRECT = "H10 J10 K10 J9 K9 J8 K8 H7 J7 K7 H6 J6 K6".split(" ");
const INDIRECT = "K10 K9 K8 K7 K6 J8 J7 J6 H7 H6 G7 G6 F6".split(" ");
const DNAME = "한성 계월 소성 화월 잔월 우월 금성 송월 구월 신월 서성 산월 유성".split(" ");
const INAME = "장성 협월 항성 수월 유성 운월 포월 람월 은월 명성 사월 명월 혜성".split(" ");
// 3수 13곳이 대칭으로 겹치지 않고 5×5 안의 빈 23곳을 모두 덮는지
function openingCheck(list13, white, mirror) {
  const all = new Set();
  for (const n of list13) {
    const i = P(n), dx = i % 15 - 7, dy = ((i / 15) | 0) - 7;
    ok("5×5 안 " + n, Math.abs(dx) <= 2 && Math.abs(dy) <= 2);
    const [mx, my] = mirror(dx, dy);
    for (const j of [i, R.idx(7 + mx, 7 + my)]) all.add(j);
    const k = R.idx(7 + mx, 7 + my);
    ok("거울 짝이 목록에 따로 없음 " + n, k === i || list13.indexOf(L(k)) < 0);
  }
  ok("목록 13개", new Set(list13).size === 13);
  ok("23곳을 모두 덮음", all.size === 23 && !all.has(P("H8")) && !all.has(P(white)), all.size);
}
const letters = (arr) => { const t = {}; arr.forEach((n, i) => t[n] = String(i + 1)); return t; };
figure("04-01", { b: "H8", n: { H9: [2, 2] }, t: letters(DIRECT), title: "직접주형 3수 자리" }, () => {
  openingCheck(DIRECT, "H9", (dx, dy) => [-dx, dy]);
  same("화월 = 직접 4번 = J9", [DNAME[3], DIRECT[3]], ["화월", "J9"]);
});
figure("04-02", { b: "H8", n: { J9: [2, 2] }, t: letters(INDIRECT), title: "간접주형 3수 자리" }, () => {
  openingCheck(INDIRECT, "J9", (dx, dy) => [-dy, -dx]);   // H8-J9 대각선 거울
  same("포월 = 간접 7번 = J7", [INAME[6], INDIRECT[6]], ["포월", "J7"]);
});
// 12-03: 처음 세 수 — 백 2는 천원 둘레 8곳(직접 · 간접), 흑 3은 5×5 안
figure("04-09", { b: "H8", t: { H9: "직", G8: "직", J8: "직", H7: "직", G9: "간", J9: "간", G7: "간", J7: "간" }, box: "F10 K6", title: "처음 세 수 — 백 2 자리(직접 · 간접)와 흑 3의 5×5 네모" }, () => {
  ok("천원 H8", P("H8") === 7 * 15 + 7);
});
figure("04-03", { n: { H8: [1, 1], H9: [2, 2], J9: [3, 1] }, title: "화월" }, () => {
  same("화월 3수", DIRECT[DNAME.indexOf("화월")], "J9");
});
figure("04-04", { n: { H8: [1, 1], J9: [2, 2], J7: [3, 1] }, title: "포월" }, () => {
  same("포월 3수", INDIRECT[INAME.indexOf("포월")], "J7");
});
figure("04-05", { n: { H8: [1, 1], H9: [2, 2], H10: [3, 1] }, title: "한성" }, () => same("한성 3수", DIRECT[DNAME.indexOf("한성")], "H10"));
figure("04-06", { n: { H8: [1, 1], H9: [2, 2], K6: [3, 1] }, title: "직접주형 유성" }, () => same("유성(직접) 3수", DIRECT[DNAME.indexOf("유성")], "K6"));
figure("04-07", { n: { H8: [1, 1], J9: [2, 2], F6: [3, 1] }, title: "혜성" }, () => same("혜성 3수", INDIRECT[INAME.indexOf("혜성")], "F6"));
figure("04-08", { b: "H8 J9", w: "H9", o: "H7 G7", title: "화월의 흑 돌 잇는 방향" }, b => {
  // 흑 H8 · J9 대각선이 아래로 늘어날 자리 G7 이 비어 있고, 거기 두면 대각선 열린 삼 — 모양 설명 확인
  same("G7 은 열린 삼 하나", shape(b, "G7", 1, "renju").threes, 1);
});
figure("04-q1", { n: { H8: [1, 1], H9: [2, 2], J7: [3, 1] }, title: "문제" }, () => {
  same("직접 9번 = 구월", DNAME[DIRECT.indexOf("J7")], "구월");
});
figure("04-q2", { n: { H8: [1, 1], G9: [2, 2], G7: [3, 1] }, title: "문제: 돌려 보기" }, () => {
  // 좌우를 뒤집으면 H8 · J9 · J7 = 포월
  const m = n => { const i = P(n); return L(R.idx(14 - i % 15, (i / 15) | 0)); };
  same("뒤집으면 포월", [m("H8"), m("G9"), m("G7")], ["H8", "J9", "J7"]);
});

// ═══ 05 중급 전술 ═══
figure("05-01", { b: "J10 K10 L10 H7 H9 E8 F8", w: "M10 H11", t: { H10: "가", H8: "나" }, title: "VCF 문제 모양" }, b => {
  same("처음 H8(나)은 흑 삼삼", forb(b, "H8", 1, "renju"), "33");
  const x = put(put(b, "H10", 1), "G10", 2);
  same("H10-G10 뒤에는 H8 금수 아님", forb(x, "H8", 1, "renju"), null);
  const s = shape(x, "H8", 1, "renju"); same("그때 H8 은 사삼", [s.fours, s.threes], [1, 1]);
  const v = vcf(b, 1, "renju");
  ok("VCF 가장 짧게 흑 세 수(열린 사까지)", v && v.n === 3, v && { n: v.n, line: v.line.map(L) });
});
figure("05-02", { b: "J10 K10 L10 H7 H9 E8 F8", w: "M10 H11", n: { H10: [1, 1], G10: [2, 2], H8: [3, 1], H6: [4, 2], G8: [5, 1], D8: [6, 2], J8: [7, 1] }, title: "VCF 수순" }, b => {
  sequence(b, "H10 G10 H8 H6 G8 D8 J8", 1, "renju");
  const x = put(put(put(put(b, "H10", 1), "G10", 2), "H8", 1), "H6", 2);
  ok("5 = G8 은 열린 사", shape(x, "G8", 1, "renju").openFour);
});
figure("05-03", { b: "H11 J10 F8 H7 F6 G6", w: "G9 H9 G8 J7 K7", o: "J8", title: "VCT: 삼으로 시작" }, b => {
  ok("지금은 사 연속(VCF)이 없음", !vcf(b, 1, "renju"));
  ok("백도 VCF 없음", !vcf(b, 2, "renju"));
  const s = shape(b, "J8", 1, "renju"); same("J8 은 열린 삼 하나(사 아님)", [s.fours, s.threes], [0, 1]);
  ok("J8 뒤 백이 무엇을 해도 흑 승", forcedAfter(b, "J8", 1, "renju"));
  const x = put(b, "J8", 1);
  same("J8 삼이 열린 사가 되는 자리", names([...new Set(R.DIRS.flatMap(d => R.openThreeDir(x, P("J8"), 1, "renju", d, 0)))]), sorted("F5 K9"));
  sequence(put(x, "K9", 2), "F5 E4 F7 F9 F4", 1, "renju");
  const y = put(x, "F5", 2);
  const v = vcf(y, 1, "renju"); ok("백 F5 → 흑 K9 부터 이김", v && L(v.line[0]) === "K9", v && v.line.map(L));
});
figure("05-04", { b: "F8 G8 H6 C2 C13", w: "D3 E4 F5 D12 E11 F10", n: { G6: [1, 2], H7: [2, 1], G9: [3, 2] }, x: "H8", title: "금수 유도" }, b => {
  same("처음 H8 은 금수 아님", forb(b, "H8", 1, "renju"), null);
  let x = put(b, "G6", 2);
  same("1 의 다섯 자리 = H7", names(R.winPoints(x, 2, "renju")), ["H7"]);
  same("H7 은 흑이 둘 수 있음", forb(x, "H7", 1, "renju"), null);
  ok("흑 다섯 자리 없음", R.winPoints(x, 1, "renju").length === 0);
  x = put(x, "H7", 1);
  same("2 뒤 H8 이 삼삼이 됨", forb(x, "H8", 1, "renju"), "33");
  ok("흑 다섯 자리 없음(2 뒤)", R.winPoints(x, 1, "renju").length === 0, names(R.winPoints(x, 1, "renju")));
  x = put(x, "G9", 2);
  same("3 의 다섯 자리 = H8", names(R.winPoints(x, 2, "renju")), ["H8"]);
  same("H8 은 흑 금수", forb(x, "H8", 1, "renju"), "33");
  ok("흑 다섯 자리 없음(3 뒤)", R.winPoints(x, 1, "renju").length === 0);
  ok("백 VCF", !!vcf(b, 2, "renju"));
});
figure("05-q1", { b: "K5 L5 M5 J7 K8 L8 M8", w: "N5 N8", title: "문제 1" }, b => {
  same("이기는 첫 수(사) 넷", vcfFirst(b, 1, "renju"), sorted("H5 H8 J5 J8"));
  sequence(b, "J5 H5 J8 H8 J6 J4 J9", 1, "renju");
  const x = put(put(b, "J5", 1), "H5", 2);
  const s = shape(x, "J8", 1, "renju"); same("J8 사삼", [s.fours, s.threes], [1, 1]);
});
figure("05-q2", { b: "E8 F8 G8 H5 H6 H7 N3", w: "D8 H4 J7 K6 M4", title: "문제 2" }, b => {
  same("H8 은 흑 사사", forb(b, "H8", 1, "renju"), "44");
  const x = put(b, "L5", 2);
  same("L5 의 다섯 자리 = H8", names(R.winPoints(x, 2, "renju")), ["H8"]);
  ok("흑은 다섯 자리 있나 — 백 차례라 L5 뒤 흑 다섯은 H8(금수 · 다섯 아님)뿐이어야", R.winPoints(x, 1, "renju").length === 0, names(R.winPoints(x, 1, "renju")));
  ok("지금(백 차례) 흑에게 다섯 자리 없음", R.winPoints(b, 1, "renju").length === 0);
});
figure("05-q3", { b: "G9 H9 J7 K7 E6 G6", w: "H11 H8 F6 H6 J6", title: "문제 3" }, b => {
  ok("지금은 VCF 없음", !vcf(b, 1, "renju"));
  ok("백도 VCF 없음", !vcf(b, 2, "renju"));
  const good = names(empties(b).filter(i => { if (R.forbidden(b, i, 1, "renju")) return false; const s = R.shape(b, i, 1, "renju"); return s.threes === 1 && s.fours === 0 && forcedAfter(b, L(i), 1, "renju"); }));
  same("이기는 삼 자리는 G10 하나", good, ["G10"]);
  const x = put(put(b, "G10", 1), "J8", 2);
  const v = vcf(x, 1, "renju"); console.log("05-q3 G10 J8 뒤:", v && v.line.map(L).join(" "));
});

// ═══ 06 연습 계획 ═══
figure("06-q1", { b: "F8 G8 H8 J8", w: "G9 H9 J9 K9", title: "복습 1" }, b => {
  ok("흑은 E8 · K8 다섯", wins(b, "E8", 1, "renju") && wins(b, "K8", 1, "renju"));
  ok("백도 삼이 아니라 사(F9 · L9)", wins(b, "F9", 2, "renju") && wins(b, "L9", 2, "renju"));
});
figure("06-q2", { b: "F6 G7 J9 K10", w: "E5 D9", title: "복습 2" }, b => {
  same("다섯 자리 H8 하나", names(R.winPoints(b, 1, "renju")), ["H8"]);
  same("백이 막을 곳", defences(b, 1, "renju"), ["H8"]);
});

// 위 figure 들이 쓰는 「계산해 둔 답」— 바뀌면 검사가 알려 준다


// ═══ 글 속 덧말 확인 ═══
current = "글 속 주장";
{
  const B = (b, w) => board({ b, w });
  const t = B("G8 H8 J8", "E8");
  ok("03: E8 로 막아도 흑 K8 열린 사", shape(t, "K8", 1, "renju").openFour);
  const q = put(put(B("E7 F7 G8 G9 G10", "G11"), "G7", 1), "G6", 2);
  for (const n of ["D7", "H7"]) ok("02 문제1: " + n + " 열린 사", shape(q, n, 1, "renju").openFour);
  let m = put(B("G9 H9 J7 K7 E6 G6", "H11 H8 F6 H6 J6"), "G10", 1);
  ok("05 문제3: J8 은 G10 삼이 열린 사가 되는 자리", R.DIRS.some(d => R.openThreeDir(m, P("G10"), 1, "renju", d, 0).indexOf(P("J8")) >= 0));
  m = put(put(put(m, "J8", 2), "G8", 1), "G7", 2);
  ok("05 문제3: G8 은 G7 에 막힌 사였고 F7 은 열린 사", shape(m, "F7", 1, "renju").openFour && forcedAfter(m, "F7", 1, "renju"));
  ok("05 문제3: G8 은 사, 막는 자리 G7", R.fivePointsThrough(put(put(put(B("G9 H9 J7 K7 E6 G6", "H11 H8 F6 H6 J6"), "G10", 1), "J8", 2), "G8", 1), P("G8"), 1, "renju").indexOf(P("G7")) >= 0);
}

// ═══ 그림 쓰기 ═══
current = "write";
const made = new Set();
for (const { id, fig } of FIGS) {
  const dir = path.join(ROOT, CH[id.slice(0, 2)], "img");
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, id + ".svg");
  ok("그림 이름 겹치지 않음 " + id, !made.has(file));
  fs.writeFileSync(file, svg(fig, id));
  made.add(file);
}

// ═══ 글 확인: 그림 · 링크가 실제로 있는지, 안 쓰는 그림이 없는지 ═══
current = "md";
const APP = ["omok_play.html", "omok_puzzle.html", "omok.html"].map(n => path.join(ROOT, "..", "hall", n));   // 메인 세션이 만드는 방
const mds = [path.join(ROOT, "README.md"), ...Object.values(CH).map(d => path.join(ROOT, d, "README.md"))];
const used = new Set();
for (const f of ["06-plan/img/06-d1.svg"]) { const t = path.join(ROOT, f); ok("손그림 있음 " + f, fs.existsSync(t)); made.add(t); }   // 12-03: 손그림 도식(docs/baduk/tools/textbook/diagrams.js)
for (const md of mds) {
  if (!fs.existsSync(md)) { ok("글 있음 " + path.relative(ROOT, md), false); continue; }
  const text = fs.readFileSync(md, "utf8"), rel = path.relative(ROOT, md);
  for (const m of text.matchAll(/(!?)\[[^\]]*\]\(([^)\s]+)\)/g)) {
    const target = path.resolve(path.dirname(md), m[2].split("#")[0]);
    if (m[1]) { used.add(target); ok(rel + " 그림 " + m[2], made.has(target)); }
    else ok(rel + " 링크 " + m[2], fs.existsSync(target) || APP.indexOf(target) >= 0);
  }
  ok(rel + " <details> 짝", (text.match(/<details>/g) || []).length === (text.match(/<\/details>/g) || []).length);
  ok(rel + " 제목", /^# /.test(text));
}
for (const f of made) ok("쓰이는 그림 " + path.relative(ROOT, f), used.has(f));

console.log("그림 " + made.size + "장, 검사 " + checks + "개, 실패 " + fails + "개");
process.exit(fails ? 1 : 0);
