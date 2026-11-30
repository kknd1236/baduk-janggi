/* 수업 · 예제 디스켓 검산.  node docs/hakwon/tools/test_lessons.js
 * 1) 모든 과제의 정답이 채점을 통과하고, 처음 코드(starter)와 빈 답은 탈락하는가
 * 2) 수업 · 교재의 보기 프로그램이 어셈블되고 끝까지 도는가
 * 3) 예제 디스켓이 실제로 돌아가는가(키를 넣어 가며) 4) 봇 과제가 예제 봇으로 끝까지 도는가
 */
const fs = require("fs"), path = require("path");
const HALL = path.join(__dirname, "..", "..", "hall");
const M = require(path.join(HALL, "hakwon_machine.js"));
const L = require(path.join(HALL, "hakwon_lessons.js"));
const D = require(path.join(HALL, "hakwon_disks.js"));
const B = require(path.join(HALL, "hakwon_bots.js"));
let pass = 0, fail = 0;
const ok = (c, name) => { if (c) pass++; else { fail++; console.log("실패:", name); } };
const H = M.FRAME;

for (const x of L.list) {
  const t = x.task;
  if (t.lang === "quiz") {
    ok(L.grade(x, t.quiz.map(q => q[1])).ok, x.id + " 정답");
    ok(!L.grade(x, []).ok, x.id + " 빈 답 탈락");
  } else {
    const sol = t.solutionDisk ? D.get(t.solutionDisk).src : t.solution;
    const r = L.grade(x, sol);
    ok(r.ok, x.id + " 정답: " + r.msg);
    if (t.lang === "bot") console.log(" ", x.id, r.msg);
    ok(!L.grade(x, t.starter || "").ok, x.id + " 처음 코드 탈락");
    ok(t.hints.length === 3, x.id + " 힌트 3개");
  }
  if (x.ex) {
    const b = L.build(x.ex, x.exLang || "asm");
    ok(b.ok, x.id + " 보기 어셈블 " + JSON.stringify(b.errors));
    if (b.ok && x.exLang !== "mon") { const m = new M.Machine({ seed: 3, keys: "A" }); m.load(b.segments); const run = m.call(b.start); ok(run.why === "end", x.id + " 보기 실행 " + run.why); }
  }
  ok(fs.existsSync(path.join(__dirname, "..", x.book, "README.md")), x.id + " 교재 장 " + x.book);
}

// 예제 디스켓
const boot = (id, opt) => { const r = M.assemble(D.get(id).src); if (!r.ok) throw new Error(id + JSON.stringify(r.errors)); const m = new M.Machine(Object.assign({ seed: 9 }, opt)); m.load(r.segments); m.go(r.start); m.labels = r.labels; return m; };
const pix = (m, c) => { let n = 0; for (let i = 0; i < 1920; i++) if (m.mem[M.LORES + i] === c) n++; return n; };
for (const d of D.list) ok(M.assemble(d.src).ok, "디스켓 어셈블 " + d.id);
for (const id of ["hello", "scale", "colors", "goban", "janggi", "hwatu"]) { const m = boot(id); const r = m.run(5000000); ok(r && r.why === "end", "디스켓 끝 " + id); }
let m = boot("guess", { rnd: [3], keys: "1234" }); m.run(3000000); ok(m.text().includes("YES! TRIES"), "숫자 맞히기: 정답 4 를 네 번째에 맞힘");
m = boot("oddeven", { keys: "1" }); m.run(3000000); ok(/YOU (WIN|LOSE)/.test(m.text()), "홀짝 판정");
m = boot("dice", { keys: " " }); m.run(4000000); ok(pix(m, 1) > 0 && m.clickCount >= 14, "주사위 굴리기");
m = boot("walls"); m.run(H * 3); m.pad = 8; m.run(H * 400); ok(m.mem[m.labels.X0] === 38, "점이 오른쪽 벽 앞에서 섬");
m = boot("tail"); m.run(H * 600); ok(m.mem[m.labels.HEAD] > 20 && pix(m, 12) > 100, "뱀 꼬리: 움직이다 벽에서 끝");
const h0 = m.mem[m.labels.HEAD]; m.type(" "); m.run(H * 20); ok(m.mem[m.labels.HEAD] < h0, "뱀 꼬리: 아무 키로 새 판");
m = boot("brick");
for (let f = 0; f < 40000 && (f < 5 || m.mem[m.labels.LEFT]); f++) { const bx = m.mem[m.labels.BX], px = m.mem[m.labels.PADX]; m.pad = bx < px + 3 ? 4 : bx > px + 4 ? 8 : 0; m.run(H); }
m.run(H * 5); ok(m.mem[m.labels.LEFT] === 0 && pix(m, 5) === 1920, "벽돌 열 장 모두 깨면 초록 화면");

// 봇
const GAMES = +process.argv[2] || 100;   // 오목 판 수
const bj = M.assemble(D.get("bj-bot").src), job = B.blackjack(bj); job.play(100000);
const basic = B.reference("basic", 100000);
ok(!job.error && Math.abs(job.stats.net - basic.net) < 1, `블랙잭 예제 봇 = 기본 전략 (${job.stats.net} / ${basic.net})`);
for (const k of Object.keys(B.BJ_REF)) console.log("  블랙잭", B.BJ_REF[k].name, (B.reference(k, 200000).net / 200000).toFixed(4));
const om = M.assemble(D.get("om-bot").src);
for (const lv of Object.keys(B.OMOK)) {
  const t0 = Date.now(), j = B.omok(om, { level: lv }); j.play(GAMES);
  ok(!j.error && j.stats.n === GAMES, "오목 예제 봇 끝까지 " + lv + " " + j.error);
  console.log(`  오목 예제 봇 대 ${B.OMOK[lv].name}: ${j.stats.win}승 ${j.stats.lose}패 ${j.stats.push}무, 한 수 평균 ${j.stats.cycles / j.stats.asks | 0} 클럭, ${Date.now() - t0}ms`);
}
console.log(`통과 ${pass} · 실패 ${fail}`);
process.exit(fail ? 1 : 0);
