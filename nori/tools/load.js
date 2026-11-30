// 놀이 파일(docs/hall)을 node 에서 부르는 도움 — 읽기만 한다.
const path = require("path");
const HALL = path.join(__dirname, "..", "..", "hall");
global.window = global; window.addEventListener = window.addEventListener || (() => {});
// 놀이 파일은 window 가 없어야 규칙만 내보낸다
const need = (f) => { const w = global.window; delete global.window; try { return require(path.join(HALL, f)); } finally { global.window = w; } };
// cards.js 는 화면용 미리 받기를 해서, 부르는 동안만 빈 document 를 둔다
global.document = { readyState: "complete" }; window.requestIdleCallback = () => {};
require(path.join(HALL, "cards.js")); require(path.join(HALL, "hwatu.js"));
delete global.document;
module.exports = { HALL, Cards: window.Cards, Hwatu: window.Hwatu, need };
