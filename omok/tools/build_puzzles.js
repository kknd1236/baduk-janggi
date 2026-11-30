// 오목 묘수풀이 「다섯 만들기」 만들기 · 검산
//   만들기: node docs/omok/tools/build_puzzles.js [씨앗]   → docs/hall/omok_puzzle_data.js
//   검산만: node docs/omok/tools/build_puzzles.js --check
// 모두 자유룰 · 흑 차례. 가벼운 AI 끼리 둔 판에서 국면을 뽑고, 사 연속 풀이기로 「정답(첫 수)이 하나」인 것만 남긴다.
const fs = require("fs"), path = require("path");
const R = require("../../hall/omok_rules.js"), AI = require("../../hall/omok_ai.js");
const OUT = path.join(__dirname, "..", "..", "hall", "omok_puzzle_data.js");
const RULE = "free", N = R.N, DEEP = 10;

// 종류: one 한 수 승 · stop 다섯 막기 · guard 위협 막기 · st 사삼 만들기 · vcf 사 연속
const empties = b => { const o = []; for (let i = 0; i < R.N2; i++) if (!b[i]) o.push(i); return o; };
const vcf = (b, c, d) => R.vcf(b, c, RULE, d, { nodes: 0, limit: 40000 });
const firstWins = (b, depth) => R.fourMoves(b, 1, RULE).map(f => f.m).filter(m => R.vcfTry(b, 1, m, RULE, depth));
// 백의 「이어 사」를 남기지 않는 흑의 수(둘 이상이면 그만 — 정답이 하나가 아님)
function safeMoves(b) {
  const out = [];
  for (const m of empties(b)) {
    b[m] = 1;
    const bad = R.winPoints(b, 2, RULE).length || vcf(b, 2, DEEP);
    b[m] = 0;
    if (!bad) { out.push(m); if (out.length > 1) break; }
  }
  return out;
}

function classify(b) {
  const mine = R.winPoints(b, 1, RULE), theirs = R.winPoints(b, 2, RULE);
  if (mine.length) return mine.length === 1 && !theirs.length ? { type: "one", n: 1, sol: mine[0] } : null;
  if (theirs.length) {
    if (theirs.length !== 1) return null;
    b[theirs[0]] = 1;
    const bad = R.winPoints(b, 2, RULE).length || vcf(b, 2, DEEP);
    b[theirs[0]] = 0;
    return bad ? null : { type: "stop", n: 1, sol: theirs[0] };
  }
  const own = R.vcfShortest(b, 1, RULE, 4, { nodes: 0, limit: 40000 });
  if (own) {
    if (own.n < 2) return null;
    const firsts = firstWins(b, own.n);
    if (firsts.length !== 1) return null;
    const m = firsts[0], s = R.shape(b, m, 1, RULE);
    if (own.n === 2 && s.fours === 1 && s.threes >= 1 && !s.openFour) return { type: "st", n: 2, sol: m };
    if (s.openFour || s.fours >= 2) return null;
    return { type: "vcf", n: own.n, sol: m };
  }
  const th = R.vcfShortest(b, 2, RULE, 4, { nodes: 0, limit: 40000 });
  if (!th) return null;
  if (R.fourMoves(b, 1, RULE).length) return null;      // 내 사로 시간을 벌 수 있으면 정답이 흐려짐
  const safe = safeMoves(b);
  return safe.length === 1 ? { type: "guard", n: th.n, sol: safe[0] } : null;
}

// 같은 모양(뒤집기 · 돌리기 · 옮기기) 거르기
const SYM = [(x, y) => [x, y], (x, y) => [14 - x, y], (x, y) => [x, 14 - y], (x, y) => [14 - x, 14 - y],
  (x, y) => [y, x], (x, y) => [14 - y, x], (x, y) => [y, 14 - x], (x, y) => [14 - y, 14 - x]];
const canon = b => SYM.map(f => {
  const pts = [];
  for (let i = 0; i < R.N2; i++) if (b[i]) { const [x, y] = f(i % N, (i / N) | 0); pts.push([x, y, b[i]]); }
  const mx = Math.min(...pts.map(p => p[0])), my = Math.min(...pts.map(p => p[1]));
  return pts.map(p => (p[0] - mx) + "," + (p[1] - my) + "," + p[2]).sort().join(";");
}).sort()[0];

const WANT = { one: 10, stop: 8, guard: 20, st: 18, vcf2: 8, vcf3: 14, vcf4: 10 };
const keyOf = c => c.type === "vcf" ? "vcf" + c.n : c.type;

