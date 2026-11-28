/* 장기 대국실 — 사람끼리, 또는 AI(브라우저 안 알파베타 네 단계 · Fairy-Stockfish 다리가 켜져 있으면 그것도).
   규칙 · 판정 · AI 는 janggi_ai.js(말 움직임은 janggi_moves.js), 판 그림은 janggi_board.js.
   상차림 고르기 · 빅장(점수 / 비김 / 금지) · 점수(초 72, 한 72 + 덤 1.5 = 73.5) · 무르기 · 기보(보기 · 저장 · 복사) · 수 추천 · 두던 판 이어 두기.
   초읽기(한 수 N초, 넘기면 기회 하나씩 써서 다 쓰면 시간패) · 되풀이 금지(같은 판이 세 번째로 나오는 수는 못 둠). */
(function () {
  "use strict";
  const AI = window.JanggiAI, NS = "http://www.w3.org/2000/svg";
  const store = {
    get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} },
    del(k) { try { localStorage.removeItem(k); } catch (e) {} }
  };
  const h = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
  const SIDE = { cho: "초", han: "한" };
  // 받침에 따라 조사 고르기: j("한", "이", "가") → "한이"
  const j = (w, a, b) => { const c = w.charCodeAt(w.length - 1) - 0xac00; return w + (c >= 0 && c < 11172 && c % 28 ? a : b); };
  const PNAME = (t, side) => ({ R: "차", C: "포", H: "마", E: "상", A: "사", K: "궁", P: side === "han" ? "병" : "졸" })[t];
  const SETS = Object.keys(AI.SETUPS);
  const DEF = { opp: "ai", level: 1, me: "cho", mySet: "마상마상", oppSet: "random", bik: "score", sound: true, byo: 0 };
  const BYO_N = 3; // 초읽기 기회
  let S = Object.assign({}, DEF, store.get("bj.janggi.settings", {}));
  let G = null;           // { hist: [{ st, m, note, cap, check }], me, opp, level, sets, end, gameId, engine }
  let sel = -1, view = null, busy = false, hint = null, gameSeq = 0;
  let root, board, ui = {};

  // ── Fairy-Stockfish 다리(있으면): docs/janggi/tools/fsf_bridge.py, 127.0.0.1:8779
  const qs = new URLSearchParams(location.search);
  const BRIDGE = qs.get("engine") || "http://127.0.0.1:8779";
  let fsf = { state: "off", message: "" };
  async function getJSON(url, opt, ms) {
    const c = new AbortController(), t = setTimeout(() => c.abort(), ms || 2000);
    try { const r = await fetch(url, Object.assign({ signal: c.signal }, opt)); const j = await r.json(); if (!r.ok) throw new Error(j.error || r.status); return j; }
    finally { clearTimeout(t); }
  }
  async function probe() {
    try { fsf = await getJSON(BRIDGE + "/status", {}, 1200); } catch (e) { fsf = { state: "off", message: "" }; }
    renderEngine();
  }
  const FSF_LEVELS = { 11: { name: "Fairy-Stockfish 약하게", skill: 0, ms: 300 }, 12: { name: "Fairy-Stockfish 보통", skill: 8, ms: 600 }, 13: { name: "Fairy-Stockfish 최강", skill: 20, ms: 1500 } };
  const levelName = l => (AI.LEVELS[l] || FSF_LEVELS[l] || {}).name || "";

  // ── AI 일꾼(웹 워커). 안 되면 화면 안에서 바로 계산
  let worker = null, wid = 0; const waits = {};
  try { worker = new Worker("janggi_ai.js"); worker.onmessage = e => { const f = waits[e.data.id]; delete waits[e.data.id]; if (f) f(e.data); }; worker.onerror = () => { worker = null; }; } catch (e) { worker = null; }
  function askAI(st, level) {
    const history = G.hist.map(x => AI.key(x.st));
    if (FSF_LEVELS[level]) {
      const L = FSF_LEVELS[level];
      const ok = AI.allowedMoves(st, G.bik, history), body = { fen: AI.toFen(st), skill: L.skill, movetime: L.ms };
      if (ok.length < AI.legalMoves(st, G.bik).length) body.searchmoves = ok.map(m => AI.toUci(st, m)); // 되풀이 금지 수는 빼고 찾게
      return getJSON(BRIDGE + "/bestmove", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }, L.ms + 15000)
        .then(j => { const m = AI.fromUci(st, j.move); if (m == null || !ok.includes(m)) throw new Error("엔진 수가 이상해요: " + j.move); return { move: m }; });
    }
    return new Promise(res => {
      if (worker) { const id = ++wid; waits[id] = res; worker.postMessage({ id, state: { B: st.B, side: st.side, bik: st.bik, passes: st.passes, ply: st.ply }, level, bik: G.bik, history }); }
      else setTimeout(() => res(AI.think(st, level, { bik: G.bik, history })), 30);
    });
  }

  // ── 소리: 나무판에 말 놓는 「딱」, 장군 · 멍군 목소리
  let audio;
  function tock(cap) {
    if (!S.sound) return;
    try {
      audio = audio || new (window.AudioContext || window.webkitAudioContext)();
      if (audio.state === "suspended") audio.resume();
      const t = audio.currentTime, len = .07;
      const buf = audio.createBuffer(1, audio.sampleRate * len, audio.sampleRate), d = buf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, 5);
      const src = audio.createBufferSource(); src.buffer = buf;
      const bp = audio.createBiquadFilter(); bp.type = "bandpass"; bp.frequency.value = cap ? 900 : 1300; bp.Q.value = 3;
      const g1 = audio.createGain(); g1.gain.value = cap ? 1.4 : 1;
      src.connect(bp).connect(g1).connect(audio.destination); src.start(t);
    } catch (e) { /* 소리 없음 */ }
  }
  function speak(text) {
    if (!S.sound || !window.speechSynthesis) return;
    try { const u = new SpeechSynthesisUtterance(text); u.lang = "ko-KR"; speechSynthesis.cancel(); speechSynthesis.speak(u); } catch (e) {}
  }

  // ── 판 상태
  const cur = () => G.hist[G.hist.length - 1];
  const keys = () => G.hist.map(x => AI.key(x.st));
  const allowed = () => AI.allowedMoves(cur().st, G.bik, keys());
  const shown = () => G.hist[view === null ? G.hist.length - 1 : view];
  const isAiTurn = () => G && G.opp === "ai" && !G.end && cur().st.side !== G.me;
  const flip = () => G && G.opp === "ai" && G.me === "han";
  const dx = i => (flip() ? 8 - (i % 9) : i % 9), dy = i => (flip() ? 9 - ((i / 9) | 0) : (i / 9) | 0);
  function say(t, cls) { ui.msg.innerHTML = t; ui.msg.className = "msg jp-msg" + (cls ? " " + cls : ""); }
  function save() { if (!G) return; store.set("bj.janggi.game", { sets: G.sets, opp: G.opp, me: G.me, level: G.level, bik: G.bik, byo: G.byo, left: G.clock && G.clock.left, moves: G.hist.slice(1).map(x => x.m), end: G.end }); }

  function newGame() {
    const rnd = () => SETS[(Math.random() * 4) | 0];
    const oppSet = S.oppSet === "random" ? rnd() : S.oppSet;
    const me = S.opp === "ai" ? S.me : "cho";
    const sets = me === "cho" ? { cho: S.mySet, han: oppSet } : { cho: oppSet, han: S.mySet };
    start({ sets, opp: S.opp, me, level: S.level, bik: S.bik, byo: S.byo, moves: [] });
    say(`${SIDE.cho} ${sets.cho} · ${SIDE.han} ${sets.han}. 초가 먼저 둡니다.` + (G.opp === "ai" ? ` 상대: ${levelName(G.level)}.` : ""));
  }
  function start(o) {
    G = { sets: o.sets, opp: o.opp, me: o.me, level: o.level, bik: o.bik || "score", byo: o.byo || 0, end: null, gameId: ++gameSeq };
    G.clock = { left: Object.assign({ cho: BYO_N, han: BYO_N }, o.left || {}), t0: 0, n: -1 };
    G.hist = [{ st: AI.newState(o.sets.cho, o.sets.han), m: null, note: "", cap: null }];
    for (const m of o.moves || []) { if (!push(m, true)) break; }
    if (o.end) G.end = o.end;
    sel = -1; view = null; hint = null; busy = false;
    showSetup(false); render(); save();
    if (isAiTurn()) aiMove();
  }
  // 한 수를 기록에 붙인다. quiet 면 소리 · 말 없이(불러오기)
  function push(m, quiet) {
    const c = cur(), legal = quiet ? AI.legalMoves(c.st, G.bik) : allowed();
    if (!legal.includes(m)) {
      if (!quiet && AI.legalMoves(c.st, G.bik).includes(m)) say("<b>되풀이 금지!</b> 그 수를 두면 같은 판이 세 번째로 나와요. 다른 수를 둬요.", "no");
      return false;
    }
    const r = AI.play(c.st, m, G.bik), check = !r.end && AI.inCheck(r.st.B, r.st.side);
    G.hist.push({ st: r.st, m, note: AI.notation(c.st.B, m, c.st.side), cap: r.cap, check, side: c.st.side, wasCheck: c.check });
    hint = null;
    if (r.end) { G.end = r.end; if (!quiet) finish(); }
    if (!quiet) {
      tock(!!r.cap);
      const who = SIDE[c.st.side];
      if (r.end) {}
      else if (check) { speak("장군"); say(`<b>장군!</b> ${j(who, "이", "가")} ${SIDE[r.st.side]} 궁을 노려요. ${j(SIDE[r.st.side], "은", "는")} 궁을 피하거나, 막거나, 노리는 말을 잡아야 해요.`, "no"); }
      else if (c.check) { speak("멍군"); say(`<b>멍군!</b> ${j(who, "이", "가")} 장군을 막았어요.`, "ok"); }
      else if (r.st.bik) say(`<b>빅장!</b> 두 궁이 마주 봐요. ${j(SIDE[r.st.side], "이", "가")} 풀지 않으면(사이에 말을 넣거나 궁을 옆으로) ${G.bik === "draw" ? "비깁니다" : "점수로 승부를 가려요"}.`, "no");
      else if (m === -1) say(`${j(who, "이", "가")} 한 수 쉬었어요.`);
      else if (r.cap) say(`${j(who, "이", "가")} ${AI.notation(c.st.B, m, c.st.side)} — ${SIDE[r.cap.side]}의 ${j(PNAME(r.cap.t, r.cap.side), "을", "를")} 잡았어요. (${AI.PTS[r.cap.t]}점)`);
      else say("");
    }
    return true;
  }
  function finish() {
    const e = G.end, w = e.winner;
    const res = w ? `${SIDE[w]} 승 — ${e.why}` : `비김 — ${e.why}`;
    let extra = "";
    if (G.opp === "ai") {
      const won = w === G.me, lost = w && w !== G.me;
      extra = won ? " 이겼어요! 🎉" : lost ? " 졌어요. 「무르기」로 돌아가 다른 수를 둬 보세요." : "";
      const log = store.get("bj.janggi.log", []);
      log.unshift({ d: new Date().toISOString().slice(0, 10), level: G.level, me: G.me, r: won ? "승" : lost ? "패" : "무", n: G.hist.length - 1 });
      store.set("bj.janggi.log", log.slice(0, 30));
      if (won) window.dispatchEvent(new CustomEvent("bj:stamp", { detail: { box: root, text: "勝" } }));
    }
    const p = AI.points(cur().st.B);
    say(`<b>${res}</b>.${extra} 점수 초 ${p.cho} · 한 ${p.han}`, w && G.opp === "ai" && w !== G.me ? "no" : "ok");
    speak(w ? SIDE[w] + " 승" : "비김");
  }

  function act(m) {
    if (!G || G.end || busy || view !== null || isAiTurn()) return;
    if (!push(m)) return;
    sel = -1; save(); render();
    if (isAiTurn()) aiMove();
  }
  function aiMove() {
    if (!isAiTurn() || busy) return;
    busy = true; render();
    const id = G.gameId, n = G.hist.length, t0 = Date.now();
    askAI(cur().st, G.level).then(r => {
      const wait = Math.max(0, 450 - (Date.now() - t0)); // 너무 빨리 두면 눈이 못 따라가요
      setTimeout(() => {
        if (!G || G.gameId !== id || G.hist.length !== n) return;
        busy = false;
        if (r.move == null) { render(); return; }
        push(r.move); save(); render();
      }, wait);
    }).catch(err => {
      if (!G || G.gameId !== id) return;
      busy = false; say("AI 가 수를 못 냈어요: " + err.message + " — 「AI 다시 두기」를 눌러 보세요.", "no"); render(); ui.retry.hidden = false;
    });
  }
  function undo() {
    if (!G || G.hist.length < 2) return;
    G.gameId = ++gameSeq; busy = false; // 생각 중이던 AI 답은 버린다
    G.end = null; view = null; sel = -1; hint = null;
    G.hist.pop();
    if (G.opp === "ai") while (G.hist.length > 1 && cur().st.side !== G.me) G.hist.pop();
    save(); say("한 수 물렀어요. 이번에는 다르게 둬 볼까요?"); render();
    if (isAiTurn()) aiMove();
  }
  function resign() {
    if (!G || G.end) return;
    const loser = G.opp === "ai" ? G.me : cur().st.side;
    G.gameId = ++gameSeq; busy = false;
    G.end = { winner: AI.other(loser), why: SIDE[loser] + " 기권" }; finish(); save(); render();
  }
  function askHint() {
    if (!G || G.end || busy || isAiTurn() || view !== null) return;
    busy = true; render(); say("할아버지가 판을 보고 계세요…");
    const id = G.gameId, n = G.hist.length;
    askAI(cur().st, 3).then(r => {
      busy = false;
      if (G.gameId !== id || G.hist.length !== n) return;
      hint = r.move; sel = r.move > 0 ? (r.move / 100) | 0 : -1;
      say(r.move === -1 ? "「이번엔 한 수 쉬어 보렴.」" : `「${AI.notation(cur().st.B, r.move, cur().st.side)} 어떠냐?」 — 노란 테두리를 보세요.`, "ok");
      render();
    });
  }

  // ── 기보 글(저장 · 복사)
  function recordText() {
    const lines = [`[장기왕 대국실] ${new Date().toISOString().slice(0, 10)}`, `[상차림] 초 ${G.sets.cho} · 한 ${G.sets.han}`,
      `[대국] ${G.opp === "ai" ? (G.me === "cho" ? "나(초) 대 " + levelName(G.level) + "(한)" : levelName(G.level) + "(초) 대 나(한)") : "사람끼리"} · 빅장 ${({ score: "점수로", draw: "비김", off: "금지" })[G.bik]}${G.byo ? ` · 초읽기 ${G.byo}초 ${BYO_N}번` : ""}`,
      `[결과] ${G.end ? (G.end.winner ? SIDE[G.end.winner] + " 승 — " + G.end.why : "비김 — " + G.end.why) : "두는 중"}`,
      `[표기] 줄(위에서 1~9, 열째 줄 0) + 칸(왼쪽에서 1~9), 초 쪽에서 본 판`, ""];
    const ms = G.hist.slice(1);
    for (let i = 0; i < ms.length; i += 2) lines.push(`${i / 2 + 1}. ${ms[i].note}${ms[i + 1] ? "  " + ms[i + 1].note : ""}`);
    lines.push("", "[수 코드] " + ms.map(x => x.m).join(","));
    return lines.join("\n");
  }
  function download() {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([recordText()], { type: "text/plain;charset=utf-8" }));
    a.download = `장기_${new Date().toISOString().slice(0, 10)}.txt`; document.body.appendChild(a); a.click(); a.remove();
    say("기보를 내려받았어요.", "ok");
  }
  function loadText(t) {
    const sets = /\[상차림\] 초 (\S+) · 한 (\S+)/.exec(t), codes = /\[수 코드\] ([-\d,]*)/.exec(t);
    if (!sets || !codes || !AI.SETUPS[sets[1]] || !AI.SETUPS[sets[2]]) { say("장기왕 기보 글이 아니에요.", "no"); return; }
    const moves = codes[1] ? codes[1].split(",").map(Number) : [];
    start({ sets: { cho: sets[1], han: sets[2] }, opp: "human", me: "cho", level: S.level, bik: /빅장 비김/.test(t) ? "draw" : /빅장 금지/.test(t) ? "off" : "score", moves });
    say(`기보를 불러왔어요(${G.hist.length - 1}수). 사람끼리 두기로 이어 둘 수 있어요.`, "ok");
  }

  // ── 그리기
  function render() {
    if (!G) return;
    const H = shown(), st = H.st, live = view === null;
    const mine = live && !G.end && !busy && !isAiTurn();
    const legal = mine ? allowed() : [];
    const banned = mine ? AI.repeatBanned(st, G.bik, keys()).filter(m => !legal.includes(m)) : [];
    const pieces = [];
    st.B.forEach((p, i) => { if (p) pieces.push({ x: dx(i), y: dy(i), t: p.t, side: p.side, id: i, sel: i === sel }); });
    const dots = [];
    if (mine && sel >= 0) legal.filter(m => m > 0 && ((m / 100) | 0) === sel).forEach(m => {
      const t = m % 100;
      dots.push({ x: dx(t), y: dy(t), cap: !!st.B[t], label: AI.sqName(t) + (st.B[t] ? " 잡기" : "로 가기"), on: () => act(m) });
    });
    const banHere = mine && sel >= 0 ? banned.filter(m => m > 0 && ((m / 100) | 0) === sel) : [];
    const movers = mine ? [...new Set(legal.filter(m => m > 0).map(m => (m / 100) | 0))] : [];
    const pick = movers.map(i => ({ id: i, label: AI.sqName(i) + " " + SIDE[st.side] + " 말 고르기", on: () => { sel = sel === i ? -1 : i; render(); } }));
    const last = H.m != null && H.m !== -1 ? H.m : null;
    board.draw({ pieces, dots, pick, moved: live && last != null && ui.lastDrawn !== G.hist.length ? { id: last % 100, from: [dx((last / 100) | 0), dy((last / 100) | 0)] } : null });
    ui.lastDrawn = G.hist.length;
    // 덧그림: 지난 수 · 장군 · 수 추천 (눌리지 않게)
    const over = document.createElementNS(NS, "g"); over.setAttribute("pointer-events", "none");
    const X = i => JBoard.X(dx(i)), Y = i => JBoard.Y(dy(i));
    if (last != null) {
      const f = (last / 100) | 0;
      over.innerHTML += `<circle cx="${X(f)}" cy="${Y(f)}" r="9" fill="none" stroke="#b8322a" stroke-width="2" stroke-dasharray="3 3"/>` +
        `<circle cx="${X(last % 100)}" cy="${Y(last % 100)}" r="25" fill="none" stroke="#b8322a" stroke-width="2.2" opacity=".75"/>`;
    }
    if (!G.end || live) {
      const k = AI.kingSq(st.B, st.side);
      if (k >= 0 && AI.inCheck(st.B, st.side)) over.innerHTML += `<circle cx="${X(k)}" cy="${Y(k)}" r="29" fill="rgba(184,50,42,.18)" stroke="#b8322a" stroke-width="3"/>`;
    }
    if (hint != null && hint > 0 && live) {
      const f = (hint / 100) | 0, t = hint % 100;
      over.innerHTML += `<circle cx="${X(f)}" cy="${Y(f)}" r="27" fill="none" stroke="#d8a21a" stroke-width="3.5"/><circle cx="${X(t)}" cy="${Y(t)}" r="12" fill="rgba(216,162,26,.6)"/>` +
        `<line x1="${X(f)}" y1="${Y(f)}" x2="${X(t)}" y2="${Y(t)}" stroke="#d8a21a" stroke-width="3" stroke-dasharray="6 5" opacity=".8"/>`;
    }
    banHere.forEach(m => { const t = m % 100; over.innerHTML += `<g stroke="#8a7a66" stroke-width="3" stroke-linecap="round" opacity=".8"><line x1="${X(t) - 8}" y1="${Y(t) - 8}" x2="${X(t) + 8}" y2="${Y(t) + 8}"/><line x1="${X(t) + 8}" y1="${Y(t) - 8}" x2="${X(t) - 8}" y2="${Y(t) + 8}"/></g>`; });
    board.svg.appendChild(over);
    board.svg.setAttribute("aria-label", `장기판 — ${G.hist.length - 1}수째, ${SIDE[st.side]} 차례` + (flip() ? " (한 쪽에서 본 판)" : ""));

    // 선수 칸
    const p = AI.points(st.B);
    ui.players.innerHTML = (flip() ? ["cho", "han"] : ["han", "cho"]).map(s => {
      const turn = !G.end && st.side === s && live;
      const who = G.opp === "ai" ? (s === G.me ? "나" : levelName(G.level)) : SIDE[s] + " 차례 사람";
      return `<div class="pr-pl jp-pl ${s}${turn ? " turn" : ""}"><i class="jp-mark ${s}">${s === "cho" ? "楚" : "漢"}</i><b>${SIDE[s]} · ${who}${turn && busy && isAiTurn() ? " · 생각 중…" : ""}</b><small>점수 ${p[s]}${s === "han" ? " (덤 1.5 포함)" : ""}${clockOn(s) ? ` · <span class="jp-clock" data-s="${s}"></span>` : ""}</small></div>`;
    }).join("");
    const n = G.hist.length - 1;
    ui.info.textContent = `초 ${G.sets.cho} · 한 ${G.sets.han} · 빅장 ${({ score: "점수로", draw: "비김", off: "금지" })[G.bik]}${G.byo ? ` · 초읽기 ${G.byo}초 ${BYO_N}번` : ""} · ${live ? n + "수" : view + "/" + n + "수 보는 중"}` + (G.end ? " · 끝" : "");
    // 단추
    const canMove = live && !G.end && !busy && !isAiTurn();
    ui.pass.disabled = !(canMove && legal.includes(-1));
    ui.pass.textContent = canMove && st.bik ? "빅장 받기(쉼)" : "한 수 쉬기";
    ui.undo.disabled = n < 1 || (G.opp === "ai" && !G.hist.slice(1).some(x => x.side === G.me));
    ui.resign.disabled = !!G.end;
    ui.hint.disabled = !canMove;
    ui.retry.hidden = !(isAiTurn() && !busy);
    ui.back.hidden = live;
    // 기보
    const ms = G.hist.slice(1);
    ui.rec.innerHTML = ms.length ? ms.map((x, i) => `${i % 2 ? "" : `<span class="jp-no">${i / 2 + 1}.</span>`}<button type="button" class="jp-mv ${x.side}${view === i + 1 ? " on" : ""}" data-v="${i + 1}">${x.note}${x.check ? "+" : ""}</button>`).join("") : `<span class="sub">아직 둔 수가 없어요.</span>`;
    const on = ui.rec.querySelector(".on") || ui.rec.lastElementChild; if (on && on.scrollIntoView && live) ui.rec.scrollTop = ui.rec.scrollHeight;
    if (banHere.length && !dots.length) say("이 말은 지금 움직이면 같은 판이 세 번째로 나와요(되풀이 금지 — 회색 ×). 다른 말을 움직여요.", "no");
    clockStart(); tickClock();
  }

  // ── 초읽기: 사람 차례마다 G.byo 초. 넘기면 기회 하나를 쓰고 다시 G.byo 초, 기회가 없으면 시간패. AI 차례 · 차림 화면에서는 안 셈
  const clockOn = s => G && G.byo > 0 && (G.opp === "human" || s === G.me);
  function clockStart() { // 새 차례가 되면(수가 늘거나 무르면) 시계를 처음부터
    const c = G.clock, n = G.hist.length;
    if (c.n !== n) { c.n = n; c.t0 = Date.now(); c.beeped = -1; }
  }
  const clockRunning = () => G && !G.end && G.byo > 0 && clockOn(cur().st.side) && !ui.game.hidden;
  function tickClock() {
    if (!G || !ui.game) return;
    const c = G.clock, side = cur().st.side;
    if (clockRunning()) {
      let rest = G.byo - (Date.now() - c.t0) / 1000;
      if (rest <= 0) {
        if (c.left[side] > 0) {
          c.left[side]--; c.t0 = Date.now(); rest = G.byo; c.beeped = -1; save();
          speak("초읽기"); say(`<b>${j(SIDE[side], "이", "가")} 시간을 넘겼어요.</b> 초읽기 기회 하나를 썼어요(남은 기회 ${c.left[side]}번).`, "no");
        } else {
          G.gameId = ++gameSeq; busy = false;
          G.end = { winner: AI.other(side), why: SIDE[side] + " 시간 초과" }; finish(); save(); render(); return;
        }
      }
      const r = Math.ceil(rest);
      if (r <= 5 && c.beeped !== r) { c.beeped = r; beep(r <= 3); }
      else if (r === 10 && c.beeped !== r) { c.beeped = r; speak("10초"); }
    }
    root.querySelectorAll(".jp-clock").forEach(el => {
      const s = el.dataset.s, run = clockRunning() && s === side;
      const r = run ? Math.max(0, Math.ceil(G.byo - (Date.now() - c.t0) / 1000)) : G.byo;
      el.textContent = `⏱ ${r}초 · 기회 ${c.left[s]}번`;
      el.className = "jp-clock" + (run ? " run" : "") + (run && r <= 10 ? " low" : "");
    });
  }
  setInterval(tickClock, 250);
  function beep(hi) {
    if (!S.sound) return;
    try {
      audio = audio || new (window.AudioContext || window.webkitAudioContext)();
      const t = audio.currentTime, o = audio.createOscillator(), g = audio.createGain();
      o.frequency.value = hi ? 1180 : 880; g.gain.setValueAtTime(.12, t); g.gain.exponentialRampToValueAtTime(.001, t + .12);
      o.connect(g).connect(audio.destination); o.start(t); o.stop(t + .13);
    } catch (e) {}
  }

  function renderEngine() {
    const ready = fsf.state === "ready";
    ui.engine.className = "pr-engine " + (ready ? "ready" : "off");
    ui.engine.innerHTML = ready ? "AI: 브라우저 안 할아버지(네 단계) + Fairy-Stockfish(janggi) 준비됨."
      : "AI: 브라우저 안 할아버지(네 단계)가 둡니다. " +
        `<details><summary>더 센 AI(Fairy-Stockfish)</summary>이 PC 에서 <code>python docs/janggi/tools/fsf_bridge.py</code> 를 켜 두면(엔진 파일은 <code>engine/fairy-stockfish</code>) 이 화면이 알아서 찾습니다.${fsf.state === "error" ? " — " + fsf.message : ""}</details>`;
    renderSetup();
  }
  function chips(label, key, opts, note) {
    const row = h("div", "pr-opt"); row.appendChild(h("span", "pr-lab", label));
    const box = h("div", "levels"); box.setAttribute("role", "group"); box.setAttribute("aria-label", label);
    opts.forEach(o => {
      const b = h("button", "chip" + (S[key] === o.v ? " on" : ""), o.t); b.type = "button";
      b.setAttribute("aria-pressed", S[key] === o.v);
      if (o.off) { b.disabled = true; b.title = o.off; }
      b.addEventListener("click", () => { S[key] = o.v; store.set("bj.janggi.settings", S); renderSetup(); });
      box.appendChild(b);
    });
    const col = h("div"); col.appendChild(box); if (note) col.appendChild(h("p", "sub jp-note", note));
    row.appendChild(col); return row;
  }
  // 상차림 그림(내 쪽 맨 아랫줄 차 · 마/상 · 사)
  const setPic = name => { const c = AI.SETUPS[name]; return `<span class="jp-set">${["車", ...c.slice(0, 2).split("").map(t => (t === "H" ? "馬" : "象")), "士", "·", "士", ...c.slice(2).split("").map(t => (t === "H" ? "馬" : "象")), "車"].map(x => `<i>${x}</i>`).join("")}</span>`; };
  const SET_TIP = { "마상마상": "양쪽이 같아 가장 흔해요.", "상마상마": "상이 바깥에, 마가 안쪽에.", "마상상마": "상 둘이 가운데로 — 궁 앞이 단단해요.", "상마마상": "마 둘이 가운데로 — 졸 앞을 빨리 도와요." };
  function renderSetup() {
    const box = ui.setup; if (!box) return;
    box.textContent = "";
    const ready = fsf.state === "ready";
    if (FSF_LEVELS[S.level] && !ready) S.level = 4;
    box.appendChild(chips("상대", "opp", [{ v: "ai", t: "할아버지(AI)" }, { v: "human", t: "사람끼리 <small>한 화면에서 번갈아</small>" }]));
    if (S.opp === "ai") {
      const opts = [1, 2, 3, 4].map(l => ({ v: l, t: `${l}단계 ${AI.LEVELS[l].name}` }));
      if (ready) Object.keys(FSF_LEVELS).forEach(l => opts.push({ v: +l, t: FSF_LEVELS[l].name.replace("Fairy-Stockfish ", "FSF ") }));
      box.appendChild(chips("AI 세기", "level", opts, AI.LEVELS[S.level] ? AI.LEVELS[S.level].say : "장기 프로그램 Fairy-Stockfish. 「약하게」는 3단계보다 조금 약하고, 「최강」은 할아버지(진심)도 이겨요."));
      box.appendChild(chips("내 편", "me", [{ v: "cho", t: "초 <small>먼저 둠 · 초록</small>" }, { v: "han", t: "한 <small>나중 · 빨강 · 덤 1.5</small>" }]));
    }
    box.appendChild(chips(S.opp === "ai" ? "내 상차림" : "초 상차림", "mySet", SETS.map(n => ({ v: n, t: n })), setPic(S.mySet) + " " + SET_TIP[S.mySet]));
    box.appendChild(chips(S.opp === "ai" ? "상대 상차림" : "한 상차림", "oppSet", [{ v: "random", t: "맡기기" }].concat(SETS.map(n => ({ v: n, t: n })))));
    box.appendChild(chips("빅장", "bik", [{ v: "score", t: "점수로 가리기" }, { v: "draw", t: "비김" }, { v: "off", t: "금지" }],
      "빅장: 두 궁이 같은 줄에서 사이에 아무것도 없이 마주 보는 것. 상대가 풀지 않으면 판이 끝나요."));
    box.appendChild(chips("초읽기", "byo", [{ v: 0, t: "없음" }, { v: 60, t: "60초" }, { v: 30, t: "30초" }, { v: 20, t: "20초" }],
      S.byo ? `한 수를 ${S.byo}초 안에 둬요. 넘기면 기회를 하나 쓰고 다시 ${S.byo}초 — 기회 ${BYO_N}번을 다 쓰고 또 넘기면 시간패예요.` + (S.opp === "ai" ? " 할아버지가 생각하는 시간은 안 세요." : "") : "시간 걱정 없이 천천히 둬요. 익숙해지면 60초부터 써 봐요."));
    box.appendChild(chips("소리", "sound", [{ v: true, t: "말 소리 · 장군 목소리" }, { v: false, t: "끄기" }]));
    box.appendChild(h("p", "sub", "되풀이 금지: 같은 판(말 자리와 차례가 모두 같음)이 세 번째로 나오게 하는 수는 둘 수 없어요. 그런 자리는 회색 ×로 보여요."));
    box.appendChild(h("p", "sub", "점수: 차 13 · 포 7 · 마 5 · 상 3 · 사 3 · 졸(병) 2 — 한 편 72점. 나중에 두는 한은 덤 1.5를 받아 73.5점. 빅장이나 200수로 끝나면 점수가 많은 쪽이 이겨요."));
    const log = store.get("bj.janggi.log", []).slice(0, 6);
    if (log.length) box.appendChild(h("p", "sub pr-log", "최근 AI 대국: " + log.map(l => `${l.d.slice(5)} ${levelName(l.level)} ${l.r}`).join(" · ")));
    const go = h("div", "row");
    const st = h("button", "btn pr-start", "대국 시작"); st.type = "button"; st.addEventListener("click", newGame); go.appendChild(st);
    if (G && !G.end) { const b = h("button", "btn", "두던 판으로"); b.type = "button"; b.addEventListener("click", () => showSetup(false)); go.appendChild(b); }
    const lab = h("label", "btn", '기보 불러오기<input type="file" accept=".txt,text/plain" hidden>');
    lab.querySelector("input").addEventListener("change", e => { const f = e.target.files[0]; if (!f) return; const rd = new FileReader(); rd.onload = () => loadText(String(rd.result)); rd.readAsText(f, "utf-8"); e.target.value = ""; });
    go.appendChild(lab);
    box.appendChild(go);
  }
  function showSetup(on) { ui.setup.hidden = !on; ui.game.hidden = on; if (G) G.clock.n = -1; if (on) renderSetup(); else render(); }

  function build() {
    root.innerHTML = `
      <h3>장기 대국실<span class="nakgwan" aria-hidden="true">將</span></h3>
      <p class="pr-engine"></p>
      <div class="pr-setup"></div>
      <div class="pr-game" hidden>
        <p class="sub pr-info"></p>
        <div class="pr-grid jp-grid">
          <div class="jboard jp-board"></div>
          <div class="pr-side">
            <div class="pr-players"></div>
            <p class="msg jp-msg" aria-live="polite"></p>
            <div class="row">
              <button class="btn" type="button" data-a="hint">수 추천</button>
              <button class="btn" type="button" data-a="pass">한 수 쉬기</button>
              <button class="btn" type="button" data-a="undo">무르기</button>
              <button class="btn" type="button" data-a="resign">기권</button>
              <button class="btn" type="button" data-a="retry" hidden>AI 다시 두기</button>
            </div>
            <h4 class="jp-h">기보 <small>수를 누르면 그때 판을 봐요</small></h4>
            <div class="jp-rec" aria-label="기보"></div>
            <div class="row">
              <button class="btn" type="button" data-a="back" hidden>지금 판으로</button>
              <button class="btn" type="button" data-a="save">기보 저장</button>
              <button class="btn" type="button" data-a="copy">기보 복사</button>
              <button class="btn" type="button" data-a="new">새 판</button>
            </div>
            <p class="sub jp-note">말을 누르면 갈 수 있는 곳에 초록 점(잡을 수 있으면 동그라미)이 나와요. 장군을 받으면 궁 둘레가 빨개져요. 「무르기」는 몇 번이든 돼요.</p>
          </div>
        </div>
      </div>`;
    const q = s => root.querySelector(s);
    ui.engine = q(".pr-engine"); ui.setup = q(".pr-setup"); ui.game = q(".pr-game"); ui.info = q(".pr-info");
    ui.players = q(".pr-players"); ui.msg = q(".jp-msg"); ui.rec = q(".jp-rec");
    ["hint", "pass", "undo", "resign", "retry", "back", "save", "copy", "new"].forEach(k => { ui[k] = q(`[data-a=${k}]`); });
    board = JBoard.create(q(".jp-board"));
    ui.hint.addEventListener("click", askHint);
    ui.pass.addEventListener("click", () => act(-1));
    ui.undo.addEventListener("click", undo);
    ui.resign.addEventListener("click", () => { if (confirm("정말 기권할까요?")) resign(); });
    ui.retry.addEventListener("click", aiMove);
    ui.back.addEventListener("click", () => { view = null; render(); });
    ui.save.addEventListener("click", download);
    ui.copy.addEventListener("click", () => { try { navigator.clipboard.writeText(recordText()).then(() => say("기보를 복사했어요.", "ok"), () => say("복사가 막혔어요. 「기보 저장」을 써 보세요.", "no")); } catch (e) { say("복사가 막혔어요.", "no"); } });
    ui.new.addEventListener("click", () => showSetup(true));
    ui.rec.addEventListener("click", e => { const b = e.target.closest("[data-v]"); if (!b) return; const v = +b.dataset.v; view = v === G.hist.length - 1 ? null : v; sel = -1; render(); });
    root.addEventListener("keydown", e => {
      if (!G || ui.game.hidden || e.target.closest("input")) return;
      const n = G.hist.length - 1, c = view === null ? n : view;
      if (e.key === "ArrowLeft" && e.altKey) { view = Math.max(0, c - 1); render(); }
      if (e.key === "ArrowRight" && e.altKey) { const v = c + 1; view = v >= n ? null : v; render(); }
    });
  }

  window.JanggiPlay = {
    mount(r) {
      root = r; build(); renderEngine();
      const saved = store.get("bj.janggi.game", null);
      if (saved && saved.sets && !saved.end && saved.moves && saved.moves.length) { start(saved); say(`두던 판을 이어 둡니다(${G.hist.length - 1}수). 새로 두려면 「새 판」.`); }
      else showSetup(true);
      probe(); setInterval(() => { if (fsf.state !== "ready") probe(); }, 20000);
    },
    // 시험용
    _state: () => ({ G, S, sel, view, busy, fsf }),
    _act: m => act(m),
    _new: o => { Object.assign(S, o || {}); newGame(); }
  };
})();
