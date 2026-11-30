// 오목 규칙 · 금수 판정 시험: node docs/omok/tools/test_rules.js
const R = require("../../hall/omok_rules.js");
let fail = 0, n = 0;
const eq = (name, got, want) => { n++; const a = JSON.stringify(got), b = JSON.stringify(want); if (a !== b) { fail++; console.log("FAIL", name, "→", a, "기대", b); } };
// "H8 J8" 꼴로 돌 놓기
function board(black, white) {
  const b = new Int8Array(R.N2);
  for (const [s, c] of [[black, 1], [white, 2]]) (s || "").split(/\s+/).filter(Boolean).forEach(p => { const i = R.at(p); if (i < 0 || b[i]) throw new Error("bad " + p); b[i] = c; });
  return b;
}
const f = (b, p, rule, c) => R.forbidden(b, R.at(p), c || 1, rule || "renju");
const win = (b, p, rule, c) => !!R.winLine(b, R.at(p), c || 1, rule);

// 다섯 · 장목
const five = board("D8 E8 F8 G8");
eq("다섯 free", win(five, "H8", "free"), true);
eq("다섯 renju", win(five, "H8", "renju"), true);
const six = board("C8 D8 E8 G8 H8");   // F8 → 여섯
eq("장목 free 승", win(six, "F8", "free"), true);
eq("장목 renju 흑은 승 아님", win(six, "F8", "renju"), false);
eq("장목 renju 흑 금수", f(six, "F8"), "overline");
eq("장목 korean 승 아님", win(six, "F8", "korean"), false);
eq("장목 korean 둘 수는 있음", f(six, "F8", "korean"), null);
const sixW = board("", "C8 D8 E8 G8 H8");
eq("장목 renju 백 승", win(sixW, "F8", "renju", 2), true);
eq("백은 금수 없음", f(sixW, "F8", "renju", 2), null);

// 삼삼
const t33 = board("F8 G8 H6 H7");   // H8 → 가로 열린 삼 + 세로 열린 삼
eq("삼삼 renju", f(t33, "H8"), "33");
eq("삼삼 korean 흑", f(t33, "H8", "korean"), "33");
eq("삼삼 korean 백", f(board("", "F8 G8 H6 H7"), "H8", "korean", 2), "33");
eq("삼삼 free 없음", f(t33, "H8", "free"), null);
eq("삼삼 renju 백 자유", f(board("", "F8 G8 H6 H7"), "H8", "renju", 2), null);
// 띈 삼도 삼
eq("띈 삼 삼삼", f(board("E8 G8 H6 H7"), "H8"), "33");
// 한쪽이 막힌 삼은 열린 삼이 아님
eq("막힌 삼 → 삼삼 아님", f(board("F8 G8 H6 H7", "E8"), "H8"), null);
// 벽 쪽: A8 B8 + C8 은 열린 삼 아님
eq("벽 삼", f(board("A8 B8 C6 C7"), "C8"), null);
// 양끝 한 칸 건너 상대 돌: ●●● 가 ○·●●●·○ 이면 열린 사를 못 만듦
eq("양쪽 좁은 삼", f(board("G8 H8 J6 J7", "E8 L8"), "J8"), null);
eq("한쪽만 좁음 → 삼삼", f(board("G8 H8 J6 J7", "E8"), "J8"), "33");

// 사사
eq("사사(두 방향)", f(board("E8 F8 G8 H5 H6 H7", "D8 H4"), "H8"), "44");
eq("한 줄 사사 X.XXX.X", f(board("D8 F8 G8 K8"), "H8"), "44");
eq("한 줄 사사 XXX.X.XXX 꼴", f(board("C8 D8 E8 J8 K8 L8"), "G8"), "44");
eq("사사 korean 허용", f(board("E8 F8 G8 H5 H6 H7", "D8 H4"), "H8", "korean"), null);
// 사삼은 금수 아님
eq("사삼 허용", f(board("E8 F8 G8 H6 H7", "D8"), "H8"), null);
// 열린 사 하나는 사사 아님(다섯 자리가 둘이어도 사는 하나)
eq("열린 사는 하나", R.fourCount(board("E8 F8 G8"), R.at("H8"), 1, "renju"), 1);

// 다섯이 금수보다 먼저
eq("다섯이 되면 삼삼이어도 됨", f(board("D8 E8 F8 G8 H6 H7 J9 K10"), "H8"), null);
eq("다섯 + 장목 다른 줄 = 다섯이 먼저", f(board("D8 E8 F8 G8 H3 H4 H5 H6 H7"), "H8"), null);

// 거짓 금수: 한쪽 삼의 늘릴 자리가 모두 금수라 삼이 아님
// 가로 F8 G8 + H8: 열린 사가 되는 자리는 E8 · J8. 둘 다 장목/금수가 되게 하면 H8 은 삼삼이 아니다
const fake = board("F8 G8 H6 H7 E5 E6 E7 E9 E10 J5 J6 J7 J9 J10");   // E8, J8 은 세로 장목
eq("거짓 금수 — E8 은 장목", f(fake, "E8"), "overline");
eq("거짓 금수 — J8 은 장목", f(fake, "J8"), "overline");
eq("거짓 금수 — H8 은 둘 수 있음", f(fake, "H8"), null);
// 사사 때문에 삼이 아닌 경우
const fake44 = board("F8 G8 H6 H7 E5 E6 E7 B5 C6 D7 J5 J6 J7 M5 L6 K7", "E4 A4 J4 N4");
eq("E8 은 사사", f(fake44, "E8"), "44");
eq("J8 은 사사", f(fake44, "J8"), "44");
eq("거짓 금수(사사) — H8 은 둘 수 있음", f(fake44, "H8"), null);

// Game
const g = new R.Game({ rule: "renju" });
"H8 A1 H9 A2 F10 A3 G10 C1".split(" ").forEach(p => g.play(R.at(p)));
eq("Game 금수 거절", g.play(R.at("H10")).err, "33");
eq("Game 금수 목록", g.forbiddenPoints().map(x => R.label(x.i) + x.why), ["H1033"]);
eq("Game 돌 그대로", g.moves.length, 8);
const g2 = new R.Game({ rule: "free" });
"H8 H9 J8 J9 K8 K9 L8 L9 M8".split(" ").forEach(p => g2.play(R.at(p)));
eq("Game 승", [g2.over && g2.over.winner, g2.over && g2.over.line.length], [1, 5]);
const back = R.Game.fromSGF(g2.toSGF());
eq("SGF 왕복", [back.moves.length, back.over.winner, back.rule], [9, 1, "free"]);
g2.undo(); eq("무르기", [g2.over, g2.moves.length, g2.toPlay], [null, 8, 1]);
const g3 = new R.Game(); g3.play(112); g3.resign(2);
eq("기권 SGF", R.Game.fromSGF(g3.toSGF()).over.how, "resign");

// VCF
eq("VCF 1수", R.vcf(board("D8 E8 F8 G8"), 1, "free", 3).line.length, 1);
const v = R.vcfShortest(board("E8 F8 G8 H6 H7", "D8"), 1, "free", 5);   // H8 사삼 → 삼만으로는 VCF 아님
eq("사삼 = 사 두 번(VCF 2수)", v && v.n, 2);
eq("VCF 없음", R.vcf(board("E8 F8"), 1, "free", 6), null);

console.log(n - fail, "/", n, fail ? "FAILED" : "OK");
process.exit(fail ? 1 : 0);
