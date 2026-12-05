/* 내기 대국 — 바둑 · 장기 대국실에 지갑(wallet.js)으로 「내기」를 붙인다(2026-11-30, nori-naegi 세션).
 *
 * 붙이는 법: 대국실 쪽 끝(…Play.mount 다음)에 wallet.js → nori_table.js(엽전 그림만 씀, mount 는 부르지 않음) → naegi.js.
 * 대국실 코드는 고치지 않고 bj:gamestart · bj:gameover 와 대국실의 _state() 로 판을 알아본다.
 *
 * · 「내기」 칸: 대국 설정 화면에 붙는다(?naegi=1 이면 켜진 채). 끄면 대국은 예전 그대로.
 * · 배당: 아래 표. 이기면 건 돈 + 건 돈×배, 지면 잃음, 비김 · 빅장 · 무효는 돌려받음.
 * · 무효: 무르기 · 수 추천 · AI 조언 · 형세판단 · 해설(두는 중) · 판 되돌림 · 계가가 AI 판단과 크게 어긋남.
 * · 이어 두기: 열린 내기를 판 식별값(바둑 recId · 장기 G.uid)과 함께 "bj.naegi.v1" 에 적어 둔다.
 *   BJWallet.recover 를 무조건 부르지 않는다. 새 판을 시작할 때 앞 내기를 「짐」으로 닫는다.
 */
