/* 학원 교재 검산.  node docs/hakwon/tools/check_book.js
 * 1) ```asm · ```hex · ```mon 블록을 어셈블 · 실행해 적어 둔 결과가 맞는지
 * 2) 디스켓에서 옮겨 온 토막이 디스켓 코드와 같은지, 「고쳐 보기」 답이 실제로 도는지
 * 3) 본문 속 16진 바이트 예시가 같은 장의 블록이 만든 바이트인지
 * 4) 그림 · 상대 링크 · 실습실 주소(#lesson= #disk= #bot= #tab=) · 뷰어(book.js) 변환 · 명령표(07)
 *
 * 블록 첫 줄(asm):
 *   ; 실행            완결 프로그램. 어셈블해 $2000 부터 실행
 *   ; 토막 <디스켓>    디스켓 코드를 그대로 옮긴 줄(주석은 자유)
 *   ; 고침 <디스켓>    「; 바꾸기 전」 줄들을 「; 바꾼 뒤」 줄들로 바꿔 실행
 *   ; 조각            홀로 어셈블되는 몇 줄(실행하지 않음)
 * hex 블록 첫 줄은 「; 실행」, mon 블록은 모니터 줄(주소: 바이트).
 * 지시 줄:  ; 넣기 $0200: 0C 1E   ; 키 Q12   ; 난수 7 14 3   ; 패드 8   ; 시간 6000000
 * 기대 줄:  ; 결과 $0202: 2A 00   ; 결과 화면 0,0 「HI!」   ; 결과 글자번호 0,0: 8 6 7   ; 결과 점 0,24 색 7
 *           ; 결과 색 7: 40점     ; 결과 모드 1           ; 결과 딸깍 150             ; 결과 A $07
 *           ; 결과 계속(끝나지 않고 돌고 있음)            ; 결과 BRK
 */
"use strict";
const fs = require("fs"), path = require("path"), vm = require("vm");
const BOOK = path.join(__dirname, ".."), DOCS = path.join(BOOK, ".."), HALL = path.join(DOCS, "hall");
const M = require(path.join(HALL, "hakwon_machine.js"));
const L = require(path.join(HALL, "hakwon_lessons.js"));
const D = require(path.join(HALL, "hakwon_disks.js"));
const C = require(path.join(HALL, "hakwon_cpu.js"));

const MAKING = ["hall/hakwon.html", "hall/hakwon_history.html"];   // 지금 만드는 중이라 없어도 됨
const count = { run: 0, hex: 0, mon: 0, part: 0, fix: 0, frag: 0, link: 0, img: 0, inline: 0 };
let fail = 0, pass = 0;
const ok = (c, where, msg) => { if (c) pass++; else { fail++; console.log("실패:", where, "—", msg); } return c; };

const num = s => s[0] === "$" ? parseInt(s.slice(1), 16) : parseInt(s, 10);
const hexList = s => s.trim().split(/\s+/).map(t => parseInt(t, 16));
const h2 = v => v.toString(16).toUpperCase().padStart(2, "0");
const norm = s => {   // 주석을 떼고 빈칸을 하나로
  let q = "", i = 0;
  for (; i < s.length; i++) {
    const c = s[i];
    if (q) { if (c === q) q = ""; } else if (c === '"' || (c === "'" && s[i + 2] === "'")) q = c; else if (c === ";") break;
  }
  return s.slice(0, i).trim().replace(/\s+/g, " ");
};
const DIRECTIVE = /^\s*;\s*(넣기|키|난수|패드|시간|결과)(\s|$)/;

function parseDirectives(lines, where) {
  const o = { set: [], expect: [], keys: undefined, rnd: undefined, pad: 0, max: 3000000 };
  for (const l of lines) {
    if (!DIRECTIVE.test(l)) continue;
    const s = l.replace(/^\s*;\s*/, "").trim();
    let m;
    if ((m = /^넣기 \$([0-9A-F]{4}):\s*([0-9A-F ]+)$/.exec(s))) o.set.push([parseInt(m[1], 16), hexList(m[2])]);
    else if ((m = /^키 (.+)$/.exec(s))) o.keys = m[1].replace(/␣/g, " ");
    else if ((m = /^난수 ([\d ]+)$/.exec(s))) o.rnd = m[1].trim().split(/\s+/).map(Number);
    else if ((m = /^패드 (\d+)$/.exec(s))) o.pad = +m[1];
    else if ((m = /^시간 (\d+)$/.exec(s))) o.max = +m[1];
    else if ((m = /^결과 (.+)$/.exec(s))) o.expect.push(m[1].trim());
    else ok(false, where, "읽을 수 없는 지시 줄: " + l);
  }
  return o;
}

