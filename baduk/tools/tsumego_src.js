/* 사활 문제 목록 — build_tsumego.js 가 읽어 풀이 나무를 만든다(정답은 풀이기가 끝까지 읽어 정함).
   그림: X 흑 · O 백 · . 빈 점. 위·왼쪽이 실제 판 끝. 사람은 늘 흑, 흑이 먼저.
   attacker "b" = 흑이 잡는 문제, "w" = 흑이 사는 문제.
   ok / no 글은 풀이기 결과와 맞게 「무엇이 급소인지」만 말한다(좌표는 쓰지 않음). 없으면 잡기 · 살기에 맞는 기본 글.
   ,(쉼표)는 바깥 빈 점 — 실전 모양의 열린 쪽. 실전형 문제는 find_tsumego.js 로 찾았다. */
const ALL = [
  // ── 입문 · 18~10급 ──────────────────────────────
  { id: "r1", level: "입문", title: "귀의 일자 셋", attacker: "b",
    rows: ["...OX..", "OOOOX..", "XXXXX..", ".......", "......."],
    ok: "정답! 일자로 늘어선 세 칸은 한가운데가 급소. 백은 눈을 둘로 나눌 수 없습니다.",
    no: "백이 한가운데를 차지해 두 눈으로 살았습니다. 일자 셋은 가운데가 급소." },
  { id: "r2", level: "입문", title: "귀의 구부린 셋", attacker: "b",
    rows: ["..OX..", ".OOX..", "OOXX..", "XXX...", "......", "......"],
    ok: "정답! 구부린 셋은 꺾인 자리가 급소. 백은 눈 하나뿐입니다.",
    no: "백이 꺾인 자리를 차지해 살았습니다. 구부린 셋은 꺾인 곳이 급소." },
  { id: "r3", level: "입문", title: "두 눈 만들기", attacker: "w",
    rows: ["....XO..", "XXXXXO..", "OOOOOO..", "........"],
    ok: "정답! 네 칸 집을 둘로 나눠 두 눈이 생겼습니다.",
    no: "백이 집 안에 들어와 눈을 하나로 만들었습니다. 네 칸을 둘로 나누는 자리를 찾아보세요." },

  // ── 초급 · 9~6급 ───────────────────────────────
  { id: "e2", level: "초급", title: "정(丁)자 넷", attacker: "b",
    rows: ["...OX..", "O.OOX..", "OOOXX..", "XXXX...", ".......", "......."],
    ok: "정답! 정자(丁) 모양 넷은 세 칸과 모두 닿는 한가운데가 급소. 백은 죽었습니다.",
    no: "백이 한가운데를 차지해 두 눈으로 살았습니다. 정자 넷의 급소는 가운데." },
  { id: "e3", level: "초급", title: "뭉친 다섯(포도오궁)", attacker: "b",
    rows: ["...OX..", "..OOX..", "OOOXX..", "XXXX...", ".......", "......."],
    ok: "정답! 뭉친 다섯은 네모 덩어리에서 삐져나온 칸과 닿는 자리가 급소입니다.",
    no: "백이 급소를 차지해 살았습니다. 네모 넷 + 하나 모양의 급소를 찾아보세요." },

  // ── 중급 · 5~1급 (지금 자리) ─────────────────────
  { id: "m4", level: "중급", title: "2선 다섯 점(귀)", attacker: "b",
    rows: ["......X..", "OOOOOXX..", "XXXXXX...", "........."],
    ok: "정답! 2선에 늘어선 돌은 집이 좁습니다. 1선 급소로 줄이고 마무리했습니다.",
    no: "백이 집을 넓혀 살았습니다. 귀의 2·1 자리나 끝돌 밑 1선 급소를 찾아보세요." },
  { id: "m5", level: "중급", title: "2선 일곱 점(변) — 막힌 뒤", attacker: "b",
    rows: ["X.......X..", "XOOOOOOOX..", "XXXXXXXXX..", "..........."],
    ok: "정답! 끝에서 1선을 밀어 집을 줄이고, 남은 집의 급소를 차지했습니다. 「여섯 죽고 여덟 산다」 — 일곱은 먼저 두는 쪽 편.",
    no: "백이 집을 넓게 지켜 살았습니다. 끝에서부터 1선으로 밀어 보세요." },

  // ── 유단 · 초단~3단 ─────────────────────────────

  // ── 실전형(find_tsumego.js 로 찾고 풀이기로 확인) ──
  { id: "e6", level: "초급", title: "실전 귀 — 잡기", attacker: "b",
    rows: ["O.OOX,,", ".....X,", "OOOOX,,", "XXXX,,,", ",,,,,,,"] },
  { id: "e7", level: "초급", title: "실전 변 — 안에 놓인 흑 한 점", attacker: "b",
    rows: [",XO...x.OX,", ",XO.OOOOOX,", ",,XOXXXXX,,", ",,,X,,,,,,,", ",,,,,,,,,,,"] },
  { id: "e8", level: "초급", title: "실전 귀 — 살기", attacker: "w",
    rows: ["..XXO,,", "....XO,", "XXXXO,,", "OOOO,,,", ",,,,,,,"] },
  { id: "m9", level: "중급", title: "실전 귀 — 잡기 ②", attacker: "b",
    rows: ["...OX,", "OO.OX,", "X..OX,", ",X.X,,", ",,X,,,", ",,,,,,"] },
  { id: "m10", level: "중급", title: "실전 귀 — 잡기 ③(흑 한 점이 안에)", attacker: "b",
    rows: ["..O.OX,", ".x..OX,", "OOOOX,,", "XXXX,,,", ",,,,,,,"] },
  { id: "m13", level: "중급", title: "실전 귀 — 살기 ①", attacker: "w",
    rows: ["...XO,", "X...O,", "..XO,,", "XXO,,,", "OO,,,,", ",,,,,,"] },
  { id: "m14", level: "중급", title: "실전 변 — 살기", attacker: "w",
    rows: [",OX..XO,", ",OX..XO,", ",OX..XO,", ",,OXXO,,", ",,,OO,,,", ",,,,,,,,"] },
  { id: "m15", level: "중급", title: "실전 귀 — 살기 ②(백 한 점이 안에)", attacker: "w",
    rows: ["...XO,", ".XXO,,", ".oXO,,", "XXO,,,", "OO,,,,", ",,,,,,"] },
  { id: "m16", level: "중급", title: "실전 귀 — 살기 ③", attacker: "w",
    rows: [".XoXO,", "...XO,", ".XXO,,", "XOXO,,", "O,O,,,", ",,,,,,"] },
  { id: "m17", level: "중급", title: "실전 귀 — 살기 ④", attacker: "w",
    rows: ["....XO,", "..XXO,,", "X.XO,,,", "OXXO,,,", ",OO,,,,", ",,,,,,,"] },
  { id: "d2", level: "유단", title: "실전 귀 — 잡기(세 수)", attacker: "b",
    rows: ["OxOX,,", "..OOX,", "...OX,", "OOOX,,", "XXX,,,", ",,,,,,"] },
  { id: "d3", level: "유단", title: "실전 귀 — 살기(세 수)", attacker: "w",
    rows: ["...XO,", ".XXO,,", "..XO,,", "XXO,,,", "OO,,,,", ",,,,,,"] },
  // ── 찾기 도구로 더 찾은 실전형 · 패 문제(merge_found.js 가 만든 tsumego_found.js) ──
  ...require("./tsumego_found.js"),
  // ── 확인된 문제의 마지막 한 수 자리로 만든 입문 · 초급(derive_easy.js 가 만든 tsumego_easy.js) ──
  ...(() => { try { return require("./tsumego_easy.js"); } catch (e) { return []; } })(),
  // ── 유단: 큰 모양 · 흑 3~5수, 깊이 40 · 60 결과가 같은 것(merge_dan.js 가 만든 tsumego_dan.js) ──
  ...(() => { try { return require("./tsumego_dan.js"); } catch (e) { return []; } })(),
  // ── 고전: 현현기경 · 기경중묘의 돌 모양, 바깥에 공격 쪽 테(#)를 둘러 풀이기로 읽은 것(merge_classic.js 가 만든 tsumego_classic.js) ──
  ...(() => { try { return require("./tsumego_classic.js"); } catch (e) { return []; } })(),
];
// 같은 모양(공격 쪽 + 그림)이 두 번 나오면 앞의 것(손 문제)만 둔다 — m14 와 찾은 f33 이 같았음(2026-11-28)
const seenShape = new Set();
/* 벽 고침(2026-11-28 KataGo 재검증): 공격 쪽 벽 돌의 활로가 바깥 빈 점(,) 하나뿐이면 실제 판에서는 지키는 쪽이 그 점에 두어 벽을 따내고 살(잡을) 수 있다.
   풀이기는 벽을 잡히지 않는다고 보므로 답은 그대로지만 그림이 거짓말이 된다 — 그 점을 공격 쪽 돌로 채워 벽을 이어 준다(풀이 나무는 바뀌지 않음).
   { id: [[x, y], …] } — 채울 점. KataGo 가 「틀린 수인데 흑 성공」으로 걸고 까닭이 이것인 문제만. */