(function () {
  "use strict";
  const W = window.BJWallet, T = window.NoriTable, play = document.getElementById("play");
  const GAME = window.Playroom ? "baduk" : window.JanggiPlay ? "janggi" : window.OmokPlay ? "omok" : ""; // omok: 내기 오목(2026-11-30, omok 세션)
  if (!W || !T || !play || !GAME) return;
  const B = GAME === "baduk", O = GAME === "omok", ROOM = B ? window.Playroom : O ? window.OmokPlay : window.JanggiPlay;
  const KEY = "bj.naegi.v1";
  const get = (k, d) => { try { const v = JSON.parse(localStorage.getItem(k)); return v == null ? d : v; } catch (e) { return d; } };
  const rec = () => (get(KEY, {}) || {})[GAME] || null;
  function put(r) { const all = get(KEY, {}) || {}; if (r) all[GAME] = r; else delete all[GAME]; try { localStorage.setItem(KEY, JSON.stringify(all)); } catch (e) {} }
  const h = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const fmt = n => W.fmt(n);
  const SIDES = B || O ? [[1, "흑"], [2, "백"]] : [["cho", "초"], ["han", "한"]];
  const sideName = v => (SIDES.find(s => s[0] === v) || ["", ""])[1];

  // ── 배당표(이길 때 건 돈의 몇 배를 더 받나). 1 = 1:1
  const BADUK_RANK = { "9k": .3, "8k": .3, "7k": .3, "6k": .3, "5k": .5, "4k": .5, "3k": .5, "2k": .8, "1k": .8, "1d": 1, "2d": 1, "3d": 1.2, "4d": 1.2, "5d": 1.2, pro: 1.5, max: 2 };
  const handiMult = n => (n >= 6 ? .3 : n >= 4 ? .5 : n >= 2 ? .7 : 1);
  const JANGGI_LV = { 1: .2, 2: .4, 3: .8, 4: 1, 11: .8, 12: 1.5, 13: 2 };
  const OMOK_LV = { 1: .2, 2: .4, 3: .6, 4: .8, 5: 1.2, 6: 2 }; // 오목 AI 여섯 단계(자유 · 일반룰에서 흑을 잡으면 0.7배 — 선이 유리)
  const omokName = l => ((window.OmokAI.LEVELS[l - 1] || {}).name) || l + "단계";
  const CHALLENGE = 1.5; // 수련장 「도전」 사범과 그 사범의 판 설정 그대로 둘 때
  function challenge(c) {
    const S = window.Sabeom; if (!S) return false;
    const p = S.byId((get("bj.sabeom.cur", {}) || {})[GAME] || "");
    if (!p || p.game !== GAME || p.role !== "challenge") return false;
    return B ? c.rank === p.play.rank && c.size === p.play.size && c.handicap === (p.play.handicap || 0) : c.level === p.play.level;
  }
  // c: { opp: "vs"|"ava"|"human", rank, size, handicap, level, a, b(AI 대 AI 두 편) } → { mult } | { no: 까닭 }
  function odds(c) {
    if (c.opp === "human") return { no: "사람끼리 두는 판은 내기 못 걺." };
    if (c.opp === "ava") {
      if (c.a !== c.b) return { no: "AI 대 AI 내기는 두 AI 세기가 같을 때만." };
      if (c.handicap) return { no: "AI 대 AI 내기는 호선만." };
      return { mult: 1 };
    }
    let m = B ? (BADUK_RANK[c.rank] || 1) * handiMult(c.handicap) : O ? (OMOK_LV[c.level] || 1) * (c.black && c.rule !== "renju" ? .7 : 1) : JANGGI_LV[c.level] || 1;
    const ch = challenge(c);
    if (ch) m *= CHALLENGE;
    return { mult: Math.max(.1, Math.round(m * 100) / 100), challenge: ch };
  }
  const winAmount = (stake, mult) => stake + Math.round(stake * mult);

  // 설정 화면에서 고른 것(아직 판을 열기 전)
  function setupCond() {
    const S = ROOM._state().S;
    if (O) return { opp: S.opp === "aivai" ? "ava" : S.opp === "human" ? "human" : "vs", level: +S.level, rule: S.rule, black: S.color === "black", a: +S.aiB, b: +S.aiW };
    if (B) {
      const hc = S.handicap >= 2 && S.size >= 9 ? Math.min(S.handicap, S.size === 9 ? 5 : 9) : 0;
      return { opp: S.opp === "aivai" ? "ava" : S.opp === "human" ? "human" : "vs", rank: S.rank, size: S.size, handicap: hc, a: S.aiB, b: S.aiW };
    }
    return { opp: S.opp === "aivai" ? "ava" : S.opp === "human" ? "human" : "vs", level: S.level, a: S.choLv, b: S.hanLv };
  }
  // 지금 열린 판
  function gameNow() {
    const s = ROOM._state();
    if (O) {
      const g = s.g, S = s.S; if (!g) return null;
      return { key: String(s.recId || ""), moves: g.moves.map(m => m.c + ":" + m.i), over: !!g.over, g,
        cond: { opp: S.opp === "aivai" ? "ava" : S.opp === "human" ? "human" : "vs", level: +S.level, rule: g.rule, black: s.me === 1, a: +S.aiB, b: +S.aiW } };
    }
    if (B) {
      const g = s.g; if (!g) return null;
      const S = s.S;
      return { key: String(s.recId || ""), moves: g.moves.map(m => m.c + ":" + m.i), over: !!g.over, g,
        cond: { opp: S.opp === "aivai" ? "ava" : S.opp === "human" ? "human" : "vs", rank: S.rank, size: g.N, handicap: g.handicap >= 2 ? g.handicap : 0, a: S.aiB, b: S.aiW } };
    }
    const G = s.G; if (!G) return null;
    return { key: String(G.uid || ""), moves: G.hist.slice(1).map(x => String(x.m)), over: !!G.end, g: G,
      cond: { opp: G.opp === "aivai" ? "ava" : G.opp === "human" ? "human" : "vs", level: G.level, a: G.levels && G.levels.cho, b: G.levels && G.levels.han } };
  }
  const rankName = r => r === "pro" ? "프로" : r === "max" ? "최강" : String(r).replace("k", "급").replace("d", "단");
  const aiText = v => { const [e, r] = String(v).split(":"); return (e === "ai" ? "KataGo " : "브라우저 AI ") + rankName(r); };
  const levelText = l => ((window.JanggiAI.LEVELS[l] || {}).name) || ({ 11: "FSF 약하게", 12: "FSF 보통", 13: "FSF 최강" })[l] || l + "단계";
  function label(c, S) { // 치부책 note: '상대 · 세기 · 치수'
    if (O) return (c.opp === "ava" ? `AI 대 AI · ${omokName(c.a)}` : `오목 AI · ${omokName(c.level)}`) + ` · ${window.OmokRules.RULES[c.rule]}`;
    const hc = c.handicap ? c.handicap + "점" : "호선";
    if (B) return c.opp === "ava" ? `AI 대 AI · ${aiText(c.a)} · ${c.size}줄 ${hc}`
      : `${S.opp === "ai" ? "KataGo" : "브라우저 AI"} · ${rankName(c.rank)} · ${c.size}줄 ${hc}`;
    return c.opp === "ava" ? `AI 대 AI · ${levelText(c.a)} · 맞두기` : `장기 AI · ${levelText(c.level)} · 맞두기`;
  }

  // ── 화면 상태
  let on = /[?&]naegi=1\b/.test(location.search), stake = 0, pick = SIDES[0][0];
  let intent = null;      // 「대국 시작」을 누른 순간의 내기 { stake, pick }
  let last = null;        // 방금 닫은 판 { key, text, cls }
  let warn = "";          // 설정 칸에 띄울 막힘 까닭
  let judging = false;

  // ── 지갑 열고 닫기
  function close(o, text) {
    const r = rec(); if (!r) return null;
    put(null);
    const row = W.settle(r.id, o);
    if (row) {
      const word = row.result === "win" ? "이김" : row.result === "lose" ? "짐" : "돌려받음";
      last = { key: r.key, cls: row.result, text: `${text || word} · ${row.net > 0 ? "+" : ""}${fmt(row.net)}` };
    }
    paint();
    return row;
  }
  const refund = (why) => { const r = rec(); if (r) close({ payout: r.stake, result: "push", note: `${r.note} · 무효(${why})` }, `내기 무효(${why}) — 건 돈 돌려받음`); };
  function result(winner, why) { // winner: 편 값 | null(비김)
    const r = rec(); if (!r) return;
    const mine = r.ava ? r.pick : r.me;
    if (!winner) close({ payout: r.stake, result: "push", note: `${r.note} · ${why}` }, "비김 — 건 돈 돌려받음");
    else if (winner === mine) close({ payout: winAmount(r.stake, r.mult), note: `${r.note} · ${why}` });
    else close({ payout: 0, note: `${r.note} · ${why}` });
  }

  window.addEventListener("bj:gamestart", e => {
    if (!e.detail || e.detail.game !== GAME) return;
    const it = intent; intent = null; last = null;
    const now = gameNow(), old = rec();
    if (old && now && old.key !== now.key) {
      if (old.ended) refund("계가 확인 전에 새 판"); // 확인이 끝나기 전에는 이긴 것으로 치지 않음
      else close({ payout: 0, result: "lose", note: `${old.note} · 이어 두지 않음` });
      last = null;
    }
    if (it && now) {
      const o = odds(now.cond);
      const note = label(now.cond, ROOM._state().S) + (now.cond.opp === "ava" ? ` · ${sideName(it.pick)}에 걺` : "");
      const id = o.mult ? W.bet(GAME, it.stake, note) : null;
      if (id) put({ id, key: now.key, stake: it.stake, mult: o.mult, note, ava: now.cond.opp === "ava", pick: it.pick,
        me: B || O ? ROOM._state().me : now.g.me, cond: now.cond, moves: now.moves });
      if (id && O) ROOM.helpsOff(); // 내기 판은 도움 표시를 끄고 시작
      else last = { key: now.key, cls: "push", text: o.no || "돈이 모자라 내기 없이 둠" };
    }
    paint();
  });

  window.addEventListener("bj:gameover", e => {
    const d = e.detail; if (!d || d.game !== GAME) return;
    const r = rec(), now = gameNow();
    if (!r || !now || r.key !== now.key) return;
    if (O) return result(d.over.winner || null, d.over.winner ? d.over.how === "five" ? "다섯" : d.over.text : "비김");
    if (!B) {
      const end = d.end || {}, why = String(end.why || "");
      if (/빅장/.test(why)) return void close({ payout: r.stake, result: "push", note: `${r.note} · 빅장` }, "빅장 — 건 돈 돌려받음");
      return result(end.winner || null, why);
    }
    const o = d.over || {}, why = o.text || "";
    if (o.how === "score" && !r.ava && o.winner === r.me) { // 사람이 사석을 표시하므로, 이긴 계가는 AI 에게 한 번 확인
      r.ended = { winner: o.winner, why }; r.check = now.g.toSGF(); put(r);
      return void verify();
    }
    result(o.winner || null, why);
  });

  // 계가 확인(브라우저 AI 가치 머리): 「AI 가 본 사석으로 다시 센 승자」도 내가 아니고 「AI 의 형세 짐작」도 내가 뒤지면 무효
  function evalPos(sgf) {
    const g = window.Goban.fromSGF(sgf), sn = g.snaps;
    const pos = { N: g.N, board: Array.from(g.board), ko: g.ko, toPlay: g.toPlay, komi: g.komi, setupB: g.setup.b.length, setupW: g.setup.w.length,
      moves: g.moves.map(m => ({ c: m.c, i: m.i })), prev: [sn[sn.length - 1], sn[sn.length - 2]].filter(Boolean).map(q => ({ board: Array.from(q.board), ko: q.ko })) };
    return new Promise((res, rej) => {
      const wk = new Worker("play_net.js?v=16");
      const t = setTimeout(() => done(new Error("시간 초과")), 90000);
      const done = (err, v) => { clearTimeout(t); wk.terminate(); err ? rej(err) : res(v); };
      wk.onerror = e => done(new Error(e.message || "워커 오류"));
      wk.onmessage = e => {
        const d = e.data;
        if (d.cmd === "init") return d.ok ? wk.postMessage({ cmd: "eval", id: 1, poss: [pos] }) : done(new Error(d.error));
        if (d.id !== 1) return;
        if (d.error) return done(new Error(d.error));
        done(null, { g, r: d.res[0] });
      };
      wk.postMessage({ cmd: "init", base: new URL(".", location.href).href, cpu: /[?&]cpu\b/.test(location.search) });
    });
  }
  async function verify() {
    const r = rec(); if (!r || !r.check || judging) return;
    judging = true; paint();
    let bad = false, failed = false;
    try {
      const { g, r: v } = await evalPos(r.check), sg = g.toPlay === 1 ? 1 : -1, dead = new Set();
      for (let i = 0; i < g.N * g.N; i++) { const c = g.board[i]; if (c && sg * v.own[i] * (c === 1 ? 1 : -1) < -.4) dead.add(i); }
      const leadMe = (g.toPlay === r.me ? 1 : -1) * v.lead;
      bad = g.score(dead).winner !== r.me && leadMe < 0;
    } catch (e) { failed = true; console.warn("naegi 계가 확인", e); }
    judging = false;
    const cur = rec(); if (!cur || cur.id !== r.id) return paint();
    if (failed) refund("계가를 AI 로 확인하지 못함");
    else if (bad) refund("계가 표시가 AI 판단과 다름");
    else result(cur.ended.winner, cur.ended.why);
  }

  // ── 지켜보기: 판이 되돌려졌는지, 두는 중에 상대 세기를 바꿨는지
  function watch() {
    const r = rec();
    if (r && !W.stake(r.id)) { put(null); paint(); return; } // 치부책에서 「새로 시작」 등으로 이미 닫힘
    if (r && r.ended && !judging) verify();
    const now = gameNow(), shown = B || O ? !play.querySelector(".pr-setup").hidden : false;
    if (r && !r.ended && now && r.key === now.key) {
      if (B && !shown) { // 설정 화면에서 바꾼 상대는 다음 판부터: 내기 판은 걸 때의 상대 그대로
        const S = ROOM._state().S, c = r.cond, opp = r.ava ? "aivai" : null;
        if (r.ava) { S.opp = opp; S.aiB = c.a; S.aiW = c.b; }
        else { if (S.opp !== "ai" && S.opp !== "web") S.opp = /^KataGo/.test(r.note) ? "ai" : "web"; S.rank = c.rank; }
      }
      if (O && !shown) { const S = ROOM._state().S, c = r.cond; if (r.ava) { S.opp = "aivai"; S.aiB = c.a; S.aiW = c.b; } else { S.opp = "ai"; S.level = c.level; } }
      const a = r.moves || [], b = now.moves;
      if (!a.every((m, i) => b[i] === m)) refund("판을 되돌림");
      else if (b.length > a.length) { r.moves = b; put(r); }
    }
    paint();
  }

  // ── 무효 단추: 누르기 전에 한 번 알림
  const VOID = O ? [["[data-act=undo]", "무르기"], ["[data-act=hint]", "힌트"], ["[data-help=threat]", "상대 위협 표시"], ["[data-help=status]", "형세 한 줄"]]
    : B ? [["[data-act=undo]", "무르기"], ["[data-act=judge]", "형세판단"], ["[data-adv-run]", "AI 조언"], ["[data-adv-auto]", "AI 조언"], ["[data-act=review]", "AI 해설"]]
    : [["[data-a=undo]", "무르기"], ["[data-a=judge]", "형세판단"], ["[data-a=hint]", "수 추천"], ["[data-a=review]", "엔진 해설"]];
  const block = e => { e.preventDefault(); e.stopImmediatePropagation(); };
  play.addEventListener("click", e => {
    // 「대국 시작」
    const start = e.target.closest(".pr-setup button.pr-start");
    if (start && !start.closest(".pr-resume")) {
      intent = null; warn = "";
      if (!on) return;
      const o = odds(setupCond());
      if (!o.mult) warn = o.no + " 내기 칸을 끄면 그냥 둠.";
      else if (stake < 100 || !W.canBet(stake)) warn = "걸 돈을 골라(엽전을 눌러 쌓기). 내기 칸을 끄면 그냥 둠.";
      if (warn) { block(e); paint(true); return; }
      intent = { stake, pick };
      if (B && setupCond().opp !== "ava" && ROOM.advOff && ROOM.advOff()) window.alert("내기 판이라 「수마다 AI 조언」을 껐어요."); // 켜 둔 채 두면 공짜 훈수
      setTimeout(() => { intent = null; }, 0);
      return;
    }
    watch();
    const r = rec(), now = gameNow();
    if (!r || !now || r.key !== now.key || r.ended) return;
    if (r.ava) { // 구경 내기: 계가의 사석 표시는 손대지 못함
      if (B && ROOM._state().scoring && e.target.closest(".pr-board, [data-act=scoreok], [data-act=scoreno]")) block(e);
      return;
    }
    if (now.over) return;
    if (B && e.target.closest("[data-act=score]")) {
      const min = Math.round(r.cond.size * r.cond.size / 3);
      if (now.moves.length < min) { block(e); window.alert(`내기 판 계가 신청은 ${min}수부터(지금 ${now.moves.length}수)`); }
      return;
    }
    const v = VOID.find(([sel]) => e.target.closest(sel));
    if (!v || e.target.closest(v[0]).disabled) return;
    if (v[1] === "형세판단" && B && ROOM._state().judge) return;
    if (B && e.target.closest("[data-adv-auto]") && ROOM._state().advAuto) return; // 「수마다 조언」 끄기는 괜찮음
    if (!window.confirm(`「${v[1]}」을(를) 쓰면 이 내기는 무효(건 돈 ${fmt(r.stake)} 돌려받음 · 치부책엔 비김). 쓸까?`)) return block(e);
    refund(v[1]);
  }, true);

  // ── 그리기: 대국실 위 작은 줄(자산 · 문) · 설정의 「내기」 칸 · 판 위 한 줄 띠
  const purse = h("span", "ng-purse"), bal = h("b");
  purse.append("자산 ", bal);
  [["ledger.html", "치부책"], ["nori.html", "놀이판"]].forEach(([u, t]) => { const a = h("a", null, t); a.href = u; purse.appendChild(a); });
  (document.querySelector(".pr-top") || play.parentNode).appendChild(purse);

  const box = h("div", "pr-opt ng-box"), strip = h("p", "ng-strip");
  strip.setAttribute("role", "status");
  let sig = "";
  function paint(force) {
    bal.textContent = fmt(W.balance());
    paintStrip();
    const setup = play.querySelector(".pr-setup");
    if (!setup || setup.hidden) return;
    const start = [...setup.querySelectorAll("button.pr-start")].find(b => !b.closest(".pr-resume"));
    if (!start) return;
    const o = odds(setupCond()), money = W.balance(), r = rec();
    const s = JSON.stringify([on, stake, pick, o, money, warn, r && r.id]);
    const row = start.parentNode;
    if (box.parentNode === setup && box.nextSibling === row && s === sig && !force) return;
    sig = s;
    if (stake > money) stake = 0;
    box.textContent = "";
    box.appendChild(h("span", "pr-lab", "내기"));
    const col = h("div", "ng-col"), chk = h("label", "ng-on"), c = h("input");
    c.type = "checkbox"; c.checked = on;
    c.addEventListener("change", () => { on = c.checked; warn = ""; paint(true); });
    chk.append(c, " 이 판에 냥을 걸기");
    col.appendChild(chk);
    if (on) {
      if (!o.mult) col.appendChild(h("p", "sub ng-msg", o.no));
      else {
        if (setupCond().opp === "ava") {
          const g = h("div", "levels"); g.setAttribute("role", "group"); g.setAttribute("aria-label", "어느 쪽이 이길지");
          SIDES.forEach(([v, t]) => { const b = h("button", "chip" + (pick === v ? " on" : ""), t + " 승에"); b.type = "button"; b.setAttribute("aria-pressed", pick === v);
            b.addEventListener("click", () => { pick = v; paint(true); }); g.appendChild(b); });
          col.appendChild(g);
        }
        const coins = h("div", "ng-coins");
        T.VALUES.forEach(v => {
          const b = T.coin(v, true);
          b.setAttribute("aria-label", fmt(v) + " 더 걸기"); b.disabled = stake + v > money;
          b.addEventListener("click", () => { stake += v; warn = ""; paint(true); });
          coins.appendChild(b);
        });
        const clr = h("button", "btn", "지우기"); clr.type = "button"; clr.disabled = !stake;
        clr.addEventListener("click", () => { stake = 0; paint(true); });
        coins.appendChild(clr);
        col.appendChild(coins);
        col.appendChild(h("p", "ng-sum", stake ? `건 돈 ${fmt(stake)} · 이기면 ${fmt(winAmount(stake, o.mult))} 받음 (배당 1 : ${o.mult}${o.challenge ? " · 도전" : ""})`
          : money < 100 ? "가진 돈이 100냥 아래라 못 걺 — 놀이판 객주에서 밑천을 빌릴 수 있음" : `엽전을 눌러 쌓기 (배당 1 : ${o.mult}${o.challenge ? " · 도전" : ""}).`));
        if (O && setupCond().opp !== "ava") col.appendChild(h("p", "sub ng-msg", "지거나 기권 · 시간패면 잃음, 비기면 돌려받음. 무르기 · 힌트 · 위협 표시 · 형세 한 줄을 쓰면 무효(돌려받음). 자유 · 일반룰 흑은 배당 0.7배."));
        else if (setupCond().opp !== "ava") col.appendChild(h("p", "sub ng-msg", "지거나 기권 · 시간패면 잃음, 비김 · 빅장은 돌려받음. 무르기 · 조언 · 형세판단 · 해설을 쓰면 무효(돌려받음)."));
      }
      if (r) col.appendChild(h("p", "sub ng-msg", `두던 내기 판(${fmt(r.stake)}) 있음 — 이어 두지 않고 새 판을 열면 진 것으로 닫힘`));
      if (warn) col.appendChild(h("p", "ng-warn", warn));
    }
    box.appendChild(col);
    setup.insertBefore(box, row);
  }
  function paintStrip() {
    const game = play.querySelector(".pr-game"); if (!game) return;
    const r = rec(), now = gameNow();
    let text = "", cls = "";
    if (r && now && r.key === now.key) text = judging || r.ended ? `내기 · 계가를 AI 가 확인하는 중…`
      : `내기 · ${r.ava ? sideName(r.pick) + " 승에 " : "건 돈 "}${fmt(r.stake)} · 이기면 ${fmt(winAmount(r.stake, r.mult))}`;
    else if (last && now && last.key === now.key) { text = last.text; cls = " " + last.cls; }
    if (!text) { if (strip.parentNode) strip.remove(); return; }
    if (strip.textContent !== text) { strip.textContent = text; strip.title = text; }
    if (strip.className !== "ng-strip" + cls) strip.className = "ng-strip" + cls;
    if (strip.parentNode !== game) game.insertBefore(strip, game.firstChild);
  }

  window.addEventListener("bj:wallet", () => paint());
  // 설정 화면은 대국실이 통째로 다시 그리므로, 바뀔 때마다 칸을 다시 붙인다
  let queued = false;
  new MutationObserver(() => { if (queued) return; queued = true; queueMicrotask(() => { queued = false; paint(); }); })
    .observe(play.querySelector(".pr-setup"), { childList: true, attributes: true, attributeFilter: ["hidden"] });
  setInterval(watch, 400);
  window.addEventListener("pagehide", () => { const r = rec(), now = gameNow(); if (r && !r.ended && now && r.key === now.key && now.moves.length > (r.moves || []).length) { r.moves = now.moves; put(r); } });

  // ── 화면을 열 때: 끊긴 계가 확인을 마저 하고, 내기 기록이 없는 열린 판만 닫는다
  (function open() {
    const r = rec();
    if (!r) W.recover(GAME);
    else if (!W.stake(r.id)) put(null);
    else if (r.ended) verify();
    else if (GAME === "janggi") { // 장기는 한 수도 없는 판은 이어 두기가 되지 않으므로 돌려줌
      const saved = get("bj.janggi.game", null);
      if (!(r.moves || []).length && !(saved && saved.uid === r.key && saved.moves && saved.moves.length)) refund("한 수도 두기 전에 끊김");
    }
    paint();
  })();
})();
