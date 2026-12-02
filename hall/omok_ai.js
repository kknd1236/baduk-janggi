/* 오목 AI — 여섯 단계. window.OmokAI · 웹 워커(new Worker("omok_ai.js")) · node(require) 겸용. 규칙은 omok_rules.js.
   choose({ board, toPlay, rule, level, time? }) → { i, why, ms }
     모든 단계: 다섯은 꼭 만들고, 상대 사는 꼭 막고, 모양과 상관없는 빈 자리는 두지 않는다(실수는 그럴듯한 수 안에서만).
     1 콩이(입문)     모양 점수 상위 몇 수 가운데 아무거나. 상대 삼을 자주 놓친다.
     2 보리(초급)     좋은 모양 위주, 상대의 삼은 가끔 놓친다.
     3 다람(중급)     모양 점수가 가장 높은 자리(한 수 앞).
     4 연화(유단)     몇 수 앞(알파베타) + 짧은 사 연속.
     5 묵 사범(사범)   사 연속(VCF) 깊게, 상대의 사 연속도 미리 막음, 알파베타 반복 심화.
     6 현무(고수)     위에 더해 삼까지 섞은 위협 수(VCT), 더 깊고 오래(약 1.5초). */
(function (root) {
  "use strict";
  const inWorker = typeof importScripts === "function" && typeof window === "undefined" && typeof module === "undefined";
  if (inWorker) importScripts("omok_rules.js?v=1");
  const R = typeof module !== "undefined" && module.exports ? require("./omok_rules.js") : root.OmokRules;
  const N = R.N, N2 = R.N2, DIRS = R.DIRS;
  const now = () => (typeof performance !== "undefined" ? performance.now() : Date.now());

  const LEVELS = [
    { lv: 1, name: "콩이", grade: "입문", who: "갓 배운 새싹. 자주 놓쳐요." },
    { lv: 2, name: "보리", grade: "초급", who: "다섯은 꼭 막지만 삼은 깜빡깜빡." },
    { lv: 3, name: "다람", grade: "중급", who: "눈앞의 좋은 모양을 놓치지 않아요." },
    { lv: 4, name: "연화", grade: "유단", who: "몇 수 앞을 차분히 내다봐요." },
    { lv: 5, name: "묵 사범", grade: "사범", who: "사를 이어 몰아치는 길을 읽어요." },
    { lv: 6, name: "현무", grade: "고수", who: "위협을 섞어 깊이 읽는 최강." }
  ];

  // ── 모양표: 가운데에 내 돌을 둔 9칸(양옆 4칸씩, 0 빔 · 1 내 돌 · 2 막힘) → 모양
  const NONE = 0, TWO = 1, OPEN2 = 2, THREE = 3, OPEN3 = 4, FOUR = 5, OPEN4 = 6, FIVE = 7;
  const TABLE = (function () {
    const t = new Int8Array(6561).fill(-1);
    const runAt = (a, k) => { let n = 1; for (let i = k - 1; i >= 0 && a[i] === 1; i--) n++; for (let i = k + 1; i < 9 && a[i] === 1; i++) n++; return n; };
    const code = a => { let c = 0; for (let i = 0; i < 9; i++) if (i !== 4) c = c * 3 + a[i]; return c; };
    function kind(a) {
      const c = code(a); if (t[c] >= 0) return t[c];
      let res = NONE;
      if (runAt(a, 4) >= 5) res = FIVE;
      else {
        let fives = 0; const next = [];
        for (let i = 0; i < 9; i++) {
          if (a[i] !== 0) continue;
          a[i] = 1;
          const k = kind(a);
          if (k === FIVE) fives++; else next.push(k);
          a[i] = 0;
        }
        if (fives >= 2) res = OPEN4;
        else if (fives === 1) res = FOUR;
        else if (next.indexOf(OPEN4) >= 0) res = OPEN3;
        else if (next.indexOf(FOUR) >= 0) res = THREE;
        else if (next.indexOf(OPEN3) >= 0) res = OPEN2;
        else if (next.indexOf(THREE) >= 0) res = TWO;
      }
      return (t[c] = res);
    }
    const a = [0, 0, 0, 0, 1, 0, 0, 0, 0];
    const fill = i => { if (i === 9) { kind(a); return; } if (i === 4) return fill(5); for (let v = 0; v < 3; v++) { a[i] = v; fill(i + 1); } };
    fill(0);
    return t;
  })();
  // 자리마다 네 방향의 둘레 8칸
  const AROUND = [];
  for (let p = 0; p < N2; p++) AROUND.push(DIRS.map(d => [-4, -3, -2, -1, 1, 2, 3, 4].map(k => R.step(p, d, k))));
  function kinds(b, p, c, out) {
    for (let d = 0; d < 4; d++) {
      const a = AROUND[p][d]; let code = 0;
      for (let k = 0; k < 8; k++) { const q = a[k]; code = code * 3 + (q < 0 ? 2 : b[q] === 0 ? 0 : b[q] === c ? 1 : 2); }
      out[d] = TABLE[code];
    }
    return out;
  }
  const KBUF = [0, 0, 0, 0];
  const KSCORE = [0, 4, 24, 30, 260, 300, 5000, 100000];
  // c 가 p 에 두면 얼마나 좋은가(모양 점수)
  function pointScore(b, p, c) {
    kinds(b, p, c, KBUF);
    let s = 0, f = 0, o3 = 0, o4 = 0;
    for (let d = 0; d < 4; d++) { const k = KBUF[d]; if (k === FIVE) return 1000000; s += KSCORE[k]; if (k === FOUR) f++; if (k === OPEN3) o3++; if (k === OPEN4) o4++; }
    if (o4 || f >= 2) s += 40000; else if (f && o3) s += 30000; else if (o3 >= 2) s += 8000;
    return s;
  }
  const maxKind = (b, p, c) => { kinds(b, p, c, KBUF); return Math.max(KBUF[0], KBUF[1], KBUF[2], KBUF[3]); };

  // 돌 둘레 2칸 안의 빈 자리
  function nearEmpties(b) {
    const mark = new Uint8Array(N2), out = [];
    let any = false;
    for (let i = 0; i < N2; i++) {
      if (!b[i]) continue;
      any = true;
      const x = i % N, y = (i / N) | 0;
      for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
        const q = R.idx(x + dx, y + dy);
        if (q >= 0 && !b[q] && !mark[q]) { mark[q] = 1; out.push(q); }
      }
    }
    return any ? out : [7 * N + 7];
  }
  function ordered(b, c, rule, defW) {
    const opp = 3 - c, out = [];
    for (const p of nearEmpties(b)) {
      const att = pointScore(b, p, c), def = pointScore(b, p, opp);
      const x = p % N - 7, y = ((p / N) | 0) - 7;
      out.push({ p, att, def, s: att + def * (defW == null ? .9 : defW) + (14 - Math.abs(x) - Math.abs(y)) * .6 });
    }
    return out.sort((a, z) => z.s - a.s);
  }

  // ── 판 평가: 다섯 칸 창 572개를 돌 수만큼 점수
  const WIN = [], CELLW = Array.from({ length: N2 }, () => []);
  for (const d of DIRS) for (let p = 0; p < N2; p++) {
    const cells = [0, 1, 2, 3, 4].map(k => R.step(p, d, k));
    if (cells.some(q => q < 0)) continue;
    cells.forEach(q => CELLW[q].push(WIN.length));
    WIN.push(cells);
  }
  const WV = [0, 1, 10, 80, 600, 100000];
  function Eval(b) {
    const n = [null, new Int8Array(WIN.length), new Int8Array(WIN.length)], sum = [0, 0, 0];
    const val = (w, c) => n[3 - c][w] ? 0 : WV[n[c][w]];
    const touch = (p, c, d) => {
      for (const w of CELLW[p]) {
        sum[1] -= val(w, 1); sum[2] -= val(w, 2);
        n[c][w] += d;
        sum[1] += val(w, 1); sum[2] += val(w, 2);
      }
    };
    for (let i = 0; i < N2; i++) if (b[i]) touch(i, b[i], 1);
    return {
      put(p, c) { b[p] = c; touch(p, c, 1); },
      take(p) { const c = b[p]; b[p] = 0; touch(p, c, -1); },
      score: c => sum[c] * 1.15 - sum[3 - c]
    };
  }

  // ── 알파베타(negamax)
  const WINSCORE = 10000000, TIMEUP = {};
  function search(ctx, c, depth, alpha, beta, ply) {
    if ((++ctx.nodes & 255) === 0 && now() > ctx.end) throw TIMEUP;
    const b = ctx.b, rule = ctx.rule, opp = 3 - c;
    const list = ordered(b, c, rule);
    if (!list.length) return 0;
    for (const m of list) if (m.att >= 1000000 && R.winLine(b, m.p, c, rule)) return WINSCORE - ply;
    // 내가 다음에 열린 사를 만들 수 있고 상대에게 사가 없으면 거의 이긴 판
    const theirFive = list.some(m => m.def >= 1000000 && R.winLine(b, m.p, opp, rule));
    if (!theirFive && list.some(m => m.att >= 40000 && maxKind(b, m.p, c) === OPEN4 && !R.forbidden(b, m.p, c, rule))) return WINSCORE / 2 - ply;
    if (depth <= 0) return ctx.ev.score(c) - (theirFive ? 400 : 0);
    let cand = list.filter(m => m.def >= 1000000 && R.winLine(b, m.p, opp, rule));     // 상대 다섯 막기
    if (!cand.length) {
      // 상대에게 열린 사가 될 자리가 있으면: 막거나 내 사로만 응수
      const hot = list.some(m => maxKind(b, m.p, opp) === OPEN4);
      cand = hot ? list.filter(m => maxKind(b, m.p, opp) >= FOUR || maxKind(b, m.p, c) >= FOUR) : list;
      cand = cand.slice(0, ply === 0 ? ctx.width + 6 : ctx.width);
    }
    let best = -WINSCORE, moved = false;
    for (const m of cand) {
      if (rule !== "free" && R.forbidden(b, m.p, c, rule)) continue;
      ctx.ev.put(m.p, c);
      const v = -search(ctx, opp, depth - 1, -beta, -alpha, ply + 1);
      ctx.ev.take(m.p);
      moved = true;
      if (v > best) best = v;
      if (v > alpha) alpha = v;
      if (alpha >= beta) break;
    }
    return moved ? best : -WINSCORE + ply;
  }
  // 뿌리: moves 를 반복 심화로 매겨 [{p, v}] (좋은 것부터)
  function rootSearch(b, c, rule, moves, maxDepth, end, width) {
    const copy = Int8Array.from(b), ctx = { b: copy, rule, ev: Eval(copy), nodes: 0, end, width };
    let ranked = moves.map(p => ({ p, v: 0 })), reached = 0;
    for (let depth = 1; depth <= maxDepth; depth += depth < 2 ? 1 : 2) {
      const res = [];
      let alpha = -WINSCORE;
      try {
        for (const r of ranked) {
          ctx.ev.put(r.p, c);
          // 첫 층은 순위가 필요해 창을 조금만 좁힌다
          const v = -search(ctx, 3 - c, depth - 1, -WINSCORE, -(alpha - 300), 1);
          ctx.ev.take(r.p);
          res.push({ p: r.p, v });
          if (v > alpha) alpha = v;
        }
      } catch (e) {
        if (e !== TIMEUP) throw e;
        break;
      }
      res.sort((a, z) => z.v - a.v);
      ranked = res; reached = depth;
      if (ranked[0].v > WINSCORE - 100 || ranked.length < 2 || now() > end) break;
    }
    return { ranked, depth: reached };
  }

  // ── 위협 수(VCT): 열린 삼과 사를 섞어 몰아 이기는 길 → 첫 수 | -1
  const defFours = (b, c, rule) => R.fourMoves(b, c, rule).map(f => f.m);
  function vct(b, att, rule, depth, ctx) {
    const def = 3 - att;
    if (now() > ctx.end || ++ctx.nodes > 4000) return -1;
    const mine = R.winPoints(b, att, rule);
    if (mine.length) return mine[0];
    const theirs = R.winPoints(b, def, rule);
    if (theirs.length > 1) return -1;
    const f = R.vcf(b, att, rule, 8, { nodes: 0, limit: 600 });
    if (f) return f.line[0];
    if (depth <= 0 || theirs.length) return -1;
    const list = ordered(b, att, rule, .3);
    if (list.some(m => maxKind(b, m.p, def) === OPEN4)) return -1;   // 상대도 삼이 있으면 삼으로는 못 몬다
    const threats = list.filter(m => { kinds(b, m.p, att, KBUF); return KBUF.indexOf(OPEN3) >= 0; }).slice(0, 8);
    for (const m of threats) {
      if (R.forbidden(b, m.p, att, rule)) continue;
      b[m.p] = att;
      // 받는 수: 내가 열린 사 · 사사가 될 자리, 그 줄의 사 자리, 상대 자신의 사
      const set = new Set();
      let strong = false;
      for (const p of nearEmpties(b)) {
        const k = maxKind(b, p, att);
        if (k >= OPEN4 && !R.forbidden(b, p, att, rule)) { set.add(p); strong = true; }
      }
      let ok = strong;
      if (ok) {
        for (let d = 0; d < 4; d++) for (const q of AROUND[m.p][d]) if (q >= 0 && !b[q]) { kinds(b, q, att, KBUF); if (KBUF[d] >= FOUR) set.add(q); }
        for (const q of defFours(b, def, rule)) set.add(q);
        for (const q of set) {
          if (R.forbidden(b, q, def, rule)) continue;
          b[q] = def;
          const r = R.winLine(b, q, def, rule) ? -1 : vct(b, att, rule, depth - 1, ctx);
          b[q] = 0;
          if (r < 0) { ok = false; break; }
        }
      }
      b[m.p] = 0;
      if (ok) return m.p;
    }
    return -1;
  }

  const pickTop = (arr, k, rnd) => arr[Math.min(arr.length - 1, Math.floor(rnd() * Math.min(k, arr.length)))];
  // 그 자리가 어느 쪽에게든 모양(열린 이 이상)과 닿는가
  const relevant = m => m.att >= 24 || m.def >= 24;
  // 상대의 위협(열린 삼 · 사삼 · 쌍삼 자리)이 있을 때 그것을 풀어 주는 수(막기 · 내 사). 위협 없으면 null
  function threatFix(b, c, rule, list) {
    const open = threats(b, c, rule).open;
    if (!open.length) return null;
    const pool = list.slice(0, 24);
    for (const q of open) if (!pool.some(m => m.p === q)) { const m = list.find(m => m.p === q); if (m) pool.push(m); }
    const opp = 3 - c;
    const hard = q => { const s = R.shape(b, q, opp, rule); return s.openFour || s.fours >= 2 || (s.fours && s.threes); };
    return pool.filter(m => {
      b[m.p] = c;
      const k = maxKind(b, m.p, c);
      let ok = k >= FOUR;
      if (!ok) {
        const left = threats(b, c, rule).open;
        // 쌍삼 자리만 남으면 내 열린 삼으로 맞받는 것도 된다. 열린 사 · 사삼 · 사사 자리는 꼭 막아야 함
        ok = !(k >= OPEN3 ? left.filter(hard) : left).length;
      }
      b[m.p] = 0;
      return ok;
    }).sort((a, z) => z.s - a.s);
  }

  function choose(req) {
    const t0 = now(), rule = req.rule || "free", c = req.toPlay, opp = 3 - c, lv = Math.max(1, Math.min(6, req.level || 3));
    const rnd = req.random || Math.random;
    const b = Int8Array.from(req.board);
    const done = (i, why) => ({ i, why, ms: Math.round(now() - t0) });
    let stones = 0; for (let i = 0; i < N2; i++) if (b[i]) stones++;
    if (!stones) return done(7 * N + 7, "open");
    const legal = p => !b[p] && !R.forbidden(b, p, c, rule);
    if (stones === 1 && lv >= 2) { // 첫 응수: 흑 돌 옆(대각 또는 곧게)
      const p = b.indexOf(1);
      const opts = [[1, 1], [-1, 1], [1, -1], [-1, -1], [0, 1], [1, 0], [0, -1], [-1, 0]].map(d => R.step(p, d, 1)).filter(q => q >= 0 && !b[q]);
      const mid = opts.filter(q => Math.abs(q % N - 7) + Math.abs(((q / N) | 0) - 7) <= 2);
      return done((mid.length ? mid : opts)[Math.floor(rnd() * (mid.length || opts.length))], "open");
    }
    let list = ordered(b, c, rule).filter(m => legal(m.p));
    if (!list.length) { for (let p = 0; p < N2; p++) if (legal(p)) return done(p, "only"); return done(-1, "none"); }

    // 다섯 만들기 · 상대 사 막기는 모든 단계가 한다
    const winNow = R.winPoints(b, c, rule);
    if (winNow.length) return done(winNow[0], "five");
    const mustBlock = R.winPoints(b, opp, rule).filter(legal);
    if (mustBlock.length) return done(mustBlock[0], "block5");

    // 약한 단계(1~3): 실수는 「그럴듯한 수」 안에서만 — 엉뚱한 빈 자리 · 아무 상관 없는 수는 두지 않는다
    if (lv <= 3) {
      const fix = threatFix(b, c, rule, list);
      if (fix && fix.length) {
        // 상대 열린 삼 · 쌍삼: 다람은 늘 막고, 보리는 가끔, 콩이는 자주 놓친다(놓칠 땐 제 공격 모양에 정신이 팔린 수)
        const miss = lv === 1 ? .35 : lv === 2 ? .12 : 0;
        if (rnd() >= miss) list = fix;
        else {
          const att = list.filter(m => m.att >= 24).sort((a, z) => z.att - a.att);
          list = att.length ? att.slice(0, 3) : fix;
        }
      }
      const rel = list.filter(relevant);
      if (rel.length) list = rel;
      const top = list[0].s, floor = lv === 1 ? .3 : lv === 2 ? .5 : .7;
      const pool = list.filter(m => m.s >= top * floor);
      if (lv === 1) return done(pickTop(pool, 4, rnd).p, "shape");
      if (lv === 2) {
        const blind = rnd() < .35;       // 급하지 않은 상대 모양은 덜 본다
        const l2 = pool.map(m => ({ p: m.p, s: m.att + m.def * (blind ? .3 : .8) + rnd() * 40 })).sort((a, z) => z.s - a.s);
        return done(pickTop(l2, rnd() < .25 ? 3 : 1, rnd).p, "shape");
      }
      const l3 = pool.map(m => ({ p: m.p, s: m.s * (1 + rnd() * .12) + rnd() * 20 })).sort((a, z) => z.s - a.s);
      return done(l3[0].p, "shape");
    }

    const budget = req.time || (lv === 4 ? 600 : lv === 5 ? 800 : 1500), end = t0 + budget;
    const own = R.vcf(b, c, rule, lv === 4 ? 4 : lv === 5 ? 10 : 16, { nodes: 0, limit: lv === 4 ? 500 : lv === 5 ? 6000 : 30000 });
    if (own) return done(own.line[0], "vcf");
    if (lv >= 6) {
      const t = vct(b, c, rule, 4, { nodes: 0, end: t0 + budget * .35 });
      if (t >= 0 && legal(t)) return done(t, "vct");
    }
    // 후보
    let cand = list.slice(0, lv === 4 ? 10 : 14).map(m => m.p);
    const fix = threatFix(b, c, rule, list);
    if (fix && fix.length) cand = fix.slice(0, 14).map(m => m.p);   // 상대 위협은 막는 수 · 내 사 · (쌍삼엔) 맞삼 안에서만 읽는다
    else {
      const hot = list.filter(m => maxKind(b, m.p, opp) === OPEN4);
      if (hot.length) cand = list.filter(m => maxKind(b, m.p, opp) >= FOUR || maxKind(b, m.p, c) >= FOUR).map(m => m.p).slice(0, 14);
    }
    // 상대의 사 연속을 남기는 수는 뺀다
    if (lv >= 5 && cand.length > 1) {
      const gives = p => { b[p] = c; const r = R.vcf(b, opp, rule, 10, { nodes: 0, limit: 3000 }); b[p] = 0; return !!r; };
      if (R.vcf(b, opp, rule, 10, { nodes: 0, limit: 5000 })) {
        // 지금 막아야 함: 후보를 넓혀 막는 수를 찾는다
        const safe = [];
        const pool = fix && fix.length ? fix.concat(list.filter(m => fix.indexOf(m) < 0)) : list;   // 위협을 푸는 수부터
        for (const m of pool.slice(0, 40)) { if (!gives(m.p)) safe.push(m.p); if (safe.length >= 8 || now() > end - budget * .4) break; }
        const both = fix && fix.length ? safe.filter(p => fix.some(m => m.p === p)) : [];
        if (safe.length) cand = both.length ? both : safe;
      } else {
        const safe = cand.filter(p => !gives(p));
        if (safe.length) cand = safe;
      }
    }
    if (cand.length === 1) return done(cand[0], "forced");
    const res = rootSearch(b, c, rule, cand, lv === 4 ? 4 : lv === 5 ? 6 : 10, end, lv === 4 ? 6 : 8);
    let ranked = res.ranked;
    // 고수: 상대에게 위협 수(VCT)를 남기지 않는 쪽으로
    if (lv >= 6) {
      const stop = now() + 300;
      for (const r of ranked.slice(0, 4)) {
        if (now() > stop || r.v < ranked[0].v - 600) break;     // 평가가 많이 나쁜 수로는 바꾸지 않음
        b[r.p] = c;
        const t = vct(b, opp, rule, 3, { nodes: 0, end: Math.min(stop, now() + 120) });
        b[r.p] = 0;
        if (t < 0) return done(r.p, "search");
      }
    }
    if (lv === 4 && ranked.length > 1 && ranked[0].v - ranked[1].v < 20 && rnd() < .3) return done(ranked[1].p, "search");
    return done(ranked[0].p, "search");
  }

  // 지금 c 가 받고 있는 위협: win = 상대가 바로 다섯이 되는 자리, open = 상대가 열린 사 · 사사 · 사삼이 되는 자리
  function threats(board, c, rule) {
    const b = Int8Array.from(board), opp = 3 - c, win = R.winPoints(b, opp, rule), open = [];
    for (const p of nearEmpties(b)) {
      if (win.indexOf(p) >= 0 || R.forbidden(b, p, opp, rule)) continue;
      kinds(b, p, opp, KBUF);
      let f = 0, o3 = 0, o4 = 0;
      for (const k of KBUF) { if (k === OPEN4) o4++; if (k === FOUR) f++; if (k === OPEN3) o3++; }
      if (o4 || f >= 2 || (f && o3) || (o3 >= 2)) {
        // 금수 · 장목까지 따져 다시 확인
        const s = R.shape(b, p, opp, rule);
        if (s.openFour || s.fours >= 2 || (s.fours && s.threes) || s.threes >= 2) open.push(p);
      }
    }
    return { win, open };
  }
  // 형세 한 줄
  function status(board, toPlay, rule) {
    const b = Int8Array.from(board);
    const side = c => {
      const w = R.winPoints(b, c, rule).length, t = threats(b, 3 - c, rule).open.length;
      return { win: w, open: t };
    };
    const me = side(toPlay), op = side(3 - toPlay), n = R.cname;
    if (me.win) return n(toPlay) + " 차례 — 바로 다섯을 만들 수 있어요.";
    if (op.win) return n(3 - toPlay) + "의 공격 — " + n(toPlay) + "은 사를 막아야 해요.";
    if (me.open) return n(toPlay) + "에게 공격 기회가 있어요.";
    if (op.open) return n(3 - toPlay) + "이(가) 공격 중 — " + n(toPlay) + "은 막아야 해요.";
    const ev = Eval(Int8Array.from(b)), d = ev.score(1);
    return Math.abs(d) < 60 ? "팽팽해요 — 아직 급한 곳은 없어요." : "급한 곳은 없어요. " + (d > 0 ? "흑" : "백") + " 모양이 조금 더 좋아 보여요.";
  }
  const WHY = {
    five: "여기 두면 다섯 — 이겨요.", block5: "상대의 다섯을 막아야 해요.", vcf: "여기서 사를 이어 부르면 이길 수 있어요.",
    vct: "여기서 몰아붙이면 이기는 길이 나와요.", forced: "막을 곳이 여기뿐이에요.", search: "공격과 방어를 함께 하는 자리예요.",
    shape: "좋은 모양이 되는 자리예요.", open: "가운데 가까이에서 시작해요.", loose: "", only: "", none: ""
  };

  const api = { LEVELS, choose, threats, status, pointScore, kinds, WHY, K: { NONE, TWO, OPEN2, THREE, OPEN3, FOUR, OPEN4, FIVE } };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.OmokAI = api;
  if (inWorker) root.onmessage = e => {
    const d = e.data;
    try { root.postMessage({ id: d.id, res: d.cmd === "threats" ? threats(d.board, d.toPlay, d.rule) : choose(d) }); }
    catch (err) { root.postMessage({ id: d.id, error: String(err && err.message || err) }); }
  };
})(typeof self !== "undefined" ? self : this);