function build() {
  let seed = +process.argv[2] || 7;
  const rnd = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
  const got = {}, seen = new Set();
  Object.keys(WANT).forEach(k => got[k] = []);
  const full = () => Object.keys(WANT).every(k => got[k].length >= WANT[k]);
  const t0 = Date.now();
  const pairs = [[2, 3], [3, 2], [2, 2], [3, 3], [1, 3]];
  for (let game = 0; game < 40000 && !full() && Date.now() - t0 < 420000; game++) {
    const g = new R.Game({ rule: RULE });
    g.play(R.idx(5 + Math.floor(rnd() * 5), 5 + Math.floor(rnd() * 5)));
    const lv = pairs[game % pairs.length], used = new Set();
    while (!g.over && g.moves.length < 50) {
      if (g.moves.length >= 6 && g.moves.length <= 40) {
        const b = Int8Array.from(g.board, v => v && g.toPlay === 2 ? 3 - v : v);   // 둘 차례를 흑으로
        const c = classify(b);
        if (c) {
          const k = keyOf(c);
          if (got[k] && got[k].length < WANT[k] && !used.has(k)) {
            const key = canon(b);
            if (!seen.has(key)) { seen.add(key); used.add(k); got[k].push(Object.assign({ b: Int8Array.from(b), stones: b.filter(v => v).length }, c)); }
          }
        }
      }
      const p = AI.choose({ board: g.board, toPlay: g.toPlay, rule: RULE, level: lv[g.toPlay - 1], random: rnd }).i;
      if (p < 0 || g.play(p).err) break;
    }
  }
  console.log(Object.keys(WANT).map(k => k + " " + got[k].length).join(" · "), Math.round((Date.now() - t0) / 1000) + "s");
  Object.values(got).forEach(a => a.sort((x, y) => x.stones - y.stones));
  got.guard.sort((x, y) => x.n - y.n || x.stones - y.stones);
  const cut = (a, n) => [a.slice(0, n), a.slice(n)];
  const [guardEasy, rest] = cut(got.guard, 5);
  const [guardMid, guardHard] = cut(rest, 9);
  const mix = (...a) => { const o = []; for (let i = 0; a.some(x => i < x.length); i++) a.forEach(x => x[i] && o.push(x[i])); return o; };
  const levels = { "입문": mix(got.one, got.stop, guardEasy), "초급": mix(got.st, guardMid, got.vcf2), "중급": mix(got.vcf3, guardHard, got.vcf4) };
  const stones = (b, c) => { const o = []; for (let k = 0; k < R.N2; k++) if (b[k] === c) o.push(R.label(k)); return o.join(" "); };
  const out = [];
  for (const [level, list] of Object.entries(levels)) list.forEach((p, k) => {
    out.push({ id: { "입문": "a", "초급": "b", "중급": "c" }[level] + String(k + 1).padStart(2, "0"), level, type: p.type, n: p.n, b: stones(p.b, 1), w: stones(p.b, 2), sol: R.label(p.sol) });
  });
  fs.writeFileSync(OUT, "/* 오목 묘수풀이 — docs/omok/tools/build_puzzles.js 가 만듦(손대지 말 것). 자유룰 · 흑 차례 · 첫 수 정답 하나. */\nwindow.OMOK_PUZZLES = [\n" +
    out.map(p => JSON.stringify(p)).join(",\n") + "\n];\n");
  console.log("→", out.length, "문제", Object.entries(levels).map(([k, v]) => k + " " + v.length).join(" · "));
}

function check() {
  const w = {};
  new Function("window", fs.readFileSync(OUT, "utf8"))(w);
  let bad = 0;
  const seen = new Set(), ids = new Set();
  for (const p of w.OMOK_PUZZLES) {
    const b = new Int8Array(R.N2), why = [];
    for (const [s, c] of [[p.b, 1], [p.w, 2]]) for (const n of s.split(" ")) { const i = R.at(n); if (i < 0 || b[i]) why.push("돌 겹침 " + n); else b[i] = c; }
    for (let i = 0; i < R.N2; i++) if (b[i]) { const c = b[i]; b[i] = 0; if (R.winLine(b, i, c, RULE)) why.push("이미 끝난 판"); b[i] = c; if (why.length) break; }
    const c = classify(b);
    if (!c || c.type !== p.type || c.n !== p.n || R.label(c.sol) !== p.sol) why.push("다시 풀면 " + JSON.stringify(c && { type: c.type, n: c.n, sol: R.label(c.sol) }));
    const key = canon(b);
    if (seen.has(key)) why.push("같은 모양");
    seen.add(key);
    if (ids.has(p.id)) why.push("번호 겹침");
    ids.add(p.id);
    if (why.length) { bad++; console.log(p.id, why.join(", ")); }
  }
  const types = {};
  w.OMOK_PUZZLES.forEach(p => { const k = p.type === "vcf" ? "vcf " + (p.n * 2 - 1) + "수" : p.type; types[k] = (types[k] || 0) + 1; });
  console.log(JSON.stringify(types));
  console.log("검산", w.OMOK_PUZZLES.length, "문제 —", bad ? bad + "개 문제 있음" : "모두 통과");
  process.exit(bad ? 1 : 0);
}
if (process.argv.includes("--check")) check(); else build();