const WALL_FIX = { // 2026-11-28: KataGo 가 걸고 약한 벽이 있던 65문제(풀이 나무는 모두 그대로임을 확인)
  m17: [[0,4]],
  f7: [[0,2]],
  f23: [[0,3]],
  f24: [[5,0]],
  f29: [[4,0]],
  f32: [[0,4]],
  f35: [[0,3]],
  f37: [[0,0],[4,3]],
  f45: [[3,0]],
  f56: [[0,2]],
  f59: [[0,4]],
  f60: [[5,0]],
  f63: [[0,4]],
  f66: [[0,4]],
  f67: [[5,0],[0,4]],
  f68: [[0,5]],
  f69: [[0,3]],
  f70: [[0,4]],
  f84: [[0,3]],
  f91: [[0,2]],
  f92: [[5,0]],
  f106: [[6,0]],
  f109: [[0,4]],
  f114: [[0,3],[6,0]],
  f116: [[0,2],[6,1]],
  f117: [[5,0]],
  f121: [[3,0]],
  f140: [[0,3],[6,0]],
  f141: [[0,3]],
  f146: [[4,0]],
  f157: [[0,3]],
  ez19: [[4,0]],
  ez22: [[5,0]],
  dn10: [[4,0],[0,4]],
  dn11: [[4,0],[0,4]],
  dn14: [[0,3]],
  dn15: [[0,2]],
  dn16: [[4,0]],
  dn19: [[1,4]],
  dn22: [[0,4]],
  dn23: [[0,1]],
  dn24: [[4,0],[0,4]],
  dn25: [[0,4]],
  dn26: [[0,4]],
  dn29: [[0,4]],
  dn30: [[0,3]],
  dn35: [[0,2]],
  dn36: [[0,4]],
  dn38: [[0,3]],
  dn39: [[4,0],[0,4]],
  dn45: [[0,4]],
  dn47: [[0,4]],
  dn48: [[0,5]],
  dn49: [[0,4]],
  dn52: [[0,4]],
  dn53: [[5,0],[0,4]],
  dn55: [[5,0]],
  dn56: [[0,3]],
  dn57: [[0,3]],
  dn58: [[4,0]],
  dn59: [[0,3]],
  dn60: [[0,3]],
  dn65: [[0,3]],
  dn66: [[0,3]],
  cl4: [[2,0],[8,2]],
};
const fixWall = p => {
  const pts = WALL_FIX[p.id]; if (!pts || REVIVE[p.id]) return p; // 되살린 그림에는 벽 고침이 이미 들어 있음
  const rows = p.rows.map(r => [...r]), st = p.attacker === "b" ? "X" : "O";
  for (const [x, y] of pts) { if (rows[y][x] !== ",") throw new Error("벽 고침 자리가 바깥 빈 점이 아님: " + p.id + " " + x + "," + y); rows[y][x] = st; }
  return { ...p, rows: rows.map(r => r.join("")) };
};
/* 뺀 문제(2026-11-29 KataGo 재검증, check_results/tsumego_drop.json — id 는 다시 쓰지 않음):
   「모형」 백이 먼저 두어도 KataGo 판(바깥을 막은 벽)에서는 지키는 쪽이 죽음 — 우리 답이 바깥 빈 점(,)으로 나가 사는 것에 기대어, 실제 판에서는 틀린 수도 성공할 수 있음.
   「둘째답」 백이 먼저 두면 살지만, 우리가 「틀린 수」라 한 수로도 KataGo 는 흑 성공(소유 0.5 넘음) — 정답이 하나 더 있는 셈.
   「모호」 틀린 수 뒤 소유가 0 위(흑 쪽)로 갈림. */
const DROP = process.env.NO_DROP ? {} : require("./check_results/tsumego_drop.json"); // NO_DROP=1: 뺀 문제도 (되살리기 도구용)
/* 되살린 문제(2026-11-29, revive_tsumego.js): 뺀 문제의 바깥 빈 점(,)을 공격 쪽 테(#)로 막아 우리 풀이기(깊이 40 · 60)와 KataGo 가 첫 수 · 틀린 수를 똑같이 본 것.
   { id: 막은 그림 rows } — DROP 보다 앞섬. */
let REVIVE = {}; try { REVIVE = require("./check_results/tsumego_revive.json"); } catch (e) {}
for (const id of Object.keys(REVIVE)) delete DROP[id];
module.exports = ALL.filter(p => !DROP[p.id]).map(p => REVIVE[p.id] && !process.env.NO_DROP ? { ...p, rows: REVIVE[p.id] } : p).filter(p => { const k = p.attacker + (p.ko ? "k" : "") + p.rows.join("/"); if (seenShape.has(k)) return false; seenShape.add(k); return true; }).map(fixWall);
