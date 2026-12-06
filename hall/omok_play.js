/* 오목 대국실 — 15줄 판에서 사람끼리 · AI 여섯 단계 · AI 대 AI 관전. 바둑 대국실(playroom.js)과 같은 짜임.
   규칙 omok_rules.js, AI omok_ai.js(웹 워커, 못 쓰면 화면 스레드). 설정 키 bj.omok.*  · 판 모양 bj.boardStyle.omok
   · 평면/입체 bj.board.view · 착점 움직임 bj.move.anim · 목소리 bj.voice (다른 대국실과 함께).
   내기(naegi.js)가 bj:gamestart · bj:gameover 와 OmokPlay._state() 로 판을 알아본다. */
(function () {
  "use strict";
  const R = window.OmokRules, AI = window.OmokAI, NS = "http://www.w3.org/2000/svg";
  const N = R.N, CELL = 30, PAD = 32;
  const NUM_KO = ["", "하나", "둘", "셋", "넷", "다섯", "여섯", "일곱", "여덟", "아홉", "열"];
  const store = {
    get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} },
    del(k) { try { localStorage.removeItem(k); } catch (e) {} }
  };
  const ymd = d => d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
  const el = (name, attrs, parent) => { const e = document.createElementNS(NS, name); for (const k in attrs) e.setAttribute(k, attrs[k]); if (parent) parent.appendChild(e); return e; };
  const h = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
  const esc = t => String(t == null ? "" : t).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  const CNAME = R.cname, label = R.label;

  // ── 설정과 상태
  const SKEY = "bj.omok.settings", CUR = "bj.omok.cur", GKEY = "bj.omok.games", LOG = "bj.omok.log";
  const coarse = window.matchMedia && matchMedia("(pointer: coarse)").matches;
  const DEF = { opp: "ai", level: 2, rule: "free", color: "black", byo: "none", confirm: coarse, sound: true, threat: false, status: true, aiB: 3, aiW: 4, speed: 2500 };
  let S = Object.assign({}, DEF, store.get(SKEY, {}));
  const SPD = v => [800, 2500, 6000].includes(+v) ? +v : !v ? 2500 : +v <= 300 ? 800 : +v <= 1000 ? 2500 : 6000; // AI 대 AI 수 사이(12-02 사용자 「2~3배 느리게」 — 옛 0.3/1/2~2.5초 → 0.8/2.5/6초)
  S.speed = SPD(S.speed);
  const saveS = () => store.set(SKEY, S);
  let g = null, me = 1, view = null, ghost = -1, cursor = -1, busy = false, fresh = -1, gameId = 0, recId = 0, tab = "play";
  let hint = null, pendingCur = null, paused = false, aiFail = false; // aiFail: AI 가 못 둠 → 그때만 「AI 다시 두기」(AI 대 AI 줄 흔들림 막음)
  let root, svg, msgEl, ui = {};

  // ── 판 모양 · 색 — 바둑과 같은 목록, bj.boardStyle.omok 에 따로 기억
  const LOOKS = {
    kaya: { t: "비자(기본)", a: "#e6c483", b: "#cf9f57", line: "#3b2a14", lab: "#5a4022", edge: "#9c6b2e" },
    light: { t: "밝은 계수", a: "#f4e4ba", b: "#e3c78c", line: "#4a3518", lab: "#6b5028", edge: "#b98a45" },
    walnut: { t: "짙은 호두", a: "#be8b57", b: "#93623a", line: "#1e1309", lab: "#2b1b0b", edge: "#5a381b" },
    slate: { t: "돌빛 회색", a: "#dcd7ca", b: "#bcb5a4", line: "#262626", lab: "#363636", edge: "#857f70" },
    moss: { t: "이끼 녹색", a: "#a8c196", b: "#84a371", line: "#1b2714", lab: "#24321b", edge: "#4d683d" }
  };
  const getLook = () => (store.get("bj.boardStyle", {}) || {}).omok || null;
  function setLook(v) { const all = store.get("bj.boardStyle", {}) || {}; all.omok = v; store.set("bj.boardStyle", all); }
  let LOOK = getLook(), lookTmp = null;
  const look = () => Object.assign({ style: "flat", color: "kaya" }, LOOK || lookTmp || {});

  // ── 소리(다른 대국실과 같음): 녹음이 안 되면 합성음
  let audio;
  function tone(freq, gain, len, type) {
    try {
      audio = audio || new (window.AudioContext || window.webkitAudioContext)();
      if (audio.state === "suspended") audio.resume();
      const t = audio.currentTime, o = audio.createOscillator(), a = audio.createGain();
      o.type = type || "sine"; o.frequency.value = freq; a.gain.setValueAtTime(gain, t); a.gain.exponentialRampToValueAtTime(.001, t + len);
      o.connect(a).connect(audio.destination); o.start(t); o.stop(t + len + .02);
    } catch (e) { /* 소리 없음 */ }
  }
  function clack() { if (!S.sound) return; if (window.Sfx && Sfx.play("stone")) return; try { const a = new Audio("sfx/stone-go-" + (1 + Math.floor(Math.random() * 4)) + ".wav"); a.volume = .8; const p = a.play(); if (p) p.catch(() => {}); } catch (e) {} } // 못 쓰면 사용자 바둑알 원본(합성음 안 씀)
  function sfx(name) { if (S.sound && window.Sfx) Sfx.play(name); }
  const vbyo = (...a) => !S.sound || !!(window.Voice && Voice.byo(...a)); // 녹음 목소리(voice.js)가 맡으면 true
  function beep(hi) { if (!S.sound) return; if (window.Sfx && Sfx.play(hi ? "tick-last" : "tick")) return; tone(hi ? 1320 : 880, .25, .15); }
  const getVoice = () => Object.assign({ name: "", rate: 1, pitch: 1, count: true }, store.get("bj.voice", {}) || {});
  function speak(text, queue) {
    if (!S.sound || !window.speechSynthesis) return;
    try {
      const u = new SpeechSynthesisUtterance(text); u.lang = "ko-KR";
      const V = getVoice(), v = V.name && speechSynthesis.getVoices().find(x => x.name === V.name);
      if (v) { u.voice = v; u.lang = v.lang; }
      u.pitch = +V.pitch || 1; u.rate = (+V.rate || 1) * 1.05;
      if (!queue) speechSynthesis.cancel();
      speechSynthesis.speak(u);
    } catch (e) {}
  }

  // ── 상대
  const vsAI = () => S.opp === "ai";
  const ava = () => S.opp === "aivai";
  const LV = n => AI.LEVELS[Math.max(1, Math.min(6, +n || 1)) - 1];
  const lvText = n => LV(n).name + "(" + LV(n).grade + ")";
  const levelOf = c => ava() ? (c === 1 ? +S.aiB : +S.aiW) : +S.level;
  // AI 사범 캐릭터(sabeom_face.js, 12-02): AI 가 두는 쪽이면 얼굴 · 이름, 사람이면 null
  const SF = window.SabeomFace;
  const charOf = c => (SF && (ava() || (vsAI() && c !== me)) ? SF.omok(levelOf(c), LV(levelOf(c))) : null);
  const nameOf = c => ava() ? lvText(levelOf(c)) : vsAI() ? (c === me ? "나" : lvText(S.level)) : (g && g.meta && (c === 1 ? g.meta.black : g.meta.white)) || CNAME(c);
  const isAiTurn = () => !!g && !g.over && (ava() ? !paused : vsAI() && g.toPlay !== me);

  // ── AI 워커
  let worker = null, workerDead = false, reqNo = 0;
  const pending = new Map();
  function ask(req) {
    const here = () => new Promise((res, rej) => setTimeout(() => { try { res(req.cmd === "threats" ? AI.threats(req.board, req.toPlay, req.rule) : AI.choose(req)); } catch (e) { rej(e); } }, 30));
    if (workerDead || !window.Worker || location.protocol === "file:") return here();
    if (!worker) {
      try {
        worker = new Worker("omok_ai.js?v=2");
        worker.onmessage = e => { const p = pending.get(e.data.id); if (!p) return; pending.delete(e.data.id); e.data.error ? p.rej(new Error(e.data.error)) : p.res(e.data.res); };
        worker.onerror = () => { workerDead = true; worker = null; pending.forEach(p => p.here()); pending.clear(); };
      } catch (e) { workerDead = true; return here(); }
    }
    const id = ++reqNo;
    return new Promise((res, rej) => { pending.set(id, { res, rej, here: () => here().then(res, rej) }); worker.postMessage(Object.assign({ id }, req)); });
  }
  const reqNow = (level, extra) => Object.assign({ cmd: "choose", board: Array.from(g.board), toPlay: g.toPlay, rule: g.rule, level }, extra || {});

  // ── 초읽기(한 수마다 30초, 다 쓰면 한 번 줄고, 마지막 번까지 쓰면 시간패)
  const clk = { per: { 1: 0, 2: 0 }, left: 0, side: 0, timer: null, said: {} };
  const byo = () => { const m = /^(\d+)x(\d+)$/.exec(S.byo || ""); return m ? { sec: +m[1], n: +m[2] } : null; };
  function resetClock() { const b = byo(); clk.per[1] = clk.per[2] = b ? b.n : 0; clk.said = {}; }
  function stopClock() { clearInterval(clk.timer); clk.timer = null; clk.side = 0; renderPlayers(); }
  function startClock() {
    stopClock();
    const b = byo();
    if (!b || !g || g.over || busy || view !== null) return;
    const side = g.toPlay;
    if (ava() || (vsAI() && side !== me)) return;
    clk.side = side; clk.left = b.sec;
    if (!clk.said[side]) { clk.said[side] = true; if (getVoice().count !== false && !vbyo("enter", b.sec)) speak("삼십 초", true); }
    clk.timer = setInterval(() => {
      clk.left--;
      if (clk.left >= 1 && clk.left <= 9) { if (getVoice().count === false) beep(clk.left <= 3); else if (!vbyo("count", 10 - clk.left)) speak(NUM_KO[10 - clk.left]); }
      else if (clk.left >= 10 && (b.sec - clk.left) % 10 === 0 && getVoice().count !== false && S.sound && window.Voice && Voice.on()) Voice.byo("elapsed", b.sec - clk.left);
      if (clk.left <= 0) {
        clk.per[side]--;
        if (clk.per[side] <= 0) { if (!vbyo("loss")) speak("열. 시간패입니다"); g.timeLoss(side); endGame(); return; }
        if (!vbyo("period", clk.per[side], b.sec)) speak(clk.per[side] === 1 ? "열. 마지막 초읽기, 삼십 초" : "열. 초읽기 " + NUM_KO[clk.per[side]] + " 번 남았습니다");
        clk.left = b.sec;
      }
      renderPlayers();
    }, 1000);
    renderPlayers();
  }

  // ── 판 그리기
  let mot = null;
  function knock() {
    const B = window.BJMotion; if (!B) return clack();
    B.fast = ava() && +S.speed <= 400; B.sound(clack, B.STONE.land);
  }
  const shownGame = () => view === null ? g : g.at(view);
  // 지금 사람이 두는 차례인가(금수 · 위협 표시를 이때만)
  const myTurn = () => !!g && !g.over && view === null && !busy && !isAiTurn() && !ava();
  function drawBoard() {
    const W = PAD * 2 + CELL * (N - 1), LK = look(), C = LOOKS[LK.color] || LOOKS.kaya;
    const V3 = !!(window.Board25D && Board25D.on()), D3 = V3 || LK.style === "25d", T = D3 && !V3 ? 16 : 0;
    svg.setAttribute("viewBox", `0 0 ${W} ${W + T}`);
    svg.textContent = "";
    svg.style.setProperty("--b25-edge", C.edge);
    const defs = el("defs", {}, svg);
    defs.innerHTML =
      `<linearGradient id="omKaya" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${C.a}"/><stop offset="1" stop-color="${C.b}"/></linearGradient>` +
      `<linearGradient id="omEdge" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${C.edge}"/><stop offset="1" stop-color="#2a1a0a"/></linearGradient>` +
      '<radialGradient id="omB" cx=".35" cy=".3" r=".75"><stop offset="0" stop-color="#5a5a5a"/><stop offset="1" stop-color="#0d0d0d"/></radialGradient>' +
      '<radialGradient id="omW" cx=".35" cy=".3" r=".8"><stop offset="0" stop-color="#fff"/><stop offset=".7" stop-color="#ece8df"/><stop offset="1" stop-color="#c9c3b6"/></radialGradient>' +
      '<pattern id="omGrain" width="44" height="9" patternUnits="userSpaceOnUse" patternTransform="rotate(7)"><path d="M0 4 Q11 2 22 4 T44 4" fill="none" stroke="rgba(120,80,30,.12)" stroke-width="1.2"/></pattern>';
    if (D3 && !V3) {
      el("rect", { x: 2, y: T * .6, width: W - 4, height: W + T * .4, rx: 7, fill: "rgba(0,0,0,.28)" }, svg);
      el("rect", { y: 6, width: W, height: W + T - 6, rx: 6, fill: "url(#omEdge)" }, svg);
    }
    el("rect", { width: W, height: W, rx: 6, fill: "url(#omKaya)" }, svg);
    el("rect", { width: W, height: W, rx: 6, fill: "url(#omGrain)" }, svg);
    const end = PAD + CELL * (N - 1), X = i => PAD + (i % N) * CELL, Y = i => PAD + ((i / N) | 0) * CELL;
    for (let k = 0; k < N; k++) {
      const p = PAD + k * CELL, edge = k === 0 || k === N - 1;
      el("line", { x1: p, y1: PAD, x2: p, y2: end, stroke: C.line, "stroke-width": edge ? 2 : 1 }, svg);
      el("line", { x1: PAD, y1: p, x2: end, y2: p, stroke: C.line, "stroke-width": edge ? 2 : 1 }, svg);
      const lab = { fill: C.lab, "font-size": 12, "text-anchor": "middle", "font-family": "Gowun Batang, serif" };
      el("text", Object.assign({ x: p, y: 14 }, lab), svg).textContent = R.COLS[k];
      el("text", Object.assign({ x: p, y: W - 5 }, lab), svg).textContent = R.COLS[k];
      el("text", Object.assign({ x: 12, y: p + 4 }, lab), svg).textContent = N - k;
      el("text", Object.assign({ x: W - 12, y: p + 4 }, lab), svg).textContent = N - k;
    }
    R.STARS.forEach(i => el("circle", { cx: X(i), cy: Y(i), r: 3.4, fill: C.line }, svg));

    const shown = shownGame(), b = shown.board, lastMv = shown.moves[shown.moves.length - 1], last = lastMv ? lastMv.i : -1;
    const RAD = CELL * .46, BM = window.BJMotion;
    if (fresh >= 0 && BM) { BM.fast = ava() && +S.speed <= 400; mot = { r: BM.start(BM.STONE.land, BM.STONE.total), i: fresh, n: g.moves.length }; }
    const A = mot && BM.live(mot.r) && view === null && shown.moves.length === mot.n && last === mot.i ? mot.r : null;
    for (let i = 0; i < N * N; i++) {
      const c = b[i]; if (!c) continue;
      const cx = X(i), cy = Y(i), grp = el("g", { "data-stone": label(i) + ":" + c }, svg);
      el("circle", V3 ? { cx: cx + 2.4, cy: cy + 4.6, r: RAD, fill: "rgba(0,0,0,.36)" } : D3 ? { cx: cx + 2.2, cy: cy + 3.6, r: RAD, fill: "rgba(0,0,0,.38)" } : { cx: cx + 1.2, cy: cy + 2, r: RAD, fill: "rgba(0,0,0,.25)" }, grp);
      if (D3) el("circle", { cx, cy: cy + (V3 ? 2.8 : 1.4), r: RAD, fill: c === 1 ? "#000" : "#a59d8e" }, grp);
      el("circle", { cx, cy, r: RAD, fill: c === 1 ? "url(#omB)" : "url(#omW)" }, grp);
      if (D3) el("ellipse", { cx: cx - RAD * .3, cy: cy - RAD * .38, rx: RAD * .32, ry: RAD * .2, fill: c === 1 ? (V3 ? "rgba(255,255,255,.2)" : "rgba(255,255,255,.28)") : (V3 ? "#fff" : "rgba(255,255,255,.75)") }, grp);
      if (A && i === last) BM.drop(grp, A);
      if (i === last && !(shown.over && shown.over.line)) { const mk = el("circle", { cx, cy, r: 5, fill: "none", stroke: c === 1 ? "#fff" : "#000", "stroke-width": 1.8 }, svg); if (A) BM.after(mk, A); }
    }
    // 이긴 다섯 줄
    const line = shown.over && shown.over.line;
    if (line) {
      const wrap = el("g", { class: "om-winline", "pointer-events": "none" }, svg);
      el("line", { x1: X(line[0]), y1: Y(line[0]), x2: X(line[line.length - 1]), y2: Y(line[line.length - 1]), stroke: "#d23b2a", "stroke-width": 4, "stroke-linecap": "round", opacity: .75 }, wrap);
      line.forEach(i => el("circle", { cx: X(i), cy: Y(i), r: RAD + 1, fill: "none", stroke: "#d23b2a", "stroke-width": 2.4 }, wrap));
      if (A) BM.after(wrap, A);
    }
    // 금수 자리(둘 차례 쪽) ×
    if (view === null && !g.over && g.rule !== "free" && !(vsAI() && g.toPlay !== me)) {
      g.forbiddenPoints().forEach(f => {
        const cx = X(f.i), cy = Y(f.i);
        const x = el("g", { class: "om-forbid", "data-at": label(f.i), "data-why": f.why, "pointer-events": "none" }, svg);
        el("circle", { cx, cy, r: 9, fill: "rgba(255,255,255,.55)" }, x);
        el("path", { d: `M${cx - 6} ${cy - 6}L${cx + 6} ${cy + 6}M${cx + 6} ${cy - 6}L${cx - 6} ${cy + 6}`, stroke: "#c0261c", "stroke-width": 2.8, "stroke-linecap": "round" }, x);
      });
    }
    // 상대의 위협 표시
    if (S.threat && myTurn()) {
      const t = AI.threats(g.board, g.toPlay, g.rule);
      t.win.forEach(i => el("circle", { cx: X(i), cy: Y(i), r: 11, fill: "rgba(210,59,42,.25)", stroke: "#c0261c", "stroke-width": 2.6, class: "om-threat win", "pointer-events": "none" }, svg));
      t.open.forEach(i => el("circle", { cx: X(i), cy: Y(i), r: 10, fill: "rgba(230,140,30,.18)", stroke: "#c86a00", "stroke-width": 2.2, "stroke-dasharray": "4 3", class: "om-threat open", "pointer-events": "none" }, svg));
    }
    if (hint && hint.n === g.moves.length && view === null && !g.over) {
      const cx = X(hint.i), cy = Y(hint.i);
      el("circle", { cx, cy, r: 11, fill: "rgba(31,95,74,.92)", stroke: "#fff", "stroke-width": 1.4, class: "om-hint", "pointer-events": "none" }, svg);
      el("text", { x: cx, y: cy + 4.5, fill: "#fff", "font-size": 13, "font-weight": 700, "text-anchor": "middle", "pointer-events": "none" }, svg).textContent = "★";
    }
    if (ghost >= 0 && view === null) {
      el("circle", { cx: X(ghost), cy: Y(ghost), r: RAD, fill: g.toPlay === 1 ? "url(#omB)" : "url(#omW)", opacity: .55 }, svg);
      el("circle", { cx: X(ghost), cy: Y(ghost), r: RAD + 2, fill: "none", stroke: "#b8322a", "stroke-width": 2, "stroke-dasharray": "3 3" }, svg);
    }
    if (cursor >= 0 && document.activeElement === svg) el("rect", { x: X(cursor) - 13, y: Y(cursor) - 13, width: 26, height: 26, fill: "none", stroke: "#b8322a", "stroke-width": 2 }, svg);
    if (window.Board25D) Board25D.hits(svg, N, PAD, CELL);
    fresh = -1;
  }

  function say(t, cls) { msgEl.textContent = t; msgEl.title = t; msgEl.className = "msg " + (cls || ""); }

  // ── 착점
  function pointFromEvent(e) {
    const hit = e.target.getAttribute && e.target.getAttribute("data-i"); if (hit != null) return +hit;
    const pt = svg.createSVGPoint(); pt.x = e.clientX; pt.y = e.clientY;
    const p = pt.matrixTransform(svg.getScreenCTM().inverse());
    const x = Math.round((p.x - PAD) / CELL), y = Math.round((p.y - PAD) / CELL);
    return R.idx(x, y);
  }
  function onPoint(i) {
    if (!g || i < 0) return;
    if (view !== null) { say("지난 수 보는 중 — ⏭ 로 끝 수에 가면 이어 둠"); return; }
    if (g.over) { say("대국 끝 — 새 판 또는 ◀ ▶ 복기"); return; }
    if (ava()) { say("AI 끼리 두는 판 — ⏸ 멈춤 · ◀ ▶ 지난 수"); return; }
    if (busy || isAiTurn()) { say("상대 생각 중…"); return; }
    const why = g.why(i);
    if (why) {
      say(why === "occupied" ? "이미 돌이 있는 자리예요." : `${label(i)} 은 금수! ${R.WHY[why]}`, "no");
      ghost = -1; drawBoard(); renderConfirm(); return;
    }
    if (S.confirm && ghost !== i) { ghost = i; drawBoard(); renderConfirm(); say(`${label(i)} 에 둘까? 한 번 더 누르거나 [여기 착점]`); return; }
    commit(i);
  }
  function commit(i) {
    const c = g.toPlay, r = g.play(i); if (r.err) return;
    ghost = -1; hint = null; fresh = i; knock();
    say(`${g.moves.length}수 ${CNAME(c)} ${label(i)}`);
    afterMove();
  }
  function afterMove() {
    if (g.over) return endGame();
    persist(); renderAll();
    if (isAiTurn()) {
      if (ava()) { const id = gameId; setTimeout(() => { if (id === gameId && isAiTurn() && !busy && view === null) aiMove(); }, SPD(S.speed)); }
      else aiMove();
    } else startClock();
  }
  async function aiMove() {
    if (!g || busy || g.over) return;
    aiFail = false;
    const id = gameId, c = g.toPlay, n = g.moves.length, t0 = Date.now();
    busy = true; stopClock(); renderAll();
    if (!ava()) say(`${nameOf(c)}(${CNAME(c)})가 생각 중…`);
    try {
      const r = await ask(reqNow(levelOf(c)));
      await new Promise(res => setTimeout(res, Math.max(0, (ava() ? 0 : 450) - (Date.now() - t0))));   // 너무 빨리 두면 놓은 줄 모름
      if (id !== gameId || !g || g.over || g.moves.length !== n) return;
      busy = false;
      if (ava() && paused) { renderAll(); return; } // 멈춘 사이에 온 수는 버림(이어 보기에서 다시 생각)
      if (r.i < 0 || g.play(r.i).err) { g.resign(c); return endGame(); }
      fresh = r.i; knock();
      say(`${g.moves.length}수 ${CNAME(c)} ${label(r.i)}.${ava() ? " " + nameOf(3 - c) + " 차례." : " 당신 차례."}`);
      afterMove();
    } catch (e) {
      if (id !== gameId) return;
      busy = false; aiFail = true; renderAll(); say("AI 응답 없음: " + (e.message || e) + " — [AI 다시 두기]", "no");
    }
  }
  // ── 힌트
  async function runHint() {
    if (!myTurn()) { say("힌트는 내 차례에"); return; }
    if (hint && hint.n === g.moves.length) { hint = null; drawBoard(); say("힌트 끔"); return; }
    const id = gameId, n = g.moves.length;
    say("힌트를 찾는 중…");
    let r; // 힌트는 대국과 따로 — 못 찾아도 대국(busy)에는 손대지 않음(12-05)
    try { r = await ask(reqNow(6, { time: 900 })); } catch (e) { if (id === gameId) say("힌트 못 찾음: " + (e.message || e), "no"); return; }
    if (id !== gameId || g.moves.length !== n || r.i < 0) return;
    hint = { n, i: r.i };
    drawBoard(); say(`힌트: ★ ${label(r.i)} — ${AI.WHY[r.why] || "좋아 보이는 자리예요."}`, "ok");
  }

  function endGame() {
    stopClock(); busy = false; ghost = -1; hint = null;
    const o = g.over;
    sfx("game-end");
    const endTalk = () => speak("대국을 종료합니다. " + (o.winner ? CNAME(o.winner) + " 승. " : "비겼습니다. ") + (vsAI() ? (o.winner === me ? "잘 두셨습니다." : "수고하셨습니다.") : "두 분 수고하셨습니다."), true);
    if (window.Voice) Voice.after(endTalk); else endTalk();
    say(o.text + (o.how === "five" ? " · ◀ ▶ 로 복기해 보세요." : ""), "ok");
    if (vsAI()) {
      const won = o.winner === me;
      const log = store.get(LOG, []);
      log.unshift({ d: ymd(new Date()), level: +S.level, rule: g.rule, me, won, draw: !o.winner, mv: g.moves.length });
      store.set(LOG, log.slice(0, 40));
      window.dispatchEvent(new CustomEvent(won ? "bj:stamp" : "bj:shake", { detail: { box: root, text: "勝" } }));
    } else window.dispatchEvent(new CustomEvent("bj:stamp", { detail: { box: root, text: "終", corner: true } }));
    store.del(CUR);
    saveRec();
    renderAll();
    window.dispatchEvent(new CustomEvent("bj:gameover", { detail: { game: "omok", vsAI: vsAI(), opp: S.opp, level: +S.level, me, rule: g.rule, over: o, moves: g.moves.length } }));
  }

  // ── 무르기 · 기권
  function undo() {
    if (!g || busy || !g.moves.length || ava()) return;
    g.undo();
    if (vsAI()) while (g.moves.length && g.toPlay !== me) g.undo();
    ghost = -1; hint = null; say("한 수 무름"); persist(); renderAll();
    if (isAiTurn()) aiMove(); else startClock();
  }
  function resign() {
    if (!g || g.over || ava()) return;
    const c = vsAI() ? me : g.toPlay;
    if (!window.confirm(`${CNAME(c)}이 돌을 던질까요(기권)?`)) return;
    if (busy) { gameId++; busy = false; }
    g.resign(c); endGame();
  }

  // ── 새 판
  function newGame() {
    if (g && !g.over && g.moves.length) saveRec();
    if (!LOOK) { LOOK = look(); setLook(LOOK); }
    gameId++; stopClock(); busy = false; view = null; ghost = -1; hint = null; mot = null; recId = Date.now(); pendingCur = null; paused = false;
    g = new R.Game({ rule: S.rule });
    me = vsAI() ? (S.color === "white" ? 2 : S.color === "nigiri" ? (Math.random() < .5 ? 1 : 2) : 1) : 1;
    g.meta = vsAI() || ava() ? { black: nameOf(1), white: nameOf(2), event: "오목 대국실" } : { black: "흑", white: "백", event: "오목 대국실" };
    resetClock();
    say(`${R.RULES[g.rule]} — 흑 먼저` + (ava() ? ` 흑 ${nameOf(1)} · 백 ${nameOf(2)}, 지켜보세요.` : vsAI() ? ` 당신은 ${CNAME(me)}.` : ""));
    tab = "play"; showSetup(false); persist(); renderAll();
    window.dispatchEvent(new CustomEvent("bj:gamestart", { detail: { game: "omok" } }));
    sfx("baduk-start");
    if (!(S.sound && window.Voice && Voice.on() && Voice.start())) speak("대국을 시작합니다. " + (vsAI() ? `${CNAME(me)}을 잡으셨습니다. ` : "흑이 먼저 둡니다. ") + "잘 부탁드립니다.");
    if (isAiTurn()) aiMove(); else startClock();
  }

  // ── 저장(이 브라우저) · 내 대국 · SGF
  function persist() { if (g && !g.over) store.set(CUR, { sgf: g.toSGF(), S: { opp: S.opp, level: S.level, rule: g.rule, byo: S.byo, aiB: S.aiB, aiW: S.aiW, speed: S.speed }, me, recId, n: g.moves.length }); }
  const oppText = r => r.name ? r.name : r.opp === "aivai" ? "AI 대 AI" : r.opp === "ai" ? lvText(r.level || 2) : "사람끼리";
  function saveRec(extra) {
    if (!g || (!g.moves.length && !g.over)) return;
    if (!recId) recId = Date.now();
    const list = store.get(GKEY, []), k = list.findIndex(r => r.id === recId), old = k >= 0 ? list[k] : {};
    const rec = Object.assign({}, old, { id: recId, d: old.d || new Date().toISOString(), n: g.moves.length, rule: g.rule,
      opp: old.opp && old.done ? old.opp : S.opp, level: +S.level, me, result: g.over ? g.over.text : (g.meta && g.meta.result) || "", done: !!(g.over || old.done), sgf: g.toSGF() }, extra || {});
    if (k >= 0) list.splice(k, 1);
    list.unshift(rec);
    store.set(GKEY, list.slice(0, 60));
  }
  function restore() {
    const cur = store.get(CUR, null); if (!cur) return false;
    try {
      g = R.Game.fromSGF(cur.sgf); Object.assign(S, cur.S || {}); me = cur.me || 1; recId = cur.recId || 0; resetClock(); view = null; paused = false;
      say(`지난 대국 이어 둠(${g.moves.length}수)`); return true;
    } catch (e) { store.del(CUR); return false; }
  }
  function download(text, name) {
    const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([text], { type: "application/x-go-sgf" })); a.download = name;
    document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  }
  function openRec(rec) {
    try {
      const ng = R.Game.fromSGF(rec.sgf);
      gameId++; stopClock(); busy = false; ghost = -1; hint = null; view = null; mot = null;
      g = ng; recId = rec.id; me = rec.me || 1; paused = false;
      if (!rec.done && rec.opp === "ai") { S.opp = "ai"; S.level = rec.level || S.level; } else S.opp = "human";
      resetClock(); tab = "play"; showSetup(false); persist(); renderAll();
      say(`내 대국을 열었어요 — ${oppText(rec)} · ${R.RULES[g.rule]} · ${g.moves.length}수${rec.result ? " · " + rec.result : ""}. ` + (rec.done ? "◀ ▶ 로 복기해 보세요." : "이어 둡니다."), "ok");
      if (!rec.done && isAiTurn()) aiMove(); else startClock();
    } catch (e) { say("기보 못 엶: " + e.message, "no"); }
  }
  function loadText(text, name) {
    try {
      const ng = R.Game.fromSGF(text);
      if (g && !g.over && g.moves.length) saveRec();
      gameId++; stopClock(); busy = false; ghost = -1; hint = null; mot = null;
      g = ng; S.opp = "human"; me = 1; resetClock(); view = null; recId = 0; tab = "play"; paused = false;
      saveRec({ done: true, name: name ? "가져온 기보 " + name.replace(/\.sgf$/i, "") : "가져온 기보" });
      showSetup(false); persist(); renderAll();
      say(`기보 불러옴(${g.moves.length}수) — ◀ ▶ 로 보거나 끝에서 이어 둠`, "ok");
    } catch (e) { say("기보 못 읽음: " + e.message, "no"); }
  }
  function onFile(e) {
    const f = e.target.files[0]; if (!f) return;
    const rd = new FileReader(); rd.onload = () => loadText(String(rd.result), f.name); rd.readAsText(f, "utf-8"); e.target.value = "";
  }
  function renderGames(box) {
    const list = store.get(GKEY, []);
    box.innerHTML = `<p class="sub">둔 판은 끝나거나 [나가기] 할 때 저절로 여기 남습니다(이 브라우저, 최근 60판). [SGF]로 내보내 두면 다른 기기에서도 열 수 있어요.</p>` +
      `<div class="row"><label class="btn">SGF 가져오기<input type="file" accept=".sgf,application/x-go-sgf,text/plain" hidden></label></div>` +
      (list.length ? `<ul class="pr-games">` + list.map(r => `<li data-id="${r.id}"><span>${esc(r.d.slice(5, 10).replace("-", "."))} · ${esc(R.RULES[r.rule] || "")} · ${esc(oppText(r))} · ${r.n}수 · ${esc(r.result || (r.done ? "끝" : "두던 판"))}</span>` +
        `<span class="row"><button class="btn" type="button" data-g="open">열기</button><button class="btn" type="button" data-g="sgf">SGF</button><button class="btn" type="button" data-g="del">지우기</button></span></li>`).join("") + `</ul>`
        : `<p class="sub">아직 남은 판이 없어요.</p>`);
    box.querySelector("input[type=file]").addEventListener("change", onFile);
    box.querySelectorAll("[data-g]").forEach(b => b.addEventListener("click", () => {
      const id = +b.closest("li").dataset.id, all = store.get(GKEY, []), rec = all.find(r => r.id === id); if (!rec) return;
      if (b.dataset.g === "open") openRec(rec);
      else if (b.dataset.g === "sgf") download(rec.sgf, `오목_${rec.d.slice(0, 10).replace(/-/g, "")}_${rec.n}수.sgf`);
      else if (window.confirm("이 기보를 목록에서 지울까요? (되살릴 수 없어요)")) { store.set(GKEY, all.filter(r => r.id !== id)); if (recId === id) recId = 0; renderGames(box); }
    }));
  }
  function exitRoom() {
    if (g && !g.over && g.moves.length) { saveRec(); persist(); }
    stopClock();
    location.href = "omok.html";
  }
  function go(k) {
    if (!g) return;
    const n = g.moves.length;
    k = Math.max(0, Math.min(n, k));
    view = k === n ? null : k; ghost = -1; mot = null;
    if (view === null) { say(`${n}수 — 끝 수` + (g.over ? " " + g.over.text : "")); if (!g.over) startClock(); }
    else { stopClock(); const m = k ? g.moves[k - 1] : null; say(`${k}수째 판(모두 ${n}수)${m ? " — " + CNAME(m.c) + " " + label(m.i) : ""}`); }
    renderAll();
    if (view === null && ava() && isAiTurn() && !busy) aiMove();
  }

  // ── 설정 창 · 고르기
  function chips(labelText, key, opts, after) {
    const row = h("div", "pr-opt"); row.appendChild(h("span", "pr-lab", labelText));
    const box = h("div", "levels"); box.setAttribute("role", "group"); box.setAttribute("aria-label", labelText);
    opts.forEach(o => {
      const b = h("button", "chip" + (S[key] === o.v ? " on" : ""), o.t); b.type = "button";
      b.setAttribute("aria-pressed", S[key] === o.v); b.dataset.k = key; b.dataset.v = o.v;
      b.addEventListener("click", () => { S[key] = o.v; saveS(); (after || renderSetup)(); });
      box.appendChild(b);
    });
    row.appendChild(box); return row;
  }
  function plainChips(labelText, opts) {
    const r = h("div", "pr-opt"); r.appendChild(h("span", "pr-lab", labelText));
    const box = h("div", "levels"); box.setAttribute("role", "group"); box.setAttribute("aria-label", labelText);
    opts.forEach(([on, t, fn]) => { const b = h("button", "chip" + (on ? " on" : ""), t); b.type = "button"; b.setAttribute("aria-pressed", on); b.addEventListener("click", fn); box.appendChild(b); });
    r.appendChild(box); return r;
  }
  function lookChips(onPick) {
    const wrap = h("div"), L = look();
    const set = (k, v) => { const nl = Object.assign(look(), { [k]: v }); if (LOOK) { LOOK = nl; setLook(LOOK); } else lookTmp = nl; onPick(); if (g) drawBoard(); };
    if (window.Board25D) wrap.appendChild(plainChips("보기", [["2d", "평면"], ["25d", "입체 <small>뒤로 눕힌 판</small>"]].map(([v, t]) => [Board25D.view() === v, t, () => { Board25D.set(v); onPick(); if (g) drawBoard(); }])));
    wrap.appendChild(plainChips("판 모양", [["flat", '<i class="pr-sw flat"></i>얇게'], ["25d", '<i class="pr-sw d3"></i>두껍게 <small>두께 · 그림자</small>']].map(([v, t]) => [L.style === v, t, () => set("style", v)])));
    wrap.appendChild(plainChips("판 색", Object.keys(LOOKS).map(k => [L.color === k, `<i class="pr-sw" style="background:linear-gradient(135deg,${LOOKS[k].a},${LOOKS[k].b})"></i>${LOOKS[k].t}`, () => set("color", k)])));
    return wrap;
  }
  function openSettings() { ui.settings.hidden = false; renderSettings(); ui.settings.scrollIntoView({ block: "nearest", behavior: "smooth" }); }
  function renderSettings() {
    const box = ui.settings; box.textContent = "";
    const head = h("div", "pr-sethead"); head.appendChild(h("h4", "", "⚙ 대국실 설정"));
    const close = h("button", "btn", "닫기"); close.type = "button"; close.addEventListener("click", () => { box.hidden = true; }); head.appendChild(close);
    box.appendChild(head);
    box.appendChild(lookChips(renderSettings));
    if (SF && SF.settingRow) box.appendChild(SF.settingRow(() => { renderSettings(); renderSetup(); if (g) renderPlayers(); }));   // 12-03 사범 얼굴 모양(지금 · 옛 PC 게임풍 · 격투 대전풍)
    box.appendChild(chips("소리", "sound", [{ v: true, t: "돌 소리 · 목소리" }, { v: false, t: "끄기" }], renderSettings));
    if (window.Sfx) { const r = h("div", "pr-opt"); r.appendChild(h("span", "pr-lab", "효과음 음량")); r.appendChild(Sfx.control("")); box.appendChild(r); }
    box.appendChild(chips("착점 확인", "confirm", [{ v: true, t: "켜기 <small>두 번 눌러 착점</small>" }, { v: false, t: "끄기" }], renderSettings));
    if (window.BJMotion) box.appendChild(plainChips("착점 움직임", [[true, "켜기"], [false, "끄기"]].map(([v, t]) => [BJMotion.on() === v, t, () => { BJMotion.set(v); renderSettings(); }])));
    const V = getVoice();
    box.appendChild(plainChips("초읽기 소리", [[true, "목소리"], [false, "삑 소리"]].map(([v, t]) => [(V.count !== false) === v, t, () => { store.set("bj.voice", Object.assign(getVoice(), { count: v })); renderSettings(); }])));
    if (window.Voice) box.appendChild(plainChips("목소리", Voice.packs.map(o => [Voice.pack() === o.id, o.t.replace("녹음 목소리", "🎙 녹음"), () => { Voice.setPack(o.id); if (S.sound) Voice.preview(); renderSettings(); }])
      .concat([[!Voice.on(), "기기 목소리", () => { Voice.setPack(""); renderSettings(); }]])));
    box.appendChild(h("p", "sub", "초읽기 목소리 고르기는 바둑 대국실 설정과 함께 씁니다."));
  }
  // 12-03: 룰 줄의 삼삼 · 사사 · 장목 작은 그림(글자 높이, 위아래 음수 여백이라 줄 높이 그대로) — 검은 돌 + 붉은 × 가 그 자리
  const ruleIco = (key, label) => {
    const G = { "33": [4, [[0, 2], [1, 2], [2, 0], [2, 1]], [2, 2]], "44": [4, [[0, 3], [1, 3], [2, 3], [3, 0], [3, 1], [3, 2]], [3, 3]], "6": [6, [[0, 1], [1, 1], [2, 1], [3, 1], [4, 1]], [5, 1]] }[key];
    const n = G[0], rows = key === "6" ? 3 : n, w = 3.5 * 2 + (n - 1) * 5, hh = 3.5 * 2 + (rows - 1) * 5, P = v => 3.5 + v * 5;
    let s = `<svg class="om-rule-ico" viewBox="0 0 ${w} ${hh}" width="${w}" height="${hh}" role="img" aria-label="${label}"><title>${label}</title><rect width="${w}" height="${hh}" rx="2" fill="#e3bd6f"/>`;
    for (let i = 0; i < n; i++) s += `<path d="M${P(i)} 1.5V${hh - 1.5}" stroke="#3a2a12" stroke-width=".35"/>`;
    for (let j = 0; j < rows; j++) s += `<path d="M1.5 ${P(j)}H${w - 1.5}" stroke="#3a2a12" stroke-width=".35"/>`;
    G[1].forEach(([x, y]) => { s += `<circle cx="${P(x)}" cy="${P(y)}" r="2.1" fill="#181818"/>`; });
    const [x, y] = G[2].map(P);
    return s + `<path d="M${x - 1.9} ${y - 1.9}L${x + 1.9} ${y + 1.9}M${x + 1.9} ${y - 1.9}L${x - 1.9} ${y + 1.9}" stroke="#c0281c" stroke-width="1.3" stroke-linecap="round"/></svg>`;
  };
  const I33 = ruleIco("33", "삼삼: 열린 삼 둘이 한꺼번에"), I44 = ruleIco("44", "사사: 사 둘이 한꺼번에"), I6 = ruleIco("6", "장목: 여섯 이상 이어짐");
  const RULE_NOTE = {
    free: "<b>자유룰</b> — 돌 다섯(또는 그 이상)이 먼저 이어지면 이겨요. 아무 데나 둘 수 있어요. 처음이라면 이걸로!",
    renju: `<b>렌주룰</b> — 먼저 두는 흑만 <b>삼삼${I33} · 사사${I44} · 장목${I6}</b> 자리에 못 둬요(금수, 판에 ×). 백은 자유, 여섯 이상도 이겨요.`,
    korean: `<b>일반룰</b> — 흑 · 백 모두 <b>삼삼${I33}</b>은 못 둬요. 꼭 다섯이어야 이기고, 여섯 이상은 승이 아니에요. 사삼 · 사사는 돼요.`
  };
  // 대국 시작 화면의 초읽기 목소리 고르기(12-02, 바둑 · 장기 대국실과 같은 모양) — 녹음 1~3 · 기기 목소리 · 삑. 누르면 짧게 들려 줌
  function voiceChips() {
    const cur = getVoice().count === false ? "beep" : window.Voice && Voice.on() ? "rec:" + Voice.pack() : "tts";
    const opts = (window.Voice ? Voice.packs.map(o => ({ v: "rec:" + o.id, t: "🎙 " + o.t.replace("녹음 ", "") })) : [])
      .concat([{ v: "tts", t: "기기 목소리" }, { v: "beep", t: "삑 소리" }]);
    const hear = v => {
      const was = S.sound; S.sound = true;
      if (v === "beep") { beep(false); setTimeout(() => beep(false), 1000); setTimeout(() => beep(true), 2000); }
      else if (v.startsWith("rec:")) Voice.say(["t30", "tl1", "tl2", "tl3"]);
      else { if (window.Voice) Voice.stop(); speak("삼십 초. 하나, 둘, 셋"); }
      S.sound = was;
    };
    const row = h("div", "pr-opt"); row.appendChild(h("span", "pr-lab", "목소리"));
    const box = h("div", "levels"); box.setAttribute("role", "group"); box.setAttribute("aria-label", "초읽기 목소리");
    opts.forEach(o => {
      const b = h("button", "chip" + (cur === o.v ? " on" : ""), o.t); b.type = "button"; b.setAttribute("aria-pressed", cur === o.v);
      b.addEventListener("click", () => {
        store.set("bj.voice", Object.assign(getVoice(), { count: o.v !== "beep" }));
        if (o.v !== "beep" && window.Voice) Voice.setPack(o.v.startsWith("rec:") ? o.v.slice(4) : "");
        hear(o.v); renderSetup();
      });
      box.appendChild(b);
    });
    const t = h("button", "chip", "▶ 들어 보기"); t.type = "button"; t.addEventListener("click", () => hear(cur)); box.appendChild(t);
    row.appendChild(box); return row;
  }
  function renderSetup() {
    const box = ui.setup; if (!box) return;
    box.textContent = "";
    if (pendingCur) {
      const c = pendingCur, ask2 = h("div", "pr-resume");
      ask2.innerHTML = `<p><b>두던 판이 있어요</b> — ${esc(R.RULES[c.S && c.S.rule] || "")} · ${c.n != null ? c.n + "수" : ""} · ${esc(oppText({ opp: c.S && c.S.opp, level: c.S && c.S.level }))}. 이어 둘까요?</p>`;
      const r = h("div", "row"), yes = h("button", "btn pr-start", "이어 두기"), no = h("button", "btn", "새 판 고르기 <small>두던 판은 내 대국에</small>");
      yes.type = no.type = "button";
      yes.addEventListener("click", () => { pendingCur = null; if (restore()) { showSetup(false); if (isAiTurn()) aiMove(); else startClock(); } else renderSetup(); });
      no.addEventListener("click", () => {
        const keep = Object.assign({}, S);
        if (restore()) { saveRec(); g = null; store.del(CUR); recId = 0; S = keep; saveS(); }
        pendingCur = null; renderSetup();
      });
      r.appendChild(yes); r.appendChild(no); ask2.appendChild(r); box.appendChild(ask2);
    }
    if (!LOOK) {
      const first = h("div", "pr-first");
      first.appendChild(h("p", "", "<b>처음 오셨네요 — 오목판을 골라 주세요.</b> 다음부터는 그대로 쓰고, 언제든 ⚙ 설정에서 바꿀 수 있어요."));
      first.appendChild(lookChips(renderSetup));
      const ok = h("button", "btn", "이 판으로 정하기"); ok.type = "button";
      ok.addEventListener("click", () => { LOOK = look(); setLook(LOOK); renderSetup(); });
      first.appendChild(ok); box.appendChild(first);
    }
    box.appendChild(chips("규칙", "rule", Object.keys(R.RULES).map(k => ({ v: k, t: R.RULES[k] }))));
    // 12-03: 세 규칙 글을 한 칸에 겹쳐 두고 고른 것만 보임 — 칸 높이는 늘 가장 긴 글이라, 규칙을 바꿔도 아래 칸이 움직이지 않음
    const link = ` <a href="book.html?f=${encodeURIComponent("omok/01-rules/README.md")}">그림으로 보기</a>`;
    box.appendChild(h("div", "om-rule-note", Object.keys(RULE_NOTE).map(k => `<p${k === S.rule ? "" : ' class="off" aria-hidden="true"'}>${RULE_NOTE[k]}${link}</p>`).join("")));
    box.appendChild(chips("상대", "opp", [{ v: "ai", t: "AI <small>여섯 단계</small>" }, { v: "human", t: "사람끼리 <small>한 기기</small>" }, { v: "aivai", t: "AI 대 AI <small>관전</small>" }]));
    if (vsAI()) {
      box.appendChild(chips("AI 세기", "level", AI.LEVELS.map(l => ({ v: l.lv, t: `${SF ? SF.mini(SF.omok(l.lv, l)) : ""}${l.name} <small>${l.grade}</small>` }))));
      box.appendChild(SF ? h("div", "", SF.card(SF.omok(S.level, LV(S.level)))) : h("p", "sub pr-plan", `<b>${LV(S.level).name}</b> — ${LV(S.level).who}`));
      box.appendChild(chips("내 돌", "color", [{ v: "black", t: "흑 <small>먼저(선)</small>" }, { v: "white", t: "백" }, { v: "nigiri", t: "돌 가리기" }]));
    }
    if (ava()) {
      ["aiB", "aiW"].forEach(k => {
        const row = h("div", "pr-opt"), name = k === "aiB" ? "흑 AI" : "백 AI"; row.appendChild(h("span", "pr-lab", name));
        const sel = h("select", "pr-sel"); sel.setAttribute("aria-label", name);
        AI.LEVELS.forEach(l => { const o = h("option"); o.value = l.lv; o.textContent = `${l.name}(${l.grade})`; o.selected = +S[k] === l.lv; sel.appendChild(o); });
        sel.addEventListener("change", () => { S[k] = +sel.value; saveS(); vsBox(); });
        row.appendChild(sel); box.appendChild(row);
      });
      const vsEl = h("div"), vsBox = () => { if (SF) vsEl.innerHTML = SF.vs(SF.omok(S.aiB, LV(S.aiB)), SF.omok(S.aiW, LV(S.aiW)), "흑", "백"); };
      vsBox(); box.appendChild(vsEl);
      box.appendChild(chips("빠르기", "speed", [{ v: 800, t: "빠르게" }, { v: 2500, t: "보통" }, { v: 6000, t: "천천히" }]));
    }
    box.appendChild(chips("초읽기", "byo", [{ v: "none", t: "없음" }, { v: "30x3", t: "30초 3회" }, { v: "30x5", t: "30초 5회" }]));
    if (S.byo && S.byo !== "none") box.appendChild(voiceChips());
    box.appendChild(h("p", "sub", '착점 확인 · 소리 · 판 모양은 <button class="btn" type="button" data-open-set>⚙ 설정</button> 에서.'));
    box.lastChild.querySelector("[data-open-set]").addEventListener("click", openSettings);
    const log = store.get(LOG, []).slice(0, 5);
    if (log.length) box.appendChild(h("p", "sub pr-log", "최근 AI 대국: " + log.map(l => `${l.d.slice(5)} ${LV(l.level).name} ${l.draw ? "비김" : l.won ? "승" : "패"}`).join(" · ")));
    const goRow = h("div", "row");
    const start = h("button", "btn pr-start", "대국 시작"); start.type = "button"; start.addEventListener("click", newGame);
    goRow.appendChild(start);
    if (g && !g.over) { const back = h("button", "btn", "두던 판으로"); back.type = "button"; back.addEventListener("click", () => showSetup(false)); goRow.appendChild(back); }
    box.appendChild(goRow);
    const mine = h("details", "pr-mine"); mine.innerHTML = `<summary>내 대국 (${store.get(GKEY, []).length}판) — 열기 · SGF 내보내기 · 가져오기</summary>`;
    const mb = h("div"); mine.appendChild(mb); renderGames(mb); box.appendChild(mine);
  }
  function showSetup(on) {
    if (on && ava() && g && !g.over) paused = true;
    ui.setup.hidden = !on; ui.game.hidden = on;
    if (on) { stopClock(); renderSetup(); } else if (g) renderAll();
  }

  function renderPlayers() {
    if (!g || !ui.players) return;
    const b = byo();
    ui.players.innerHTML = [1, 2].map(c => {
      const turn = !g.over && g.toPlay === c && view === null;
      let clock = "";
      if (b && !ava() && !(vsAI() && c !== me)) {
        const running = clk.side === c, left = running ? clk.left : b.sec;
        clock = `<span class="pr-clock${running && left <= 10 ? " hurry" : ""}">${left}<small>초 · ${"●".repeat(Math.max(0, clk.per[c]))}${"○".repeat(Math.max(0, b.n - clk.per[c]))}</small></span>`;
      }
      const ch = charOf(c), st = `<i class="pr-st ${c === 1 ? "b" : "w"}"></i>`;
      return `<div class="pr-pl${ch ? " sf-on" : ""}${turn ? " turn" : ""}"${ch ? ` title="${esc(SF.tip(ch))}"` : ""}>${ch ? SF.face(ch, st) : st}<b></b><small>${CNAME(c)}${c === 1 ? " · 선" : ""}${ch ? " · " + esc(ch.rank) : ""}</small>${clock}</div>`;
    }).join("");
    ui.players.querySelectorAll(".pr-pl b").forEach((x, k) => { const ch = charOf(k + 1); x.textContent = (ch ? ch.name : nameOf(k + 1)) + (busy && g.toPlay === k + 1 ? " · 생각 중…" : ""); });
  }
  function renderConfirm() {
    ui.confirm.hidden = !(ghost >= 0 && S.confirm && view === null);
    if (!ui.confirm.hidden) ui.confirm.querySelector("[data-act=place]").textContent = `여기 착점 (${label(ghost)})`;
  }
  function renderStatus() {
    const on = S.status && g && !g.over && view === null;
    ui.status.hidden = !on;
    if (on) ui.status.textContent = ui.status.title = "형세 · " + AI.status(g.board, g.toPlay, g.rule);
  }
  function renderAll() {
    if (!g) return;
    drawBoard(); renderPlayers(); renderConfirm(); renderStatus(); renderTabs();
    const live = view === null, n = g.moves.length;
    ui.info.textContent = `15줄 · ${R.RULES[g.rule]} · ${live ? n : view + "/" + n}수` + (g.over ? " · " + g.over.text : "");
    const A = ui.acts;
    A.undo.disabled = !n; A.resign.disabled = !!g.over; A.hint.disabled = !!g.over; // 수마다 잠갔다 풀면 깜빡여서(12-02) — 누르면 처리 함수가 막음
    A.retry.hidden = !((vsAI() || (ava() && aiFail)) && isAiTurn() && !busy);
    A.pause.hidden = !ava() || !!g.over; A.pause.textContent = paused ? "▶ 이어 보기" : "⏸ 멈춤";
    A.undo.hidden = A.resign.hidden = A.hint.hidden = ava();
    root.querySelector(".om-helps").querySelectorAll("button").forEach(b => { const on = !!S[b.dataset.help]; b.classList.toggle("on", on); b.setAttribute("aria-pressed", on); });
    ui.legend.innerHTML = [
      live && !g.over && g.forbiddenPoints().length ? "<b>×</b> 금수 자리(눌러 보면 까닭)" : "",
      S.threat && myTurn() ? "<b>빨간 동그라미</b> 상대가 바로 이기는 곳 · 주황 점선 상대가 노리는 곳" : ""
    ].filter(Boolean).join(" · ");
  }
  function renderTabs() {
    root.querySelectorAll("[data-tab]").forEach(b => { const on = b.dataset.tab === tab; b.classList.toggle("on", on); b.setAttribute("aria-selected", on); });
    root.querySelectorAll("[data-pane]").forEach(p => { p.hidden = p.dataset.pane !== tab; });
    if (tab === "games") renderGames(ui.gamesBox);
  }

  // ── 짜 맞추기
  function build() {
    root.innerHTML = `
      <div class="pr-head"><h3>오목 대국실<span class="nakgwan" aria-hidden="true">五</span></h3>
        <span class="row"><button class="btn" type="button" data-act="settings">⚙ 설정</button><button class="btn" type="button" data-act="exit">나가기</button></span></div>
      <div class="pr-settings" hidden></div>
      <div class="pr-setup"></div>
      <div class="pr-game" hidden>
        <p class="sub pr-info"></p>
        <div class="pr-grid">
          <div><div class="board-wrap pr-board"></div><p class="om-legend"></p></div>
          <div class="pr-side">
            <div class="pr-players"></div>
            <p class="msg" aria-live="polite"></p>
            <p class="om-status" hidden></p>
            <div class="pr-tabs" role="tablist" aria-label="대국실 탭">
              <button class="chip" type="button" role="tab" data-tab="play">대국</button>
              <button class="chip" type="button" role="tab" data-tab="games">내 대국</button>
            </div>
            <div class="pr-gamesbox" data-pane="games" role="tabpanel" hidden></div>
            <div data-pane="play" role="tabpanel">
              <div class="row pr-confirm" hidden><button class="btn pr-place" type="button" data-act="place">여기 착점</button><button class="btn" type="button" data-act="unghost">취소</button></div>
              <div class="row pr-acts">
                <button class="btn" type="button" data-act="undo">무르기</button>
                <button class="btn" type="button" data-act="hint">힌트</button>
                <button class="btn" type="button" data-act="resign">기권</button>
                <button class="btn" type="button" data-act="retry" hidden>AI 다시 두기</button>
                <button class="btn" type="button" data-act="pause" hidden>⏸ 멈춤</button>
              </div>
              <div class="om-helps" role="group" aria-label="도움 표시">
                <button class="chip" type="button" data-help="threat">상대 위협 표시</button>
                <button class="chip" type="button" data-help="status">형세 한 줄</button>
              </div>
              <div class="row pr-nav" aria-label="지난 수 보기">
                <button class="btn" type="button" data-nav="first" aria-label="처음">⏮</button>
                <button class="btn" type="button" data-nav="prev" aria-label="한 수 앞">◀</button>
                <button class="btn" type="button" data-nav="next" aria-label="한 수 뒤">▶</button>
                <button class="btn" type="button" data-nav="last" aria-label="끝 수">⏭</button>
              </div>
              <div class="row pr-files">
                <button class="btn" type="button" data-act="save">SGF 저장</button>
                <label class="btn">SGF 불러오기<input type="file" accept=".sgf,application/x-go-sgf,text/plain" hidden></label>
                <button class="btn" type="button" data-act="new">새 판</button>
              </div>
            </div>
          </div>
        </div>
      </div>`;
    const q = s => root.querySelector(s);
    ui.setup = q(".pr-setup"); ui.game = q(".pr-game"); ui.info = q(".pr-info"); ui.players = q(".pr-players"); ui.confirm = q(".pr-confirm");
    ui.settings = q(".pr-settings"); ui.gamesBox = q(".pr-gamesbox"); ui.status = q(".om-status"); ui.legend = q(".om-legend");
    msgEl = q(".msg");
    const act = k => q(`[data-act=${k}]`);
    ui.acts = { undo: act("undo"), hint: act("hint"), resign: act("resign"), retry: act("retry"), pause: act("pause") };
    svg = el("svg", { role: "application", "aria-label": "오목판 — 눌러서 착점. 화살표로 움직이고 Enter 로 둘 수 있어요.", tabindex: 0 });
    q(".pr-board").appendChild(svg);
    svg.addEventListener("click", e => onPoint(pointFromEvent(e)));
    svg.addEventListener("keydown", e => {
      if (!g) return;
      if (cursor < 0) cursor = 7 * N + 7;
      const x = cursor % N, y = (cursor / N) | 0;
      const mv = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
      if (mv) { e.preventDefault(); cursor = Math.max(0, Math.min(N - 1, y + mv[1])) * N + Math.max(0, Math.min(N - 1, x + mv[0])); drawBoard(); }
      else if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onPoint(cursor); }
    });
    svg.addEventListener("focus", () => g && cursor >= 0 && drawBoard()); svg.addEventListener("blur", () => g && cursor >= 0 && drawBoard());
    act("place").addEventListener("click", () => { if (ghost >= 0) commit(ghost); });
    act("unghost").addEventListener("click", () => { ghost = -1; drawBoard(); renderConfirm(); say("취소"); });
    act("undo").addEventListener("click", undo);
    act("hint").addEventListener("click", runHint);
    act("resign").addEventListener("click", resign);
    act("retry").addEventListener("click", aiMove);
    act("pause").addEventListener("click", () => {
      paused = !paused; say(paused ? "멈췄어요. ▶ 이어 보기로 다시." : "이어 봅니다.");
      renderAll(); if (!paused && isAiTurn() && !busy && view === null) aiMove();
    });
    root.querySelectorAll("[data-help]").forEach(b => b.addEventListener("click", () => { S[b.dataset.help] = !S[b.dataset.help]; saveS(); if (g) renderAll(); }));
    act("save").addEventListener("click", () => {
      if (!g) return;
      const d = new Date(), stamp = ymd(d).replace(/-/g, "") + "_" + String(d.getHours()).padStart(2, "0") + String(d.getMinutes()).padStart(2, "0");
      download(g.toSGF(), `오목_${stamp}.sgf`); say("SGF 저장함");
    });
    act("new").addEventListener("click", () => showSetup(true));
    act("settings").addEventListener("click", () => { if (ui.settings.hidden) openSettings(); else ui.settings.hidden = true; });
    act("exit").addEventListener("click", exitRoom);
    root.querySelectorAll("[data-tab]").forEach(b => b.addEventListener("click", () => { tab = b.dataset.tab; renderTabs(); }));
    q(".pr-files input").addEventListener("change", onFile);
    root.querySelectorAll("[data-nav]").forEach(b => b.addEventListener("click", () => {
      if (!g) return; const n = g.moves.length, cur = view === null ? n : view;
      go({ first: 0, prev: cur - 1, next: cur + 1, last: n }[b.dataset.nav]);
    }));
  }

  window.OmokPlay = {
    mount(r) {
      root = r; build();
      pendingCur = store.get(CUR, null);
      showSetup(true);
      window.addEventListener("pagehide", () => { if (g && !g.over && g.moves.length) { saveRec(); persist(); } });
    },
    // 내기 판에서는 도움 표시를 끈다(naegi.js)
    helpsOff() { S.threat = false; S.status = false; hint = null; if (g) renderAll(); },
    _state: () => ({ g, S, me, view, busy, recId, tab, hint }),
    _load: loadText
  };
})();