function checkExpect(m, e, where) {
  let r;
  if ((r = /^\$([0-9A-F]{4}):\s*([0-9A-F ]+)$/.exec(e))) {
    const a = parseInt(r[1], 16), want = hexList(r[2]), got = Array.from(m.mem.slice(a, a + want.length));
    ok(want.join() === got.join(), where, `서랍 $${r[1]}: 기대 ${want.map(h2).join(" ")} / 실제 ${got.map(h2).join(" ")}`);
  } else if ((r = /^화면 (\d+),(\d+) 「(.*)」$/.exec(e))) {
    const got = m.text(+r[1]).slice(+r[2], +r[2] + r[3].length);
    ok(got === r[3], where, `화면 ${r[1]},${r[2]}: 기대 「${r[3]}」 / 실제 「${got}」`);
  } else if ((r = /^글자번호 (\d+),(\d+):\s*([\d ]+)$/.exec(e))) {
    const a = M.TEXT + +r[1] * 40 + +r[2], want = r[3].trim().split(/\s+/).map(Number), got = Array.from(m.mem.slice(a, a + want.length));
    ok(want.join() === got.join(), where, `글자번호: 기대 ${want} / 실제 ${got}`);
  } else if ((r = /^점 (\d+),(\d+) 색 (\d+)$/.exec(e))) {
    const got = m.mem[M.LORES + +r[2] * 40 + +r[1]] & 15;
    ok(got === +r[3], where, `점 (${r[1]},${r[2]}): 기대 색 ${r[3]} / 실제 ${got}`);
  } else if ((r = /^색 (\d+):\s*(\d+)점$/.exec(e))) {
    let n = 0; for (let i = 0; i < 1920; i++) if ((m.mem[M.LORES + i] & 15) === +r[1]) n++;
    ok(n === +r[2], where, `색 ${r[1]}: 기대 ${r[2]}점 / 실제 ${n}점`);
  } else if ((r = /^모드 (\d)$/.exec(e))) ok(m.mode === +r[1], where, "화면 방식 " + m.mode);
  else if ((r = /^딸깍 (\d+)$/.exec(e))) ok(m.clickCount === +r[1], where, `딸깍: 기대 ${r[1]} / 실제 ${m.clickCount}`);
  else if ((r = /^([AXY]) (\$[0-9A-F]+|\d+)$/.exec(e))) { const got = m.cpu[r[1].toLowerCase()]; ok(got === num(r[2]), where, `${r[1]}: 기대 ${r[2]} / 실제 $${h2(got)}`); }
  else if (e !== "계속" && e !== "BRK") ok(false, where, "읽을 수 없는 결과 줄: " + e);
}

function execute(segments, start, o, where) {
  const m = new M.Machine({ seed: 12345, rnd: o.rnd, keys: o.keys });
  o.set.forEach(([a, v]) => v.forEach((b, i) => { m.mem[a + i] = b; }));
  m.load(segments);
  m.pad = o.pad;
  const r = m.call(start, o.max);
  const want = o.expect.includes("계속") ? "long" : o.expect.includes("BRK") ? "brk" : "end";
  ok(r.why === want, where, `실행 끝남새: 기대 ${want} / 실제 ${r.why}`);
  o.expect.forEach(e => checkExpect(m, e, where));
}

/* 디스켓 코드 줄(주석 · 빈 줄 뺀 것)에서 want 가 이어져 나오는 자리들 */
function findIn(diskSrc, want) {
  const lines = diskSrc.split("\n").map((s, i) => [norm(s), i]).filter(x => x[0]);
  const hits = [];
  for (let i = 0; i + want.length <= lines.length; i++)
    if (want.every((w, k) => lines[i + k][0] === w)) hits.push([lines[i][1], lines[i + want.length - 1][1]]);
  return hits;
}

