/* 사활 풀이기 — 귀나 변의 닫힌 자리 안에서 끝까지 수를 읽는다.
   브라우저(window.LifeDeath)와 node(require) 둘 다에서 쓴다.
   브라우저의 사활 판은 미리 만들어 둔 풀이 나무(tsumego_data.js)만 읽고, 이 파일은 그 판을 두는 규칙(따냄·자충·패)에 쓴다.
   풀이 나무는 docs/baduk/tools/build_tsumego.js 가 이 파일의 풀이기로 만든다.

   문제 그림(rows): 위·왼쪽이 실제 판 끝, 오른쪽·아래는 잘린 쪽.
     X / O  : 흑 / 백 돌        x / o : 「안쪽」 돌(울타리가 아닌, 다툼 자리 안의 돌)
     .      : 빈 점
     ,      : 바깥 빈 점(화면에는 빈 점, 다툼 자리 밖 — 실전 모양에서 열린 쪽을 막는 데 씀.
              다툼 자리의 빈 점이 바깥과 닿으면 그쪽으로 나가면 살 수 있다는 뜻이 된다)
     #      : 공격 쪽 바깥 세력(고전 문제의 테). 풀이기에는 잡히지 않는 공격 쪽 돌, 화면에는 옅은 띠.
              그림 오른쪽 · 아래 끝(또는 왼쪽 끝)에 한 줄로 두르고, 그 너머(그림 밖 빈 점)가 테의 활로가 된다.
   attacker: 잡으러 가는 쪽("b" | "w"). 지키는 쪽 돌이 있는 닫힌 자리가 다툼 자리(region).
   울타리(대문자 공격 돌)는 바깥에 활로가 있어 잡히지 않는다고 본다.

   승패: 공격 쪽은 다툼 자리 안의 지키는 돌을 모두 따내면 이긴다.
         두 번 이어 쉬면(패스) 지키는 쪽이 산 것(빅도 삶). 읽는 길이에 한도가 있고, 한도를 넘으면 지키는 쪽 편으로 본다.
   패: 단순 패 규칙(바로 되따내기 금지). 쉬면 패 금지가 풀린다. */
