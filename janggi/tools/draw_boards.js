#!/usr/bin/env node
/* 장기 교재 그림 — 장마다 README 의 글자판(``` 안의 9칸 줄)을 SVG 장기판으로 그린다(바둑 교재와 같은 방식).
   글자: 초 = 한글(차 포 마 상 사 졸 초), 한 = 한자(車 包 馬 象 士 兵 漢), ＋ 빈 점, ＊ 궁성 빈 점, 〇 갈 수 있는 곳.
   줄 끝 「← 글」은 판 오른쪽에 적고, 「…」 줄은 가운데 줄을 줄인 것(엷게 칠함).
   README 는 그림을 넣고 글자판은 「글자판」 접기 안에 남긴다. 다시 돌려도 되고(접기 안 글자판에서 그림만 다시 그림), 그림을 고칠 땐 글자판을 고친다.

   node docs/janggi/tools/draw_boards.js            → 장마다 img/NN-KK.svg, README 고침 */
"use strict";
const fs = require("fs"), path = require("path");
const BASE = path.join(__dirname, "..");
const CHO = { 차: "R", 포: "C", 마: "H", 상: "E", 사: "A", 졸: "P", 초: "K" };
const HAN = { 車: "R", 包: "C", 馬: "H", 象: "E", 士: "A", 兵: "P", 漢: "K" };
const FACE = { cho: { R: "車", C: "包", H: "馬", E: "象", A: "士", P: "卒", K: "楚" }, han: { R: "車", C: "包", H: "馬", E: "象", A: "士", P: "兵", K: "漢" } };
const CELLS = new Set(["＋", "＊", "〇", ...Object.keys(CHO), ...Object.keys(HAN)]);
const esc = s => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

// 글자판 → { rows: [{ y, cells, note }], gap: [y0, y1] | null }
function parse(block) {
  const lines = block.replace(/\r/g, "").split("\n").filter(l => l.trim() !== "");
  const top = [], bottom = []; let gap = false, ok = 0;
  for (const ln of lines) {
    const ch = [...ln];
    if (ch.slice(0, 9).every(c => CELLS.has(c))) {
      const note = (/←\s*(.*)$/.exec(ln) || [])[1] || "";
      (gap ? bottom : top).push({ cells: ch.slice(0, 9), note: note.trim() }); ok++;
    } else if (/…/.test(ln)) gap = true;
    else return null;
  }
  if (ok < 3) return null;
  const rows = top.map((r, i) => ({ y: i, ...r })).concat(bottom.map((r, i) => ({ y: 10 - bottom.length + i, ...r })));
  return { rows, gap: gap ? [top.length, 10 - bottom.length - 1] : null };
}