/* ── 뷰어(book.js) 로 변환해 보기 ── */
const BOOKJS = fs.readFileSync(path.join(HALL, "book.js"), "utf8");
function render(rel, text) {
  const el = () => ({ innerHTML: "", textContent: "", addEventListener() {}, querySelector: () => null });
  const els = { mv: el(), "mv-back": el(), "mv-title": el() };
  const then = v => ({ then: f => then(f(v)), catch() { return this; } });
  const sandbox = {
    window: {}, // book.js 가 window.RulesVisual(패 그림)을 찾음 — 검사에서는 없는 것으로
    location: { search: "?f=" + encodeURIComponent(rel), hash: "" }, URL, URLSearchParams,
    document: { getElementById: id => els[id] }, history: { length: 1 },
    fetch: () => ({ then: () => ({ catch: () => then(text) }) })
  };
  vm.runInNewContext(BOOKJS, sandbox);
  return els.mv.innerHTML;
}

function walk(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap(e => e.isDirectory() ? (e.name === "tools" ? [] : walk(path.join(dir, e.name))) : [path.join(dir, e.name)]);
}
const all = walk(BOOK);
const mds = all.filter(f => f.endsWith(".md"));
const used = new Set();
const lessonLinks = {};

["README.md"].concat(L.chapters.map(c => c[2] + "/README.md"), "07-reference/README.md")
  .forEach(f => ok(fs.existsSync(path.join(BOOK, f)), f, "장이 없어요"));