(function (root) {
  "use strict";
  const N = 19;

  function parse(p) {
    const board = new Int8Array(N * N); // 0 빈, 1 흑, 2 백
    const inner = new Set(), outside = new Set(), frame = new Set();
    const att = p.attacker === "b" ? 1 : 2, def = 3 - att;
    p.rows.forEach((row, y) => [...row.replace(/\s+/g, "")].forEach((ch, x) => {
      const i = y * N + x;
      if (ch === "X" || ch === "x") board[i] = 1;
      if (ch === "O" || ch === "o") board[i] = 2;
      if (ch === "x" || ch === "o") inner.add(i);
      if (ch === ",") outside.add(i);
      if (ch === "#") { board[i] = att; frame.add(i); }
    }));
    const H = p.rows.length, W = p.rows[0].replace(/\s+/g, "").length;
    const region = new Set(), stack = [];
    for (let i = 0; i < N * N; i++) if (board[i] === def) { region.add(i); stack.push(i); }
    while (stack.length) {
      const i = stack.pop(), x = i % N, y = (i / N) | 0;
      if (x >= W - 1 || y >= H - 1) throw new Error("다툼 자리가 그림 밖으로 샌다: " + x + "," + y);
      for (const j of nb(i)) {
        if (region.has(j) || outside.has(j)) continue;
        if (board[j] === 0 || board[j] === def || inner.has(j)) { region.add(j); stack.push(j); }
      }
    }
    for (const i of region) if (board[i] === def && nb(i).some(j => outside.has(j)))
      throw new Error("지키는 돌이 바깥(,)에 바로 닿아 있다: " + (i % N) + "," + ((i / N) | 0));
    const R = [...region].sort((a, b) => a - b);
    for (let i = 0; i < N * N; i++) if (board[i] === att && !region.has(i)) {
      const g = groupOf(board, i);
      if (![...g.libs].some(l => !region.has(l))) throw new Error("울타리 돌에 바깥 활로가 없다: " + (i % N) + "," + ((i / N) | 0));
    }
    return { board, region: R, att, def, W, H, frame };
  }

  function nb(i) {
    const x = i % N, y = (i / N) | 0, r = [];
    if (x > 0) r.push(i - 1); if (x < N - 1) r.push(i + 1);
    if (y > 0) r.push(i - N); if (y < N - 1) r.push(i + N);
    return r;
  }
  function groupOf(b, i) {
    const c = b[i], stones = [i], seen = new Set([i]), libs = new Set();
    for (let k = 0; k < stones.length; k++) for (const j of nb(stones[k])) {
      if (b[j] === 0) libs.add(j);
      else if (b[j] === c && !seen.has(j)) { seen.add(j); stones.push(j); }
    }
    return { stones, libs };
  }
  /* 빠른 무리 읽기(2026-11-28): 이웃 표 · 표시 배열로 Set 없이. 활로가 하나라도 보이면 바로 멈춘다.
     dead(b, i): i 무리에 활로가 없으면 돌 목록(찾은 차례는 groupOf 와 같음), 있으면 null */
  const NB = Array.from({ length: N * N }, (_, i) => Int16Array.from(nb(i)));
  const mark = new Int32Array(N * N), gst = new Int16Array(N * N);
  let stamp = 0;
  function dead(b, i) {
    // 표시 번호가 Int32 를 넘으면(한 프로세스에서 21억 번쯤) 표시가 맞지 않아 무리를 끝없이 늘리다 멈췄다 — 차기 전에 비운다 (2026-12-05)
    if (++stamp > 0x3fffffff) { mark.fill(0); stamp = 1; }
    const c = b[i]; mark[i] = stamp; gst[0] = i; let n = 1;
    for (let k = 0; k < n; k++) {
      const a = NB[gst[k]];
      for (let t = 0; t < a.length; t++) {
        const j = a[t], v = b[j];
        if (v === 0) return null;
        if (v === c && mark[j] !== stamp) { mark[j] = stamp; gst[n++] = j; }
      }
    }
    return Array.from(gst.subarray(0, n));
  }
  // 둔다: 새 판 · 패 자리 · 따낸 돌. 둘 수 없으면 null (뜻은 groupOf 로 쓰던 때와 같음)
  function play(b, i, c, ko) {
    if (b[i] !== 0 || i === ko) return null;
    const nbd = b.slice(); nbd[i] = c;
    let caps = [];
    const a = NB[i], e = 3 - c;
    for (let t = 0; t < a.length; t++) if (nbd[a[t]] === e) {
      const g = dead(nbd, a[t]);
      if (g) { for (const s of g) nbd[s] = 0; caps = caps.length ? caps.concat(g) : g; }
    }
    let single = true, libs = 0;
    for (let t = 0; t < a.length; t++) { const v = nbd[a[t]]; if (v === c) single = false; else if (v === 0) libs++; }
    if (single ? libs === 0 : dead(nbd, i)) return null; // 자충 금지
    const newKo = (caps.length === 1 && single && libs === 1) ? caps[0] : -1;
    return { board: nbd, ko: newKo, captured: caps };
  }

  /* 이기고 지기만 읽는 풀이기(깊이 한도 + 기억).
     aw(b, toMove, passes, ko, d): 공격 쪽이 d 수 안에 이기나
     opts.koFree: 이 색(1 흑 · 2 백)은 팻감이 끝없이 있다고 본다 — 패 금지를 받지 않고 바로 되따낼 수 있다.
       「무조건 잡기/살기」는 상대에게 팻감을 다 준 채로 이겨야 하고(koFree = 상대),
       「패로 만들기」는 내게 팻감을 다 주면 이기지만 상대에게 주면 지는 것이다. */
  function Solver(P, maxDepth, opts) {
    const MAXD = maxDepth || 40, KF = (opts && opts.koFree) || 0;
    const winAt = new Map(), failAt = new Map(), lost = new Set();
    const RG = Int16Array.from(P.region), RL = RG.length, DEF = P.def, kb = new Uint16Array(RL);
    const defLeft = b => { for (let k = 0; k < RL; k++) if (b[RG[k]] === DEF) return true; return false; };
    // 자리의 돌 모양(0·1·2 → "0"·"1"·"2") + 차례 + 쉰 수 + 패 자리 — 예전 join("") 과 같은 글
    const key = (b, t, p, ko) => { for (let k = 0; k < RL; k++) kb[k] = 48 + b[RG[k]]; return String.fromCharCode.apply(null, kb) + t + p + "," + ko; };
    let capped = false;
    function aw(b, t, p, ko, d) {
      if (!defLeft(b)) return true;
      if (p >= 2) return false;
      if (d <= 0) { capped = true; return false; }
      const k = key(b, t, p, ko);
      if (lost.has(k)) return false;
      const w = winAt.get(k); if (w !== undefined && w <= d) return true;
      const fl = failAt.get(k); if (fl !== undefined && fl >= d) { capped = true; return false; }
      const outer = capped; capped = false;
      let res;
      if (t === P.att) {
        res = false;
        for (const i of P.region) {
          const r = play(b, i, t, t === KF ? -1 : ko);
          if (r && aw(r.board, 3 - t, 0, r.ko, d - 1)) { res = true; break; }
        }
        if (!res) res = aw(b, 3 - t, p + 1, -1, d - 1);
      } else {
        res = aw(b, 3 - t, p + 1, -1, d - 1);
        if (res) for (const i of P.region) {
          const r = play(b, i, t, t === KF ? -1 : ko);
          if (r && !aw(r.board, 3 - t, 0, r.ko, d - 1)) { res = false; break; }
        }
      }
      if (res) winAt.set(k, Math.min(d, winAt.get(k) ?? Infinity));
      else if (capped) failAt.set(k, Math.max(d, failAt.get(k) ?? -1));
      else lost.add(k);
      capped = capped || outer;
      return res;
    }
    const attWins = (b, t, ko, passes) => aw(b, t, passes || 0, ko == null ? -1 : ko, MAXD);
    // 공격 쪽이 이길 때 몇 수(ply) 만에 이기나 — 버티는 수 고르기에 쓴다
    function distance(b, t, ko) {
      for (let d = 1; d <= MAXD; d++) if (aw(b, t, 0, ko == null ? -1 : ko, d)) return d;
      return Infinity;
    }
    const userWinsAfter = (b, user, ko) => attWins(b, 3 - user, ko) === (user === P.att);
    return {
      attWins, distance, userWinsAfter,
      // 끝났나: 상대가 두 번 이어 두어도(내가 손을 빼도) 결과가 그대로인가
      settled(b, user) {
        const opp = 3 - user;
        if (!userWinsAfter(b, user, -1)) return false;
        for (const i of P.region) {
          const r = play(b, i, opp, -1);
          if (r && !userWinsAfter(r.board, user, r.ko)) return false;
        }
        return true;
      }
    };
  }

  const api = { N, parse, play, groupOf, Solver };
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.LifeDeath = api;
})(typeof window !== "undefined" ? window : globalThis);
