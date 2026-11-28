/* 대국실 — 9 · 13 · 19줄 판에서 사람끼리, 또는 KataGo(사람 흉내 아마 1단 · 2단)와 둔다.
   규칙은 goban.js, AI 는 로컬 다리(docs/baduk/tools/katago_bridge.py, 127.0.0.1:8766)를 거친다.
   다리가 없으면 사람끼리 두기만 열고 「AI 준비 중」 이라고 알린다.
   착점 확인(휴대폰 오착 막기) · 돌 소리 · 초읽기(「삼십 초… 하나, 둘」) · 계가(사석 표시) · SGF 저장/불러오기 · 대국 뒤 AI 복기. */
(function () {
  "use strict";
  const GB = window.Goban, NS = "http://www.w3.org/2000/svg";
  const CELL = 30, PAD = 32;
  const COLS = "ABCDEFGHJKLMNOPQRST";
  const NUM_KO = ["", "하나", "둘", "셋", "넷", "다섯", "여섯", "일곱", "여덟", "아홉", "열"];
  const store = {
    get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} },
    del(k) { try { localStorage.removeItem(k); } catch (e) {} }
  };
  const ymd = d => d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
  const el = (name, attrs, parent) => { const e = document.createElementNS(NS, name); for (const k in attrs) e.setAttribute(k, attrs[k]); if (parent) parent.appendChild(e); return e; };
  const h = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
  const CNAME = c => c === 1 ? "흑" : "백";

  // ── 설정과 상태
  const coarse = window.matchMedia && matchMedia("(pointer: coarse)").matches;
  const DEF = { opp: "human", rank: "1d", size: 19, handicap: 4, color: "black", byo: "30x3", confirm: coarse, sound: true };
  let S = Object.assign({}, DEF, store.get("bj.play.settings", {}));
  let g = null, me = 1, view = null, ghost = -1, cursor = -1, busy = false, scoring = null, marks = [], fresh = -1, gameId = 0;
  let reviewData = null;
  let root, svg, msgEl, ui = {};

  // ── KataGo 다리 찾기
  const qs = new URLSearchParams(location.search);
  const lastBridge = store.get("bj.play.bridge", null);
  const BRIDGES = qs.get("engine") ? [qs.get("engine")] : [...new Set([lastBridge, "http://127.0.0.1:8766", "http://127.0.0.1:8767"].filter(Boolean))];
  let bridge = null, engine = { state: "off", message: "" };
  async function getJSON(url, opt, ms) {
    const c = new AbortController(), t = setTimeout(() => c.abort(), ms || 2000);
    try { const r = await fetch(url, Object.assign({ signal: c.signal }, opt)); const j = await r.json(); if (!r.ok) throw new Error(j.error || r.status); return j; }
    finally { clearTimeout(t); }
  }
  async function probe() {
    for (const b of bridge ? [bridge] : BRIDGES) {
      try {
        const j = await getJSON(b + "/status", {}, 1500); bridge = b; engine = j; store.set("bj.play.bridge", b); renderEngine();
        if (j.state === "starting") setTimeout(probe, 4000);
        if (j.state === "ready" && g && isAiTurn() && !busy && view === null) aiMove(); else if (g) renderAll();
        return;
      }
      catch (e) { /* 다음 */ }
    }
    bridge = null; engine = { state: "off", message: "" }; renderEngine();
  }
  const aiReady = () => engine.state === "ready";
  const post = (path, body, ms) => getJSON(bridge + path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }, ms || 60000);
  function payload(extra) {
    const N = g.N;
    return Object.assign({
      size: N, komi: g.komi, setupB: g.setup.b.map(i => GB.toGTP(i, N)), setupW: g.setup.w.map(i => GB.toGTP(i, N)),
      moves: g.moves.map(m => [m.c === 1 ? "B" : "W", GB.toGTP(m.i, N)])
    }, extra || {});
  }

  // ── 소리: 비자나무 판에 돌 놓는 「딱」, 초읽기 목소리
  let audio;
  function clack(soft) {
    if (!S.sound) return;
    try {
      audio = audio || new (window.AudioContext || window.webkitAudioContext)();
      if (audio.state === "suspended") audio.resume();
      const t = audio.currentTime, len = .09;
      const buf = audio.createBuffer(1, audio.sampleRate * len, audio.sampleRate), d = buf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, 6);
      const src = audio.createBufferSource(); src.buffer = buf;
      const bp = audio.createBiquadFilter(); bp.type = "bandpass"; bp.frequency.value = soft ? 1400 : 2300; bp.Q.value = 2.2;
      const g1 = audio.createGain(); g1.gain.value = soft ? .5 : 1.1;
      src.connect(bp).connect(g1).connect(audio.destination); src.start(t);
      const o = audio.createOscillator(), g2 = audio.createGain();
      o.type = "sine"; o.frequency.setValueAtTime(210, t); o.frequency.exponentialRampToValueAtTime(90, t + .08);
      g2.gain.setValueAtTime(soft ? .15 : .35, t); g2.gain.exponentialRampToValueAtTime(.001, t + .1);
      o.connect(g2).connect(audio.destination); o.start(t); o.stop(t + .12);
    } catch (e) { /* 소리 없음 */ }
  }
  function speak(text) {
    if (!S.sound || !window.speechSynthesis) return;
    try { const u = new SpeechSynthesisUtterance(text); u.lang = "ko-KR"; u.rate = 1.05; speechSynthesis.cancel(); speechSynthesis.speak(u); } catch (e) {}
  }

  // ── 초읽기(한 수마다 30초, 다 쓰면 한 번 줄고, 마지막 번까지 쓰면 시간패)
  const clk = { per: { 1: 0, 2: 0 }, left: 0, side: 0, timer: null };
  const byo = () => { const m = /^(\d+)x(\d+)$/.exec(S.byo || ""); return m ? { sec: +m[1], n: +m[2] } : null; };
  function resetClock() { const b = byo(); clk.per[1] = clk.per[2] = b ? b.n : 0; clk.announced = { 1: false, 2: false }; }
  function stopClock() { clearInterval(clk.timer); clk.timer = null; clk.side = 0; renderPlayers(); }
  function startClock() {
    stopClock();
    const b = byo();
    if (!b || !g || g.over || scoring || busy || view !== null) return;
    const side = g.toPlay;
    if (vsAI() && side !== me) return;
    clk.side = side; clk.left = b.sec;
    if (!clk.announced[side]) { clk.announced[side] = true; speak("삼십 초"); }
    clk.timer = setInterval(() => {
      clk.left--;
      if (clk.left >= 1 && clk.left <= 9) speak(NUM_KO[10 - clk.left]);
      if (clk.left <= 0) {
        clk.per[side]--;
        if (clk.per[side] <= 0) { speak("열. 시간패입니다"); g.timeLoss(side); endGame(); return; }
        speak(clk.per[side] === 1 ? "열. 마지막 초읽기, 삼십 초" : "열. 초읽기 " + NUM_KO[clk.per[side]] + " 번 남았습니다");
        clk.left = b.sec;
      }
      renderPlayers();
    }, 1000);
    renderPlayers();
  }

  // ── 연습 계획(첫 AI 대국 날부터 주 세기) · 대국 기록
  function planWeek() { const p = store.get("bj.play.plan", null); if (!p) return 0; return Math.floor((new Date(ymd(new Date())) - new Date(p)) / 864e5 / 7) + 1; }
  function planAdvice(w) {
    if (!w || w <= 4) return { h: 4, text: "1~4주: 4점 접바둑" };
    if (w <= 8) return { h: w <= 6 ? 3 : 2, text: "5~8주: 2~3점 접바둑" };
    return { h: 0, text: "9~12주: 호선(덤 6.5)" };
  }

  // ── 판 그리기
  function drawBoard() {
    const N = g.N, W = PAD * 2 + CELL * (N - 1);
    svg.setAttribute("viewBox", `0 0 ${W} ${W}`);
    svg.textContent = "";
    const defs = el("defs", {}, svg);
    defs.innerHTML =
      '<linearGradient id="prKaya" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#e6c483"/><stop offset="1" stop-color="#cf9f57"/></linearGradient>' +
      '<radialGradient id="prB" cx=".35" cy=".3" r=".75"><stop offset="0" stop-color="#5a5a5a"/><stop offset="1" stop-color="#0d0d0d"/></radialGradient>' +
      '<radialGradient id="prW" cx=".35" cy=".3" r=".8"><stop offset="0" stop-color="#fff"/><stop offset=".7" stop-color="#ece8df"/><stop offset="1" stop-color="#c9c3b6"/></radialGradient>' +
      '<pattern id="prGrain" width="44" height="9" patternUnits="userSpaceOnUse" patternTransform="rotate(7)"><path d="M0 4 Q11 2 22 4 T44 4" fill="none" stroke="rgba(120,80,30,.12)" stroke-width="1.2"/></pattern>';
    el("rect", { width: W, height: W, rx: 6, fill: "url(#prKaya)" }, svg);
    el("rect", { width: W, height: W, rx: 6, fill: "url(#prGrain)" }, svg);
    const end = PAD + CELL * (N - 1);
    for (let k = 0; k < N; k++) {
      const p = PAD + k * CELL, edge = k === 0 || k === N - 1;
      el("line", { x1: p, y1: PAD, x2: p, y2: end, stroke: "#3b2a14", "stroke-width": edge ? 2 : 1 }, svg);
      el("line", { x1: PAD, y1: p, x2: end, y2: p, stroke: "#3b2a14", "stroke-width": edge ? 2 : 1 }, svg);
      const lab = { fill: "#5a4022", "font-size": 12, "text-anchor": "middle", "font-family": "Gowun Batang, serif" };
      el("text", Object.assign({ x: p, y: 14 }, lab), svg).textContent = COLS[k];
      el("text", Object.assign({ x: p, y: W - 5 }, lab), svg).textContent = COLS[k];
      el("text", Object.assign({ x: 12, y: p + 4 }, lab), svg).textContent = N - k;
      el("text", Object.assign({ x: W - 12, y: p + 4 }, lab), svg).textContent = N - k;
    }
    GB.hoshi(N).forEach(i => el("circle", { cx: PAD + (i % N) * CELL, cy: PAD + ((i / N) | 0) * CELL, r: 3.4, fill: "#3b2a14" }, svg));

    const shown = view === null ? g : gameAt(view);
    const b = shown.board, lastMv = shown.moves[shown.moves.length - 1], last = lastMv ? lastMv.i : -1;
    const sc = scoring ? g.score(scoring) : null;
    const R = CELL * .47;
    for (let i = 0; i < N * N; i++) {
      const c = b[i]; if (!c) continue;
      const cx = PAD + (i % N) * CELL, cy = PAD + ((i / N) | 0) * CELL, dead = scoring && scoring.has(i);
      const grp = el("g", { opacity: dead ? .45 : 1 }, svg);
      el("circle", { cx: cx + 1.2, cy: cy + 2, r: R, fill: "rgba(0,0,0,.25)" }, grp);
      el("circle", { cx, cy, r: R, fill: c === 1 ? "url(#prB)" : "url(#prW)", class: i === fresh ? "drop" : "" }, grp);
      if (i === last && !scoring) el("circle", { cx, cy, r: 5, fill: "none", stroke: c === 1 ? "#fff" : "#000", "stroke-width": 1.8 }, svg);
      if (dead) { el("path", { d: `M${cx - 6} ${cy - 6}L${cx + 6} ${cy + 6}M${cx + 6} ${cy - 6}L${cx - 6} ${cy + 6}`, stroke: "#b8322a", "stroke-width": 2.4 }, svg); }
    }
    if (sc) for (let i = 0; i < N * N; i++) if (sc.owner[i] && (!b[i] || scoring.has(i))) {
      const cx = PAD + (i % N) * CELL, cy = PAD + ((i / N) | 0) * CELL;
      el("rect", { x: cx - 5, y: cy - 5, width: 10, height: 10, fill: sc.owner[i] === 1 ? "#1a1a1a" : "#f7f3ea", stroke: "#3b2a14", "stroke-width": .8 }, svg);
    }
    marks.forEach(m => {
      const cx = PAD + (m.i % N) * CELL, cy = PAD + ((m.i / N) | 0) * CELL;
      el("circle", { cx, cy, r: 11, fill: "none", stroke: m.kind === "best" ? "#1f7a4a" : "#b8322a", "stroke-width": 3, "stroke-dasharray": m.kind === "best" ? "" : "4 3" }, svg);
    });
    if (ghost >= 0 && view === null) {
      const cx = PAD + (ghost % N) * CELL, cy = PAD + ((ghost / N) | 0) * CELL;
      el("circle", { cx, cy, r: R, fill: g.toPlay === 1 ? "url(#prB)" : "url(#prW)", opacity: .55 }, svg);
      el("circle", { cx, cy, r: R + 2, fill: "none", stroke: "#b8322a", "stroke-width": 2, "stroke-dasharray": "3 3" }, svg);
    }
    if (cursor >= 0 && document.activeElement === svg) {
      const cx = PAD + (cursor % N) * CELL, cy = PAD + ((cursor / N) | 0) * CELL;
      el("rect", { x: cx - 13, y: cy - 13, width: 26, height: 26, fill: "none", stroke: "#b8322a", "stroke-width": 2 }, svg);
    }
    fresh = -1;
  }

  // k 수까지 둔 판(지난 수 보기 · 복기)
  function gameAt(k) {
    const x = new GB.Game({ size: g.N, handicap: g.handicap, komi: g.komi, setup: g.setup, toPlay: g.moves.length ? g.moves[0].c : g.toPlay });
    g.moves.slice(0, k).forEach(m => { x.toPlay = m.c; if (m.i < 0) x.pass(); else if (x.play(m.i).err) x.play(m.i, true); });
    return x;
  }

  function say(t, cls) { msgEl.textContent = t; msgEl.className = "msg " + (cls || ""); }
  const vsAI = () => S.opp === "ai" || S.opp === "web";
  const RANKS = ["5k", "4k", "3k", "2k", "1k", "1d", "2d"], rankName = r => r.replace("k", "급").replace("d", "단");
  const aiName = () => (S.opp === "web" ? "브라우저 AI " : "KataGo ") + rankName(S.rank);
  const isAiTurn = () => vsAI() && g && !g.over && !scoring && g.toPlay !== me;
  const nameOf = c => vsAI() ? (c === me ? "나" : aiName()) : (g.meta && (c === 1 ? g.meta.black : g.meta.white)) || CNAME(c);

  // ── 착점
  const ERR = {
    occupied: "이미 돌이 있는 자리예요.",
    ko: "패예요 — 바로 되따낼 수 없어요. 다른 곳(팻감)을 먼저 두세요.",
    suicide: "스스로 활로를 다 막는 수(자충)는 둘 수 없어요.",
    superko: "같은 판 모양이 되풀이되는 수(동형 반복)는 둘 수 없어요."
  };
  function pointFromEvent(e) {
    const pt = svg.createSVGPoint(); pt.x = e.clientX; pt.y = e.clientY;
    const p = pt.matrixTransform(svg.getScreenCTM().inverse()), N = g.N;
    const x = Math.round((p.x - PAD) / CELL), y = Math.round((p.y - PAD) / CELL);
    return x < 0 || y < 0 || x >= N || y >= N ? -1 : y * N + x;
  }
  function onPoint(i) {
    if (!g || i < 0) return;
    if (scoring) { // 계가: 누른 돌 무리를 사석 ↔ 산 돌
      const grp = g.areaGroupAt(i); if (!grp.length) return;
      const on = !scoring.has(grp[0]); grp.forEach(k => on ? scoring.add(k) : scoring.delete(k));
      clack(true); drawBoard(); renderScore(); return;
    }
    if (view !== null) { say("지난 수를 보는 중이에요. ⏭ 를 눌러 끝 수로 가면 이어 둘 수 있어요."); return; }
    if (g.over) { say("대국이 끝났어요. 새 판을 열거나 복기해 보세요."); return; }
    if (busy || isAiTurn()) { say("상대가 생각 중이에요…"); return; }
    const r = g.tryPlay(i, g.toPlay);
    if (r.err) { say(ERR[r.err] || "둘 수 없는 자리예요.", "no"); ghost = -1; drawBoard(); renderConfirm(); return; }
    if (S.confirm && ghost !== i) { ghost = i; drawBoard(); renderConfirm(); say(`${GB.label(i, g.N)} 에 둘까요? 같은 자리를 한 번 더 누르거나 [여기 착점]`); return; }
    commit(i);
  }
  function commit(i) {
    const r = g.play(i); if (r.err) return;
    ghost = -1; fresh = i; clack();
    if (r.captured.length) say(`${CNAME(3 - g.toPlay)} ${GB.label(i, g.N)} — ${r.captured.length}점 따냄`);
    else say(`${g.moves.length}수 ${CNAME(3 - g.toPlay)} ${GB.label(i, g.N)}`);
    afterMove();
  }
  function doPass() {
    if (!g || g.over || scoring || busy || isAiTurn() || view !== null) return;
    const c = g.toPlay, r = g.pass(); ghost = -1;
    say(`${CNAME(c)} 쉼.` + (r.bothPassed ? "" : " 상대도 쉬면 계가로 넘어갑니다."));
    if (r.bothPassed) return enterScoring();
    afterMove();
  }
  function afterMove() {
    persist(); renderAll();
    if (isAiTurn()) aiMove(); else startClock();
  }

  // ── AI 차례
  async function aiMove() {
    if (S.opp === "web") return webMove();
    if (!aiReady()) { say("AI 가 준비되지 않았어요. 다리를 켜고 [AI 다시 두기]를 누르거나, 사람끼리 이어 두세요.", "no"); renderAll(); return; }
    const id = gameId, c = g.toPlay;
    busy = true; stopClock(); renderAll(); say(`${nameOf(c)}(${CNAME(c)})가 생각 중…`);
    try {
      const r = await post("/genmove", payload({ color: c === 1 ? "B" : "W", rank: S.rank }), 120000);
      if (id !== gameId || !g || g.over) return;
      busy = false;
      const i = GB.fromGTP(r.move, g.N);
      if (i == null) throw new Error("알 수 없는 수: " + r.move);
      applyAi(c, i);
    } catch (e) {
      if (id !== gameId) return;
      busy = false; renderAll();
      say("AI 응답이 없어요: " + (e.message || e) + " — [AI 다시 두기]", "no");
    }
  }
  // AI 가 고른 수 놓기: i = 자리, -1 쉼, -2 기권
  function applyAi(c, i, note) {
    if (i === -2) { g.resign(c); say(`${nameOf(c)}가 돌을 던졌습니다(불계).`); return endGame(); }
    if (i === -1) {
      const pr = g.pass();
      if (pr.bothPassed) { say("AI 도 쉬었습니다. 계가로 넘어갑니다."); return enterScoring(); }
      say("AI 가 쉬었습니다. 더 둘 곳이 없으면 [쉼]을 눌러 계가로.");
    } else {
      if (g.play(i).err) g.play(i, true);
      fresh = i; clack();
      const cap = g.moves[g.moves.length - 1].captured.length;
      say(`${g.moves.length}수 ${CNAME(c)} ${GB.label(i, g.N)}${cap ? " — " + cap + "점 따냄" : ""}. 당신 차례.${note || ""}`);
    }
    afterMove();
  }

  // ── 브라우저 AI: play_net.js 를 웹 워커로 돌려 정책(첫 느낌)으로 둔다. 읽기 없음.
  let worker = null, workerReady = null, reqNo = 0;
  const pending = new Map();
  function getWorker() {
    if (workerReady) return workerReady;
    workerReady = new Promise((res, rej) => {
      worker = new Worker(new URL("play_net.js?v=3", location.href)); // v: 바꾸면 옛 사본을 안 씀
      worker.onmessage = e => {
        const d = e.data;
        if (d.cmd === "init") return d.ok ? res() : rej(new Error(d.error));
        const p = pending.get(d.id); if (!p) return; pending.delete(d.id);
        d.error ? p.rej(new Error(d.error)) : p.res(d);
      };
      worker.onerror = e => rej(new Error(e.message || "워커 오류"));
      worker.postMessage({ cmd: "init", base: new URL(".", location.href).href });
    });
    workerReady.catch(() => { workerReady = null; });
    return workerReady;
  }
  function webPolicy() {
    const sn = g.snaps, pos = {
      N: g.N, board: Array.from(g.board), ko: g.ko, toPlay: g.toPlay, komi: g.komi, setupB: g.setup.b.length, setupW: g.setup.w.length,
      moves: g.moves.map(m => ({ c: m.c, i: m.i })),
      prev: [sn[sn.length - 1], sn[sn.length - 2]].filter(Boolean).map(s => ({ board: Array.from(s.board), ko: s.ko }))
    };
    const id = ++reqNo;
    return new Promise((res, rej) => { pending.set(id, { res, rej }); worker.postMessage({ cmd: "policy", id, pos }); });
  }
  // 고르기: 둘 수 있는 자리만 소프트맥스 → play_net.js 의 PlayNet.pick(세기 S.rank: 5k … 2d, LEVELS 참고).
  function pickMove(logits, passLogit) {
    const N2 = g.N * g.N, cand = [];
    for (let i = 0; i < N2; i++) if (g.legal(i)) cand.push([i, logits[i]]);
    cand.push([-1, passLogit]);
    return PlayNet.pick(cand, g.moves.length, S.rank);
  }
  async function webMove() {
    const id = gameId, c = g.toPlay;
    busy = true; stopClock(); renderAll();
    try {
      if (!worker) say("브라우저 AI 가 신경망을 읽는 중…(처음 한 번, 약 6MB)");
      await getWorker();
      if (id !== gameId) return;
      say(`브라우저 AI(${CNAME(c)})가 생각 중… 몇 초 걸려요.`);
      const r = await webPolicy();
      if (id !== gameId || !g || g.over) return;
      busy = false;
      const m = pickMove(r.policy, r.pass);
      applyAi(c, m.i, ` (신경망 ${(r.ms / 1000).toFixed(1)}초)`);
    } catch (e) {
      if (id !== gameId) return;
      busy = false; renderAll();
      say("브라우저 AI 를 쓸 수 없어요: " + (e.message || e) + " — [AI 다시 두기]", "no");
    }
  }

  // ── 계가
  async function enterScoring() {
    stopClock(); scoring = new Set(); ghost = -1; view = null; renderAll();
    say("계가 — 죽은 돌(사석)을 눌러 표시하세요. 네모는 집입니다. 다 됐으면 [계가 확정].");
    if (aiReady()) {
      try {
        const r = await post("/dead", payload(), 30000);
        if (!scoring) return;
        r.dead.forEach(v => { const i = GB.fromGTP(v, g.N); if (i >= 0) scoring.add(i); });
        say("AI 가 사석을 짐작해 표시했어요(×). 틀린 곳은 돌을 눌러 고치고 [계가 확정].");
        drawBoard(); renderScore();
      } catch (e) { /* 손으로 표시 */ }
    }
  }
  function renderScore() {
    if (!scoring) { ui.scoreBox.hidden = true; return; }
    const s = g.score(scoring);
    ui.scoreBox.hidden = false;
    ui.scoreBox.innerHTML =
      `<p>흑: 집 ${s.terrB} + 따낸 돌 ${s.capB} + 사석 ${s.deadW} = <b>${s.black}</b></p>` +
      `<p>백: 집 ${s.terrW} + 따낸 돌 ${s.capW} + 사석 ${s.deadB} + 덤 ${s.komi} = <b>${s.white}</b></p>` +
      `<p class="pr-res">→ ${s.text}(지금 표시대로)</p>`;
  }
  function confirmScore() { if (!scoring) return; const s = g.finishScore(scoring); scoring = null; say("계가 — " + s.text); endGame(); }
  function cancelScore() { scoring = null; g.passes = 0; say("대국을 이어 둡니다."); renderAll(); if (isAiTurn()) aiMove(); else startClock(); }

  function endGame() {
    stopClock(); busy = false; ghost = -1;
    const o = g.over;
    say(o.how === "score" ? "계가 — " + o.text : o.text, "ok");
    if (vsAI()) {
      const won = o.winner === me;
      const log = store.get("bj.play.log", []);
      log.unshift({ d: ymd(new Date()), rank: S.opp === "web" ? "web" + S.rank : S.rank, h: g.handicap, n: g.N, me, won, r: o.text, mv: g.moves.length });
      store.set("bj.play.log", log.slice(0, 40));
      window.dispatchEvent(new CustomEvent(won ? "bj:stamp" : "bj:shake", { detail: { box: root, text: "勝" } }));
    } else window.dispatchEvent(new CustomEvent("bj:stamp", { detail: { box: root, text: "終" } }));
    store.del("bj.play.cur");
    renderAll();
  }

  // ── 무르기 · 기권
  function undo() {
    if (!g || busy || scoring || !g.moves.length) return;
    if (g.over) g.over = null;
    g.undo();
    if (vsAI()) while (g.moves.length && g.toPlay !== me) g.undo();
    ghost = -1; marks = []; say("한 수 물렀습니다."); persist(); renderAll();
    if (isAiTurn()) aiMove(); else startClock();
  }
  function resign() {
    if (!g || g.over || scoring) return;
    const c = vsAI() ? me : g.toPlay;
    if (!window.confirm(`${CNAME(c)}이(가) 돌을 던질까요(기권)?`)) return;
    g.resign(c); endGame();
  }

  // ── 새 판
  function newGame() {
    gameId++; stopClock(); busy = false; scoring = null; view = null; ghost = -1; marks = []; reviewData = null;
    const hc = S.handicap >= 2 && S.size >= 9 ? S.handicap : 0;
    g = new GB.Game({ size: S.size, handicap: hc });
    if (vsAI()) {
      me = hc ? 1 : S.color === "white" ? 2 : S.color === "nigiri" ? (Math.random() < .5 ? 1 : 2) : 1;
      if (!store.get("bj.play.plan", null)) store.set("bj.play.plan", ymd(new Date()));
      g.meta = { black: nameOf(1), white: nameOf(2), event: "바둑왕 대국실" };
    } else { me = 1; g.meta = { black: "흑", white: "백", event: "바둑왕 대국실" }; }
    resetClock();
    const hcText = hc ? `${hc}점 접바둑(덤 ${g.komi}) — 백이 먼저 둡니다.` : `호선(덤 ${g.komi}) — 흑이 먼저 둡니다.`;
    say(`${S.size}줄 ${hcText}` + (vsAI() ? ` 당신은 ${CNAME(me)}.` : ""));
    showSetup(false); persist(); renderAll();
    if (isAiTurn()) aiMove(); else startClock();
  }

  // ── 저장(이 브라우저) · SGF
  function persist() { if (g && !g.over) store.set("bj.play.cur", { sgf: g.toSGF(), S: { opp: S.opp, rank: S.rank, byo: S.byo }, me }); }
  function restore() {
    const cur = store.get("bj.play.cur", null); if (!cur) return false;
    try {
      g = GB.fromSGF(cur.sgf); Object.assign(S, cur.S || {}); me = cur.me || 1; resetClock();
      say(`지난 대국을 이어 둡니다(${g.moves.length}수까지).`); return true;
    } catch (e) { store.del("bj.play.cur"); return false; }
  }
  function saveSGF() {
    if (!g) return;
    const d = new Date(), stamp = ymd(d).replace(/-/g, "") + "_" + String(d.getHours()).padStart(2, "0") + String(d.getMinutes()).padStart(2, "0");
    const blob = new Blob([g.toSGF()], { type: "application/x-go-sgf" });
    const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = `대국_${stamp}.sgf`;
    document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
    say("기보를 SGF 로 내려받았어요.");
  }
  function loadSGFText(text, name) {
    try {
      const ng = GB.fromSGF(text);
      gameId++; stopClock(); busy = false; scoring = null; ghost = -1; marks = []; reviewData = null;
      g = ng; S.opp = "human"; me = 1; resetClock(); view = null;
      showSetup(false); persist(); renderAll();
      say(`기보를 불러왔습니다${name ? " — " + name : ""} (${g.moves.length}수${g.meta.result ? " · 결과 " + g.meta.result : ""}). ◀ ▶ 로 돌려 보거나 끝에서 이어 두세요.`, "ok");
      startClock();
    } catch (e) { say("기보를 읽지 못했어요: " + e.message, "no"); }
  }

  // ── 지난 수 보기
  function go(k) {
    if (!g || scoring) return;
    const n = g.moves.length;
    k = Math.max(0, Math.min(n, k));
    view = k === n ? null : k; ghost = -1; marks = [];
    if (view === null) { say(`${n}수 — 끝 수입니다.`); startClock(); } else { stopClock(); say(`${k}수째 판(모두 ${n}수)`); }
    renderAll();
  }

  // ── 복기(최강 설정): 승률 그래프 · 큰 손해 수 3개
  async function startReview() {
    if (!aiReady() || !g || g.moves.length < 2) return;
    const id = gameId;
    reviewData = { busy: true, turns: {}, total: g.moves.length + 1 };
    renderReview(); say("복기 중 — KataGo 가 한 수씩 다시 읽습니다(보통 모델, 수마다 100번 읽기).");
    try {
      const { id: jid } = await post("/review", payload({ visits: 100 }), 20000);
      for (;;) {
        await new Promise(r => setTimeout(r, 1200));
        if (id !== gameId) return;
        const j = await getJSON(bridge + "/review?id=" + jid, {}, 5000);
        reviewData.turns = j.turns; reviewData.total = j.total;
        if (j.error) throw new Error(j.error);
        renderReview();
        if (j.done) break;
      }
      reviewData.busy = false; renderReview(); say("복기 끝 — 그래프나 손해 수를 누르면 그 판으로 갑니다.", "ok");
    } catch (e) { reviewData.busy = false; reviewData.error = e.message || String(e); renderReview(); }
  }
  function renderReview() {
    const box = ui.review;
    if (!reviewData) { box.hidden = true; return; }
    box.hidden = false;
    const T = reviewData.turns, n = g.moves.length, got = Object.keys(T).length;
    if (reviewData.busy || reviewData.error) {
      box.innerHTML = `<h4>복기 — KataGo 최강 설정</h4><p class="sub">${reviewData.error ? "복기 실패: " + reviewData.error : `읽는 중 ${got}/${reviewData.total}…`}</p>`;
      return;
    }
    const W = 320, H = 110, x = t => 6 + (W - 12) * t / Math.max(1, n), y = w => 6 + (H - 12) * (1 - w);
    let pts = "";
    for (let t = 0; t <= n; t++) if (T[t]) pts += `${x(t).toFixed(1)},${y(T[t].winrate).toFixed(1)} `;
    // 큰 손해: 둔 쪽의 승률이 가장 많이 떨어진 수
    const loss = [];
    for (let t = 0; t < n; t++) {
      if (!T[t] || !T[t + 1] || g.moves[t].i < 0 && !T[t].best) continue;
      const c = g.moves[t].c, d = c === 1 ? T[t].winrate - T[t + 1].winrate : T[t + 1].winrate - T[t].winrate;
      if (vsAI() && c !== me) continue;
      loss.push({ t, c, d, best: T[t].best });
    }
    loss.sort((a, b) => b.d - a.d);
    const top = loss.slice(0, 3).filter(l => l.d > .02);
    const cur = view === null ? n : view;
    box.innerHTML = `<h4>복기 — KataGo 최강 설정 <small>흑 승률</small></h4>` +
      `<svg class="pr-graph" viewBox="0 0 ${W} ${H}" role="img" aria-label="수마다 흑 승률 그래프">` +
      `<rect width="${W}" height="${H}" rx="4" fill="rgba(185,165,127,.15)"/><line x1="6" x2="${W - 6}" y1="${y(.5)}" y2="${y(.5)}" stroke="#b9a57f" stroke-dasharray="3 3"/>` +
      `<polyline points="${pts}" fill="none" stroke="currentColor" stroke-width="1.8"/>` +
      top.map(l => `<circle cx="${x(l.t + 1)}" cy="${y(T[l.t + 1].winrate)}" r="4" fill="#b8322a"/>`).join("") +
      `<line x1="${x(cur)}" x2="${x(cur)}" y1="4" y2="${H - 4}" stroke="#b8322a" stroke-width="1.2"/></svg>` +
      `<p class="sub">큰 손해 수 ${top.length ? top.length + "개" : "— 크게 손해 본 수가 없어요"}${vsAI() ? "(내 수만)" : ""}:</p><ol class="pr-mist">` +
      top.map(l => `<li><button class="btn" data-t="${l.t}">${l.t + 1}수 ${CNAME(l.c)} ${GB.label(g.moves[l.t].i, g.N)} — 승률 ${Math.round(l.d * 100)}% 손해 · AI 추천 ${l.best || "?"}</button></li>`).join("") + "</ol>";
    box.querySelector(".pr-graph").addEventListener("click", e => {
      const r = e.currentTarget.getBoundingClientRect(); go(Math.round((e.clientX - r.left) / r.width * W / (W - 12) * n));
    });
    box.querySelectorAll("[data-t]").forEach(b => b.addEventListener("click", () => {
      const t = +b.dataset.t, l = top.find(z => z.t === t);
      go(t);
      marks = [];
      if (g.moves[t].i >= 0) marks.push({ i: g.moves[t].i, kind: "played" });
      const bi = l.best ? GB.fromGTP(l.best, g.N) : null; if (bi != null && bi >= 0) marks.push({ i: bi, kind: "best" });
      say(`${t + 1}수 앞의 판 — 빨간 점선은 실제로 둔 자리, 초록 원은 AI 추천(${l.best}).`);
      drawBoard();
    }));
  }

  // ── 화면 조각
  function renderEngine() {
    const st = engine.state;
    ui.engine.className = "pr-engine " + st;
    ui.engine.innerHTML = st === "ready" ? "AI: KataGo 준비됨 — 사람 흉내 아마 1단 · 2단, 대국 뒤 복기."
      : st === "starting" ? "AI 준비 중 — " + engine.message
      : st === "error" ? "KataGo 준비 중 — " + engine.message + " 사람끼리 · 브라우저 AI 는 지금도 됩니다."
      : "KataGo 준비 중 — 다리가 꺼져 있어요. 지금은 사람끼리, 또는 <b>브라우저 AI</b>(작은 신경망)와 둘 수 있어요. " +
        "<details><summary>KataGo 켜는 법</summary>이 PC 에서 <code>python docs/baduk/tools/katago_bridge.py</code> 를 켜 두면(엔진 파일은 <code>engine/katago</code>) 이 화면이 알아서 찾습니다. 사람 흉내 1단 · 2단과 대국 뒤 복기는 KataGo 가 있어야 해요.</details>";
    renderSetup();
  }

  function chips(label, key, opts) {
    const row = h("div", "pr-opt"); row.appendChild(h("span", "pr-lab", label));
    const box = h("div", "levels"); box.setAttribute("role", "group"); box.setAttribute("aria-label", label);
    opts.forEach(o => {
      const b = h("button", "chip" + (S[key] === o.v ? " on" : ""), o.t); b.type = "button";
      b.setAttribute("aria-pressed", S[key] === o.v);
      if (o.off) { b.disabled = true; b.title = o.off; }
      b.addEventListener("click", () => { S[key] = o.v; store.set("bj.play.settings", S); renderSetup(); });
      box.appendChild(b);
    });
    row.appendChild(box); return row;
  }
  function renderSetup() {
    const box = ui.setup; if (!box) return;
    box.textContent = "";
    const off = aiReady() ? null : "AI 준비 중";
    if (S.opp === "ai" && off && !box.hidden) S.opp = "human";
    box.appendChild(chips("상대", "opp", [{ v: "human", t: "사람끼리" }, { v: "ai", t: "KataGo <small>5급~2단</small>", off },
      { v: "web", t: "브라우저 AI <small>작은 신경망</small>", off: window.Worker && location.protocol !== "file:" ? null : "웹 서버로 열어야 해요" }]));
    if (S.opp === "web") box.appendChild(h("p", "sub pr-plan", "브라우저 AI: KataGo 의 옛 작은 신경망(b10c128)을 이 브라우저에서만 돌려, 읽기 없이 첫 느낌(정책)으로 둡니다. 시험해 보니 KataGo 사람 흉내 1~2단보다 셉니다(19줄 호선 20판 19승 1패). 다만 수읽기 싸움에는 약하고, 한 수에 1~2초 걸려요. 처음 한 번 약 6MB 를 읽습니다."));
    if (vsAI()) box.appendChild(chips("AI 세기", "rank", RANKS.map(r => ({ v: r, t: rankName(r) }))));
    box.appendChild(chips("판", "size", [19, 13, 9].map(n => ({ v: n, t: n + "줄" }))));
    const maxH = S.size === 9 ? 5 : 9;
    if (S.handicap > maxH) S.handicap = maxH;
    box.appendChild(chips("접바둑", "handicap", [{ v: 0, t: "호선 <small>덤 6.5</small>" }].concat([2, 3, 4, 5, 6, 7, 8, 9].filter(k => k <= maxH).map(k => ({ v: k, t: k + "점" })))));
    if (vsAI() && !S.handicap) box.appendChild(chips("내 돌", "color", [{ v: "black", t: "흑" }, { v: "white", t: "백" }, { v: "nigiri", t: "돌 가리기" }]));
    box.appendChild(chips("초읽기", "byo", [{ v: "none", t: "없음" }, { v: "30x3", t: "30초 3회" }, { v: "30x5", t: "30초 5회" }]));
    box.appendChild(chips("착점 확인", "confirm", [{ v: true, t: "켜기 <small>두 번 눌러 착점</small>" }, { v: false, t: "끄기" }]));
    box.appendChild(chips("소리", "sound", [{ v: true, t: "돌 소리 · 초읽기 목소리" }, { v: false, t: "끄기" }]));
    const w = planWeek(), adv = planAdvice(w);
    const plan = h("p", "sub pr-plan", `연습 계획 — 1~4주 4점 → 5~8주 2~3점 → 9~12주 호선. ` +
      (w ? `지금 <b>${w}주째</b>, 권하는 판: <b>${adv.text}</b>.` : `첫 AI 대국 날부터 주를 셉니다.`) +
      (S.handicap !== adv.h && vsAI() ? ` <button class="btn" type="button" data-adv>권하는 대로(${adv.h ? adv.h + "점" : "호선"})</button>` : ""));
    box.appendChild(plan);
    const ab = plan.querySelector("[data-adv]"); if (ab) ab.addEventListener("click", () => { S.handicap = adv.h; store.set("bj.play.settings", S); renderSetup(); });
    const log = store.get("bj.play.log", []).slice(0, 5);
    if (log.length) box.appendChild(h("p", "sub pr-log", "최근 AI 대국: " + log.map(l => `${l.d.slice(5)} ${l.rank.startsWith("web") ? "브라우저AI" + rankName(l.rank.slice(3)) : rankName(l.rank)} ${l.h ? l.h + "점" : "호선"} ${l.won ? "승" : "패"}`).join(" · ")));
    const go = h("div", "row");
    const start = h("button", "btn pr-start", "대국 시작"); start.type = "button"; start.addEventListener("click", newGame);
    go.appendChild(start);
    if (g && !g.over) { const back = h("button", "btn", "두던 판으로"); back.type = "button"; back.addEventListener("click", () => showSetup(false)); go.appendChild(back); }
    box.appendChild(go);
  }
  function showSetup(on) { ui.setup.hidden = !on; ui.game.hidden = on; if (on) { stopClock(); renderSetup(); } else if (g) renderAll(); }

  function renderPlayers() {
    if (!g || !ui.players) return;
    const b = byo();
    ui.players.innerHTML = [1, 2].map(c => {
      const turn = !g.over && !scoring && g.toPlay === c && view === null;
      let clock = "";
      if (b && !(vsAI() && c !== me)) {
        const running = clk.side === c, left = running ? clk.left : b.sec;
        clock = `<span class="pr-clock${running && left <= 10 ? " hurry" : ""}">${left}<small>초 · ${"●".repeat(Math.max(0, clk.per[c]))}${"○".repeat(Math.max(0, b.n - clk.per[c]))}</small></span>`;
      }
      return `<div class="pr-pl${turn ? " turn" : ""}"><i class="pr-st ${c === 1 ? "b" : "w"}"></i><b></b><small>따낸 돌 ${g.caps[c]}</small>${clock}</div>`;
    }).join("");
    ui.players.querySelectorAll(".pr-pl b").forEach((x, k) => { x.textContent = nameOf(k + 1) + (busy && g.toPlay === k + 1 ? " · 생각 중…" : ""); });
  }
  function renderConfirm() {
    ui.confirm.hidden = !(ghost >= 0 && S.confirm && view === null);
    if (!ui.confirm.hidden) ui.confirm.querySelector("[data-act=place]").textContent = `여기 착점 (${GB.label(ghost, g.N)})`;
  }
  function renderAll() {
    if (!g) return;
    drawBoard(); renderPlayers(); renderConfirm(); renderScore();
    const live = view === null, n = g.moves.length;
    ui.info.textContent = `${g.N}줄 · ${g.handicap >= 2 ? g.handicap + "점 접바둑" : "호선"} · 덤 ${g.komi} · ${live ? n : view + "/" + n}수` + (g.over ? " · " + g.over.text : "");
    const A = ui.acts;
    const can = live && !g.over && !scoring && !busy && !isAiTurn();
    A.pass.disabled = !can; A.undo.disabled = busy || !!scoring || !n; A.resign.disabled = !!g.over || !!scoring;
    A.score.hidden = !!scoring || !!g.over; A.score.disabled = busy;
    A.retry.hidden = !(vsAI() && isAiTurn() && !busy);
    A.review.hidden = !(aiReady() && n >= 2 && (g.over || S.opp === "human"));
    ui.scoreActs.hidden = !scoring;
    renderReview();
  }

  // ── 짜 맞추기
  function build() {
    root.innerHTML = `
      <h3>대국실<span class="nakgwan" aria-hidden="true">對</span></h3>
      <p class="pr-engine"></p>
      <div class="pr-setup"></div>
      <div class="pr-game" hidden>
        <p class="sub pr-info"></p>
        <div class="pr-grid">
          <div class="board-wrap pr-board"></div>
          <div class="pr-side">
            <div class="pr-players"></div>
            <p class="msg" aria-live="polite"></p>
            <div class="row pr-confirm" hidden><button class="btn pr-place" type="button" data-act="place">여기 착점</button><button class="btn" type="button" data-act="unghost">취소</button></div>
            <div class="pr-scorebox" hidden></div>
            <div class="row pr-scoreacts" hidden><button class="btn pr-place" type="button" data-act="scoreok">계가 확정</button><button class="btn" type="button" data-act="scoreno">이어 두기</button></div>
            <div class="row pr-acts">
              <button class="btn" type="button" data-act="pass">쉼</button>
              <button class="btn" type="button" data-act="undo">무르기</button>
              <button class="btn" type="button" data-act="score">계가 신청</button>
              <button class="btn" type="button" data-act="resign">기권</button>
              <button class="btn" type="button" data-act="retry" hidden>AI 다시 두기</button>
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
              <button class="btn" type="button" data-act="review" hidden>AI 복기</button>
              <button class="btn" type="button" data-act="new">새 판</button>
            </div>
            <div class="pr-review" hidden></div>
          </div>
        </div>
      </div>`;
    const q = s => root.querySelector(s);
    ui.engine = q(".pr-engine"); ui.setup = q(".pr-setup"); ui.game = q(".pr-game"); ui.info = q(".pr-info");
    ui.players = q(".pr-players"); ui.confirm = q(".pr-confirm"); ui.scoreBox = q(".pr-scorebox"); ui.scoreActs = q(".pr-scoreacts"); ui.review = q(".pr-review");
    msgEl = q(".msg");
    const act = k => q(`[data-act=${k}]`);
    ui.acts = { pass: act("pass"), undo: act("undo"), score: act("score"), resign: act("resign"), retry: act("retry"), review: act("review") };
    svg = el("svg", { role: "application", "aria-label": "바둑판 — 눌러서 착점. 화살표로 움직이고 Enter 로 둘 수 있어요.", tabindex: 0 });
    q(".pr-board").appendChild(svg);
    svg.addEventListener("click", e => onPoint(pointFromEvent(e)));
    svg.addEventListener("keydown", e => {
      if (!g) return; const N = g.N;
      if (cursor < 0) cursor = ((N / 2) | 0) * N + ((N / 2) | 0);
      const x = cursor % N, y = (cursor / N) | 0;
      const mv = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
      if (mv) { e.preventDefault(); cursor = Math.max(0, Math.min(N - 1, y + mv[1])) * N + Math.max(0, Math.min(N - 1, x + mv[0])); drawBoard(); }
      else if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onPoint(cursor); }
    });
    svg.addEventListener("focus", () => g && drawBoard()); svg.addEventListener("blur", () => g && drawBoard());
    act("place").addEventListener("click", () => { if (ghost >= 0) commit(ghost); });
    act("unghost").addEventListener("click", () => { ghost = -1; drawBoard(); renderConfirm(); say("취소했어요."); });
    act("pass").addEventListener("click", doPass);
    act("undo").addEventListener("click", undo);
    act("score").addEventListener("click", () => { if (!g.over && !busy) { stopClock(); enterScoring(); } });
    act("resign").addEventListener("click", resign);
    act("retry").addEventListener("click", aiMove);
    act("scoreok").addEventListener("click", confirmScore);
    act("scoreno").addEventListener("click", cancelScore);
    act("save").addEventListener("click", saveSGF);
    act("review").addEventListener("click", startReview);
    act("new").addEventListener("click", () => showSetup(true));
    q(".pr-files input").addEventListener("change", e => {
      const f = e.target.files[0]; if (!f) return;
      const rd = new FileReader(); rd.onload = () => loadSGFText(String(rd.result), f.name); rd.readAsText(f, "utf-8"); e.target.value = "";
    });
    root.querySelectorAll("[data-nav]").forEach(b => b.addEventListener("click", () => {
      if (!g) return; const n = g.moves.length, cur = view === null ? n : view;
      go({ first: 0, prev: cur - 1, next: cur + 1, last: n }[b.dataset.nav]);
    }));
  }

  window.Playroom = {
    mount(r) {
      root = r; build(); renderEngine();
      if (restore()) { showSetup(false); if (S.opp === "web" && isAiTurn()) aiMove(); else startClock(); } else showSetup(true);
      probe(); setInterval(() => { if (engine.state !== "ready") probe(); }, 15000);
    },
    // 시험용
    _state: () => ({ g, S, me, view, scoring, busy, engine, bridge }),
    _load: loadSGFText
  };
})();
