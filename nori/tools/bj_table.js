// 블랙잭 기본 전략표(마크다운)를 앱의 strategy 함수에서 그대로 뽑는다. node bj_table.js
const { need } = require("./load.js");
const BJ = need("blackjack.js");
const c = (r) => ({ r });
const UPS = [2, 3, 4, 5, 6, 7, 8, 9, 10, 1];
const W = { hit: "히", stand: "스", double: "**더**", split: "**나**" };
const head = "| 내 패 | " + UPS.map((u) => (u === 1 ? "A" : u)).join(" | ") + " |\n|---|" + UPS.map(() => "---").join("|") + "|";
const row = (n, cards, split) => "| " + n + " | " + UPS.map((u) => W[BJ.strategy(cards, c(u), { hit: true, stand: true, double: true, split })]).join(" | ") + " |";
console.log(head); [["17 이상", [10, 7]], ["13~16", [10, 6]], ["13", [10, 3]], ["12", [10, 2]], ["11", [6, 5]], ["10", [6, 4]], ["9", [5, 4]], ["5~8", [5, 3]]].forEach(([n, x]) => console.log(row(n, x.map(c))));
console.log(head); for (let x = 9; x >= 2; x--) console.log(row("A," + x, [c(1), c(x)]));
console.log(head); for (const r of [1, 10, 9, 8, 7, 6, 5, 4, 3, 2]) console.log(row(r === 1 ? "A,A" : r + "," + r, [c(r), c(r)], true));