function svg(b, title) {
  const P = 26, C = 40, BW = P * 2 + C * 8, BH = P * 2 + C * 9;
  const notes = b.rows.filter(r => r.note);
  const NW = notes.length ? Math.min(420, 24 + Math.max(...notes.map(r => [...r.note].length)) * 14.5) : 0;
  const W = BW + NW, X = i => P + i * C, Y = j => P + j * C;
  let s = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${BH}" width="${W}" height="${BH}" role="img" font-family="sans-serif">\n<title>${esc(title)}</title>\n`;
  s += `<rect width="${BW}" height="${BH}" rx="5" fill="#e3bd6f"/>\n`;
  for (let i = 0; i < 9; i++) s += `<line x1="${X(i)}" y1="${Y(0)}" x2="${X(i)}" y2="${Y(9)}" stroke="#3a2a12" stroke-width="${i % 8 ? .8 : 1.6}"/>\n`;
  for (let j = 0; j < 10; j++) s += `<line x1="${X(0)}" y1="${Y(j)}" x2="${X(8)}" y2="${Y(j)}" stroke="#3a2a12" stroke-width="${j % 9 ? .8 : 1.6}"/>\n`;
  [[0, 2], [7, 9]].forEach(([a, c]) => { s += `<line x1="${X(3)}" y1="${Y(a)}" x2="${X(5)}" y2="${Y(c)}" stroke="#3a2a12" stroke-width=".8"/><line x1="${X(5)}" y1="${Y(a)}" x2="${X(3)}" y2="${Y(c)}" stroke="#3a2a12" stroke-width=".8"/>\n`; });
  if (b.gap && b.gap[1] >= b.gap[0]) {
    const y0 = Y(b.gap[0]) - C / 2 + 4, y1 = Y(b.gap[1]) + C / 2 - 4;
    s += `<rect x="4" y="${y0}" width="${BW - 8}" height="${y1 - y0}" fill="#f4e4bf" opacity=".82"/><text x="${BW / 2}" y="${(y0 + y1) / 2 + 5}" text-anchor="middle" font-size="14" fill="#6b5326">… 가운데 줄은 줄였어요 …</text>\n`;
  }
  for (const r of b.rows) r.cells.forEach((c, x) => {
    const cx = X(x), cy = Y(r.y);
    if (c === "〇") { s += `<circle cx="${cx}" cy="${cy}" r="9" fill="#1f5f4a" opacity=".55"/>\n`; return; }
    const side = CHO[c] ? "cho" : HAN[c] ? "han" : null; if (!side) return;
    const t = CHO[c] || HAN[c], rad = t === "K" ? 18 : (t === "A" || t === "P") ? 13 : 15.5, k = rad * .4142;
    const pts = [[-k, -rad], [k, -rad], [rad, -k], [rad, k], [k, rad], [-k, rad], [-rad, k], [-rad, -k]].map(([a, d]) => `${(cx + a).toFixed(1)},${(cy + d).toFixed(1)}`).join(" ");
    const col = side === "han" ? "#b3261e" : "#1f5f4a";
    s += `<polygon points="${pts}" fill="#f7efdc" stroke="${col}" stroke-width="1.6"/><text x="${cx}" y="${cy + rad * .4}" text-anchor="middle" font-size="${(rad * 1.12).toFixed(1)}" fill="${col}" font-family="serif">${FACE[side][t]}</text>\n`;
  });
  notes.forEach(r => {
    const cy = Y(r.y);
    s += `<text x="${BW + 8}" y="${cy + 5}" font-size="14" fill="#7a2a1e">◀ ${esc(r.note)}</text>\n`;
  });
  return s + "</svg>\n";
}

const OPEN = "<details><summary>글자판</summary>";
let total = 0;
for (const dir of fs.readdirSync(BASE).filter(d => /^\d\d-/.test(d)).sort()) {
  const file = path.join(BASE, dir, "README.md"), pre = dir.slice(0, 2);
  let text = fs.readFileSync(file, "utf8");
  const parts = text.split(/(```[^\n]*\n[\s\S]*?```)/);
  let k = 0, changed = false;
  for (let i = 1; i < parts.length; i += 2) {
    const body = parts[i].replace(/^```[^\n]*\n/, "").replace(/```$/, "");
    const b = parse(body); if (!b) continue;
    k++;
    const name = `${pre}-${String(k).padStart(2, "0")}.svg`, rel = `img/${name}`;
    const firstNote = (b.rows.find(r => r.note) || {}).note;
    fs.mkdirSync(path.join(BASE, dir, "img"), { recursive: true });
    fs.writeFileSync(path.join(BASE, dir, "img", name), svg(b, `${dir} 그림 ${k}` + (firstNote ? ` — ${firstNote}` : "")));
    total++;
    const before = parts[i - 1];
    if (/<details><summary>글자판<\/summary>\s*$/.test(before)) continue; // 이미 바꾼 곳
    parts[i - 1] = before + `![장기판 그림 ${k}](${rel})\n\n${OPEN}\n\n`;
    parts[i] = parts[i] + "\n\n</details>";
    changed = true;
  }
  if (changed) { text = parts.join(""); fs.writeFileSync(file, text); }
  if (k) console.log(dir, k + "장" + (changed ? " · README 고침" : ""));
}
console.log("그림", total);