for (const file of mds) {
  const rel = path.relative(DOCS, file).replace(/\\/g, "/"), short = path.relative(BOOK, file).replace(/\\/g, "/");
  const text = fs.readFileSync(file, "utf8").replace(/\r/g, "");
  const lines = text.split("\n");
  const blocks = [], prose = [];
  for (let i = 0; i < lines.length; i++) {
    const m = /^```(\S*)\s*$/.exec(lines[i]);
    if (!m) { ok(!/^\s+```/.test(lines[i]), short + ":" + (i + 1), "들여 쓴 ``` 는 뷰어가 코드로 못 읽어요"); prose.push([i + 1, lines[i]]); continue; }
    const at = i + 1, body = [];
    for (i++; i < lines.length && !/^```/.test(lines[i]); i++) body.push(lines[i]);
    ok(i < lines.length, short + ":" + at, "``` 가 안 닫혔어요");
    blocks.push({ lang: m[1], at, body });
  }

  const bytes = [];   // 이 장의 블록이 만든 바이트(본문 속 16진 예시 대조용)
  const keep = segs => segs.forEach(s => bytes.push(" " + s.bytes.map(h2).join(" ") + " "));

  for (const b of blocks) {
    const where = short + ":" + b.at, head = (b.body[0] || "").trim();
    const src = b.body.join("\n");
    if (b.lang === "asm") {
      let m;
      if (head === "; 실행") {
        count.run++;
        const r = M.assemble(src);
        if (!ok(r.ok && r.size, where, "어셈블: " + JSON.stringify(r.errors))) continue;
        keep(r.segments);
        const o = parseDirectives(b.body, where);
        ok(o.expect.length > 0, where, "기대 결과가 없어요");
        execute(r.segments, r.start, o, where);
      } else if ((m = /^; 토막 (\S+)$/.exec(head))) {
        count.part++;
        const d = D.get(m[1]);
        if (!ok(d, where, "없는 디스켓 " + m[1])) continue;
        const want = b.body.map(norm).filter(Boolean);
        ok(want.length && findIn(d.src, want).length, where, "디스켓 " + m[1] + " 의 코드와 달라요: " + want[0]);
        keep(M.assemble(d.src).segments);
      } else if ((m = /^; 고침 (\S+)$/.exec(head))) {
        count.fix++;
        const d = D.get(m[1]);
        if (!ok(d, where, "없는 디스켓 " + m[1])) continue;
        const pairs = []; let side = null;
        b.body.slice(1).forEach(l => {
          if (/^\s*;\s*바꾸기 전\s*$/.test(l)) { pairs.push({ from: [], to: [] }); side = "from"; }
          else if (/^\s*;\s*바꾼 뒤\s*$/.test(l)) side = "to";
          else if (!DIRECTIVE.test(l) && side && norm(l)) pairs[pairs.length - 1][side].push(side === "from" ? norm(l) : l);
        });
        let cur = d.src, good = ok(pairs.length > 0, where, "바꾸기 전/바꾼 뒤 가 없어요");
        for (const p of pairs) {
          const hits = findIn(cur, p.from);
          if (!(good = ok(hits.length === 1, where, `바꾸기 전 줄이 디스켓에 ${hits.length}곳: ${p.from[0]}`) && good)) break;
          const ls = cur.split("\n"); ls.splice(hits[0][0], hits[0][1] - hits[0][0] + 1, ...p.to); cur = ls.join("\n");
        }
        if (!good) continue;
        const r = M.assemble(cur);
        if (!ok(r.ok, where, "고친 디스켓 어셈블: " + JSON.stringify(r.errors))) continue;
        keep(r.segments);
        execute(r.segments, r.start, parseDirectives(b.body, where), where);
      } else if (head === "; 조각") {
        count.frag++;
        const r = M.assemble(src);
        ok(r.ok && r.size, where, "조각 어셈블: " + JSON.stringify(r.errors));
        if (r.ok) keep(r.segments);
      } else ok(false, where, "asm 블록 첫 줄에 ; 실행 · ; 토막 · ; 고침 · ; 조각 가운데 하나를 적어요");
    } else if (b.lang === "hex") {
      count.hex++;
      ok(head === "; 실행", where, "hex 블록 첫 줄은 ; 실행");
      const r = L.parseHex(b.body.join("\n"), M.ORG);
      if (!ok(!r.error && r.segments.length, where, "16진: " + JSON.stringify(r.error))) continue;
      keep(r.segments);
      const o = parseDirectives(b.body, where);
      ok(o.expect.length > 0, where, "기대 결과가 없어요");
      execute(r.segments, r.segments[0].addr, o, where);
    } else if (b.lang === "mon") {
      count.mon++;
      const r = L.parseHex(b.body.join("\n"), 0x0200);
      if (!ok(!r.error && r.segments.length, where, "모니터 줄: " + JSON.stringify(r.error))) continue;
      keep(r.segments);
      const o = parseDirectives(b.body, where), m = new M.Machine();
      m.load(r.segments);
      o.expect.forEach(e => checkExpect(m, e, where));
    } else {
      ok(!b.body.some(l => /^\$?[0-9A-F]{4}:( [0-9A-F]{2})+/.test(l.trim())), where, "바이트가 있는 블록은 ```mon 이나 ```hex 로 표시해요");
    }
  }

  /* 본문 속 바이트 예시: `A9 41` 또는 `0400: 48 49` */
  for (const [n, line] of prose) {
    for (const m of line.matchAll(/`([^`]+)`/g)) {
      const s = /^(?:[0-9A-F]{4}: )?([0-9A-F]{2}(?: [0-9A-F]{2})+)$/.exec(m[1]) || /^[0-9A-F]{4}: ([0-9A-F]{2})$/.exec(m[1]);
      if (!s) continue;
      count.inline++;
      ok(bytes.some(b => b.includes(" " + s[1] + " ")), short + ":" + n, "확인 안 된 바이트 예시 `" + m[1] + "`");
    }
    if (/^\s*\|/.test(line)) ok(![...line.matchAll(/`([^`]*)`/g)].some(c => c[1].includes("|")), short + ":" + n, "표 안의 코드에는 | 를 쓸 수 없어요");
  }

  /* 링크 · 그림 */
  const noCode = prose.map(x => x[1].replace(/`[^`]*`/g, "`x`")).join("\n");
  for (const m of noCode.matchAll(/(!?)\[([^\]]*)\]\(([^)\s]+)\)/g)) {
    const [, bang, , href] = m;
    if (/^(https?:|mailto:)/.test(href)) continue;
    const [p, hash] = href.split("#");
    const target = p ? path.resolve(path.dirname(file), p.split("?")[0]) : file;
    const tr = path.relative(DOCS, target).replace(/\\/g, "/");
    if (bang) { count.img++; used.add(target); } else count.link++;
    ok(fs.existsSync(target) || MAKING.includes(tr), short, "없는 파일 링크: " + href);
    if (hash && tr === "hall/hakwon_lab.html") {
      const h = /^(lesson|disk|bot|tab)=(.+)$/.exec(hash);
      const good = h && (h[1] === "lesson" ? !!L.get(h[2]) : h[1] === "disk" ? !!D.get(h[2]) : h[1] === "bot" ? ["blackjack", "omok"].includes(h[2]) : ["lesson", "editor", "monitor", "disks", "bot"].includes(h[2]));
      ok(good, short, "실습실 주소가 틀려요: #" + hash);
      if (h && h[1] === "lesson") (lessonLinks[short.split("/")[0]] = lessonLinks[short.split("/")[0]] || new Set()).add(h[2]);
    }
  }

  /* 뷰어 변환 */
  const html = render(rel, text);
  const outside = html.replace(/<pre>[\s\S]*?<\/pre>/g, "").replace(/<code>[\s\S]*?<\/code>/g, "");
  ok(html.length > 100, short, "뷰어 변환이 비었어요");
  ok(!/&lt;\/?(details|summary|br|sub|sup|img|b|kbd)\b/i.test(outside), short, "HTML 이 글자로 보여요");
  ok(!/```|\*\*/.test(outside), short, "마크다운 표시가 그대로 남았어요: " + (/.{0,30}(```|\*\*).{0,30}/.exec(outside) || [""])[0]);
  ok((html.match(/<details>/g) || []).length === (html.match(/<\/details>/g) || []).length, short, "<details> 짝이 안 맞아요");
}

/* 수업마다 그 장에 실습실 링크 */
L.list.forEach(x => ok(lessonLinks[x.book] && lessonLinks[x.book].has(x.id), x.book, "수업 " + x.id + " 실습실 링크가 없어요"));

/* 그림 */
for (const f of all.filter(f => f.endsWith(".svg"))) {
  const short = path.relative(BOOK, f).replace(/\\/g, "/"), s = fs.readFileSync(f, "utf8");
  const vb = /viewBox="0 0 (\d+) (\d+)"/.exec(s), w = /<svg[^>]* width="(\d+)"/.exec(s);
  ok(vb && w && +vb[1] <= 360 && +w[1] <= 360, short, "width · viewBox 는 360 아래");
  ok([...s.matchAll(/font-size="([\d.]+)"/g)].every(m => +m[1] >= 12), short, "글자가 너무 작아요(12 아래)");
  ok(used.has(f), short, "쓰이지 않는 그림");
}
L.chapters.map(c => c[2]).concat("07-reference").forEach(c => {
  const n = all.filter(f => f.endsWith(".svg") && f.includes(path.sep + c + path.sep)).length;
  ok(n >= 1 && n <= 4, c, "그림은 장마다 1~4개, 지금 " + n);
});

/* 07 명령표: 56가지와 쓰는 방식이 CPU 표와 같은지 */
const refFile = path.join(BOOK, "07-reference", "README.md");
if (fs.existsSync(refFile)) {
  const SHORT = { imp: "홀로", acc: "A", imm: "#", zp: "z", zpx: "z,X", zpy: "z,Y", abs: "주", abx: "주,X", aby: "주,Y", ind: "(주)", izx: "(z,X)", izy: "(z),Y", rel: "갈림" };
  const seen = {};
  for (const l of fs.readFileSync(refFile, "utf8").split(/\r?\n/)) {
    const m = /^\| `([A-Z]{3})` \|[^|]*\|([^|]*)\|$/.exec(l);
    if (!m || !C.BY_NAME[m[1]]) continue;
    seen[m[1]] = true;
    const got = m[2].trim().split(/\s+/).map(s => s.replace(/`/g, "")).join(" "), want = Object.keys(C.BY_NAME[m[1]]).map(k => SHORT[k]).join(" ");
    ok(got === want, "07 명령표", `${m[1]} 방식: 적힌 「${got}」 / CPU 「${want}」`);
  }
  ok(Object.keys(seen).length === C.NAMES.length, "07 명령표", `명령 ${Object.keys(seen).length}/${C.NAMES.length} (빠짐: ${C.NAMES.filter(n => !seen[n]).join(" ")})`);
}

console.log(`블록: 실행 asm ${count.run} · hex ${count.hex} · mon ${count.mon} · 토막 ${count.part} · 고침 ${count.fix} · 조각 ${count.frag} | 링크 ${count.link} · 그림 ${count.img} · 본문 바이트 ${count.inline}`);
console.log(`통과 ${pass} · 실패 ${fail}`);
process.exit(fail ? 1 : 0);
