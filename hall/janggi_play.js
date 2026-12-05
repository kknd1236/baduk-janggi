/* 장기 대국실 — 사람끼리, 또는 AI(브라우저 안 알파베타 다섯 단계 · Fairy-Stockfish 다리가 켜져 있으면 그것도).
   규칙 · 판정 · AI 는 janggi_ai.js(말 움직임은 janggi_moves.js), 판 그림은 janggi_board.js.
   상차림 고르기 · 빅장(점수 / 비김 / 금지) · 점수(초 72, 한 72 + 덤 1.5 = 73.5) · 무르기 · 기보(보기 · 저장 · 복사) · 수 추천 · 두던 판 이어 두기.
   초읽기(한 수 N초, 넘기면 기회 하나씩 써서 다 쓰면 시간패) · 되풀이 금지(같은 판이 세 번째로 나오는 수는 못 둠).
   2026-11-28 바둑 대국실과 같이: 대국 시작 · 끝 멘트와 목소리 고르기(localStorage "bj.voice" = { name, rate }, 바둑과 함께 씀),
   판 모양 · 말 모양(「bj.boardStyle」.janggi = { board, pieces }), 형세판단(Fairy-Stockfish 또는 할아버지 AI), 나가기(두던 판은 늘 저장 · 다음에 이어 둠),
   내 대국(「bj.janggi.mine」, 끝난 판을 모아 두고 엔진 해설을 붙여 기보 서고에서 봄), 엔진 설정 창(Fairy-Stockfish 안내). */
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
  // opp: "ai"(나 대 AI) · "human"(사람끼리) · "aivai"(AI 대 AI — 초 choLv · 한 hanLv, 수 사이 speed ms)
  const DEF = { opp: "ai", level: 1, me: "cho", mySet: "마상마상", oppSet: "random", bik: "score", sound: true, byo: 0, choLv: 1, hanLv: 3, speed: 2500 };
  const BYO_N = 3; // 초읽기 기회
  let S = Object.assign({}, DEF, store.get("bj.janggi.settings", {}));
  // 12-03: 3 · 4단계 사이에 새 4단계(이웃 아저씨)를 끼워 옛 4단계(할아버지 진심)는 5단계 — 저장된 옛 4 를 한 번만 5 로 옮김
  if (!store.get("bj.janggi.lv5", false)) {
    const up = v => (+v === 4 ? 5 : v);
    S.level = up(S.level); S.choLv = up(S.choLv); S.hanLv = up(S.hanLv); store.set("bj.janggi.settings", S);
    const g0 = store.get("bj.janggi.game", null);
    if (g0) { g0.level = up(g0.level); if (g0.levels) { g0.levels.cho = up(g0.levels.cho); g0.levels.han = up(g0.levels.han); } store.set("bj.janggi.game", g0); }
    store.set("bj.janggi.log", store.get("bj.janggi.log", []).map(l => Object.assign(l, { level: up(l.level) })));
    store.set("bj.janggi.lv5", true);
  }
  const SPD = v => [800, 2500, 6000].includes(+v) ? +v : !v ? 2500 : +v <= 300 ? 800 : +v <= 1000 ? 2500 : 6000; // AI 대 AI 수 사이(12-02 사용자 「2~3배 느리게」 — 옛 0.3/1/2~2.5초 → 0.8/2.5/6초)
  S.speed = SPD(S.speed);
  let G = null;           // { hist: [{ st, m, note, cap, check }], me, opp, level, sets, end, gameId, engine }
  let sel = -1, view = null, busy = false, hint = null, gameSeq = 0;
  // 수 추천 · 형세판단은 본 대국과 따로(12-05): 두는 쪽의 busy 를 쓰지 않아 AI 가 수를 못 내고 멈추는 일이 없게
  let hintBusy = false, judgeBusy = false;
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
  // 세기(12-02 사다리, 8판씩): 약하게(skill 4) 는 3단계에 6-2 · 4단계와 엇비슷 — 옛 skill 0 은 2단계와 4-4 라 올림. 보통은 4단계에 8-0, 최강은 보통에 이김. rank = 추정 급수. 12-02 헛수 없애기 뒤: 약하게 대 3단계 7-1 · 대 4단계 4-4(그대로 둠 — FSF 최강으로 잰 큰 실수 비율이 할아버지 1~3단계보다 낮음). 12-03 16판: 대 3단계 13-3 · 대 4단계 10-6 → 6급→4급(4단계는 5급으로) (이 「4단계」는 옛 번호 — 지금 5단계 할아버지)
  const FSF_LEVELS = { 11: { name: "Fairy-Stockfish 약하게", rank: "4급", skill: 4, ms: 300 }, 12: { name: "Fairy-Stockfish 보통", rank: "아마 초단", skill: 8, ms: 600 }, 13: { name: "Fairy-Stockfish 최강", rank: "프로 이상", skill: 20, ms: 1500 } };
  const levelRank = l => (AI.LEVELS[l] || FSF_LEVELS[l] || {}).rank || "";
  const levelName = l => (AI.LEVELS[l] || FSF_LEVELS[l] || {}).name || "";
  const SF = window.SabeomFace, esc = t => String(t == null ? "" : t).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  const charOf = l => (SF ? SF.janggi(l, levelName(l), levelRank(l) && "약 " + levelRank(l), (AI.LEVELS[l] || {}).say || "장기 프로그램 Fairy-Stockfish.") : null);
  // 수련장에서 고른 사범의 판(나 대 AI · 같은 단계)이면 그 사범 얼굴 · 이름
  const sbChar = l => { const ch = charOf(l), SB = window.Sabeom; return SB && SB.pick && G && G.opp === "ai" ? SB.dress(ch, SB.pick({ vsAI: true, level: l })) : ch; };

  // ── AI 일꾼(웹 워커). 안 되면 화면 안에서 바로 계산
  let worker = null, wid = 0; const waits = {};
  try { worker = new Worker("janggi_ai.js?v=5"); worker.onmessage = e => { const f = waits[e.data.id]; delete waits[e.data.id]; if (f) f(e.data); }; worker.onerror = () => { worker = null; }; } catch (e) { worker = null; }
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

  // ── 바둑과 함께 쓰는 설정: 목소리(bj.voice) · 판 모양(bj.boardStyle 의 janggi 칸)
  const jget = (k, d) => { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v) || d; } catch (e) { return d; } };
  const STYLE_DEF = { board: "light", pieces: "octagon" };
  const getStyle = () => Object.assign({}, STYLE_DEF, (jget("bj.boardStyle", {}).janggi) || {});
  function setStyle(st) { const all = jget("bj.boardStyle", {}); all.janggi = st; store.set("bj.boardStyle", all); if (board) { board.setStyle(look3d(st)); if (G) render(); } }
  const look3d = st => window.Board25D ? Board25D.style(st) : st; // 입체 보기(board25d.js)
  const getVoice = () => Object.assign({ name: "", rate: 1 }, jget("bj.voice", {}));
  // 목소리 이름으로 여자 · 남자를 짐작(브라우저가 알려 주지 않아서) — 모르면 표시 안 함
  const FEMALE = /heami|sunhi|sun-hi|yuna|sora|jimin|seoyeon|seo-yeon|female|여성|google 한국의|nara|hyeryun/i, MALE = /injoon|in-joon|hyunsu|bongjin|gookmin|minsu|jungsoo|male|남성/i;
  const koVoices = () => { try { return speechSynthesis.getVoices().filter(v => /^ko/i.test(v.lang)); } catch (e) { return []; } };
  const voiceLabel = v => v.name.replace(/^Microsoft\s+|\s+Online.*$|\s*-\s*Korean.*$/g, "") + (MALE.test(v.name) ? " (남)" : FEMALE.test(v.name) ? " (여)" : "");

  // ── 소리: 나무판에 말 놓는 「딱」, 장군 · 멍군 목소리
  let audio;
  function sfx(name, o) { return !!(S.sound && window.Sfx && Sfx.play(name, o)); }
  // t: 움직인 말(P 졸·병 / A 사는 작은 말), check: 장군
  function tock(cap, t, check) {
    if (!S.sound) return;
    if (check) sfx("check", { delay: .22 });
    if (sfx(cap ? "piece-capture" : t === "P" || t === "A" ? "piece-small" : "piece")) return; // 녹음, 못 쓰면 아래 합성음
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
  const vbyo = (...a) => !S.sound || !!(window.Voice && Voice.byo(...a)); // 녹음 목소리(voice.js)가 맡으면 true
  function speak(text) {
    if (!S.sound || !window.speechSynthesis) return;
    try {
      const u = new SpeechSynthesisUtterance(text), V = getVoice(), v = V.name && koVoices().find(x => x.name === V.name);
      u.lang = v ? v.lang : "ko-KR"; if (v) u.voice = v; u.rate = +V.rate || 1;
      speechSynthesis.cancel(); speechSynthesis.speak(u);
    } catch (e) {}
  }

  // ── 판 상태
  const cur = () => G.hist[G.hist.length - 1];
  const keys = () => G.hist.map(x => AI.key(x.st));
  const allowed = () => AI.allowedMoves(cur().st, G.bik, keys());
  const shown = () => G.hist[view === null ? G.hist.length - 1 : view];
  const AVA = () => G && G.opp === "aivai";
  const isAiTurn = () => G && !G.end && (G.opp === "aivai" || (G.opp === "ai" && cur().st.side !== G.me));
  const aiLevel = side => (AVA() ? G.levels[side] : G.level);
  const sideName = s => `${SIDE[s]} ${levelName(G.levels[s])}`;
  const flip = () => G && G.opp === "ai" && G.me === "han";
  const dx = i => (flip() ? 8 - (i % 9) : i % 9), dy = i => (flip() ? 9 - ((i / 9) | 0) : (i / 9) | 0);
  function say(t, cls) { ui.msg.innerHTML = t; ui.msg.title = ui.msg.textContent; ui.msg.className = "msg jp-msg" + (cls ? " " + cls : ""); }
  function save() { if (!G) return; store.set("bj.janggi.game", { uid: G.uid, sets: G.sets, opp: G.opp, me: G.me, level: G.level, levels: G.levels, speed: G.speed, bik: G.bik, byo: G.byo, left: G.clock && G.clock.left, moves: G.hist.slice(1).map(x => x.m), end: G.end, mineId: G.mineId }); }

  function newGame() {
    const rnd = () => SETS[(Math.random() * 4) | 0];
    const oppSet = S.oppSet === "random" ? rnd() : S.oppSet;
    const me = S.opp === "ai" ? S.me : "cho";
    const sets = me === "cho" ? { cho: S.mySet, han: oppSet } : { cho: oppSet, han: S.mySet };
    const ava = S.opp === "aivai", eff = l => (FSF_LEVELS[l] && fsf.state !== "ready" ? 5 : l);
    start({ sets, opp: S.opp, me, level: S.level, levels: ava ? { cho: eff(S.choLv), han: eff(S.hanLv) } : null, speed: S.speed, bik: S.bik, byo: ava ? 0 : S.byo, moves: [] });
    say(`${SIDE.cho} ${sets.cho} · ${SIDE.han} ${sets.han}. 초 먼저` + (G.opp === "ai" ? ` 상대: ${levelName(G.level)}.` : ava ? ` ${sideName("cho")} 대 ${sideName("han")} — 지켜보세요.` : ""));
    sfx("janggi-start");
    if (!(S.sound && window.Voice && Voice.on() && Voice.start())) speak(G.opp === "ai" ? `대국을 시작합니다. ${G.me === "cho" ? "초를 잡으셨으니 먼저 두세요" : "한을 잡으셨어요. 할아버지가 먼저 둡니다"}. 잘 부탁합니다.`
      : ava ? `대국을 시작합니다. 초 ${levelName(G.levels.cho)}, 한 ${levelName(G.levels.han)}. 초 먼저` : "대국을 시작합니다. 초가 먼저 둡니다.");
  }
  function start(o) {
    G = { uid: o.uid || "j" + Date.now().toString(36), sets: o.sets, opp: o.opp, me: o.me, level: o.level, bik: o.bik || "score", byo: o.byo || 0, end: null, gameId: ++gameSeq };
    if (o.mineId) G.mineId = o.mineId; // 나갔다 와도 「내 대국」의 같은 칸에 이어 저장
    if (o.opp === "aivai") { G.levels = Object.assign({ cho: 1, han: 3 }, o.levels || {}); G.speed = SPD(o.speed); G.paused = false; G.byo = 0; }
    G.clock = { left: Object.assign({ cho: BYO_N, han: BYO_N }, o.left || {}), t0: 0, n: -1 };
    G.hist = [{ st: AI.newState(o.sets.cho, o.sets.han), m: null, note: "", cap: null }];
    for (const m of o.moves || []) { if (!push(m, true)) break; }
    if (o.end) G.end = o.end;
    sel = -1; view = null; hint = null; busy = false; hintBusy = judgeBusy = false; judgeShow("");
    ui.lastDrawn = G.hist.length; // 이어 두기 · 불러오기는 움직임 없이
    showSetup(false); render(); save();
    if (!(o.moves || []).length) window.dispatchEvent(new CustomEvent("bj:gamestart", { detail: { game: "janggi" } }));
    if (isAiTurn()) aiMove();
  }
  // 한 수를 기록에 붙인다. quiet 면 소리 · 말 없이(불러오기)
  function push(m, quiet) {
    const c = cur(), legal = quiet ? AI.legalMoves(c.st, G.bik) : allowed();
    if (!legal.includes(m)) {
      if (!quiet && AI.legalMoves(c.st, G.bik).includes(m)) say("<b>되풀이 금지!</b> 같은 판 세 번째 — 다른 수로", "no");
      return false;
    }
    const r = AI.play(c.st, m, G.bik), check = !r.end && AI.inCheck(r.st.B, r.st.side);
    G.hist.push({ st: r.st, m, note: AI.notation(c.st.B, m, c.st.side), cap: r.cap, check, side: c.st.side, wasCheck: c.check });
    hint = null;
    if (r.end) { G.end = r.end; if (!quiet) finish(); }
    if (!quiet) {
      const t = m > 0 ? c.st.B[(m / 100) | 0].t : "";
      if (window.BJMotion) { // 「탁」은 말이 내려앉는 순간에
        BJMotion.fast = AVA() && G.speed <= 400;
        BJMotion.sound(() => tock(!!r.cap, t, check), m > 0 ? BJMotion.janggi(t).land : 0);
      } else tock(!!r.cap, t, check);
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
    sfx("game-end", { delay: .4 });
    let extra = "";
    if (AVA()) extra = w ? ` ${j(levelName(G.levels[w]), "이", "가")} 이겼어요. 「엔진 해설」로 승부처를 볼 수 있어요.` : " 「엔진 해설」로 승부처를 볼 수 있어요.";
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
    const why = e.why.replace(/\s*—\s*/g, ", ");
    const endTalk = () => speak((w ? `${SIDE[w]} 승. ${why}입니다.` : `비겼습니다. ${why}.`) + (AVA() ? (w ? ` ${levelName(G.levels[w])} 승리입니다.` : "") : G.opp === "ai" ? (w === G.me ? " 잘 두셨습니다." : w ? " 수고하셨습니다. 복기해 볼까요?" : " 수고하셨습니다.") : " 수고하셨습니다."));
    if (window.Voice) Voice.after(endTalk); else endTalk();
    saveMine();
    // 수련장 · AI 사범(sabeom.js)에게: 판이 끝났음 — 「오늘 배울 것」을 고른다
    window.dispatchEvent(new CustomEvent("bj:gameover", { detail: { game: "janggi", vsAI: G.opp === "ai", level: G.level, me: G.me, end: e, hist: G.hist.map(x => ({ cap: x.cap, check: x.check, side: x.side })) } }));
  }

  function act(m) {
    if (!G || G.end || busy || view !== null || isAiTurn()) return;
    if (!push(m)) return;
    sel = -1; save(); render();
    if (isAiTurn()) aiMove();
  }
  // AI 대 AI: 수마다 그 편 단계로 묻고, 두고 나면 곧바로 다음 편을 부른다(수 사이는 G.speed 만큼 — 생각한 시간 포함). 멈춤이면 부르지 않음
  function aiMove() {
    if (!isAiTurn() || busy || (AVA() && G.paused)) return;
    busy = true; render();
    const id = G.gameId, n = G.hist.length, t0 = Date.now();
    askAI(cur().st, aiLevel(cur().st.side)).then(r => {
      const wait = Math.max(0, (AVA() ? G.speed : 450) - (Date.now() - t0)); // 너무 빨리 두면 눈이 못 따라가요
      setTimeout(() => {
        if (!G || G.gameId !== id || G.hist.length !== n) return;
        busy = false;
        if (AVA() && G.paused) { render(); return; } // 멈춘 사이에 온 답은 버리고, 이어 두기에서 다시 묻는다
        if (r.move == null) { render(); return; }
        push(r.move); save(); render();
        if (AVA()) aiMove();
      }, wait);
    }).catch(err => {
      if (!G || G.gameId !== id) return;
      busy = false; say("AI 가 수를 못 냄: " + err.message + " — 「AI 다시 두기」를 눌러 보세요.", "no"); render(); ui.retry.hidden = false;
    });
  }
  function undo() {
    if (!G || G.hist.length < 2) return;
    G.gameId = ++gameSeq; busy = false; // 생각 중이던 AI 답은 버린다
    G.end = null; view = null; sel = -1; hint = null;
    G.hist.pop();
    if (G.opp === "ai") while (G.hist.length > 1 && cur().st.side !== G.me) G.hist.pop();
    ui.lastDrawn = G.hist.length; // 무른 판은 움직임 없이
    save(); say("한 수 무름"); render();
    if (isAiTurn()) aiMove();
  }
  function resign() {
    if (!G || G.end) return;
    if (AVA()) return;
    const loser = G.opp === "ai" ? G.me : cur().st.side;
    G.gameId = ++gameSeq; busy = false;
    G.end = { winner: AI.other(loser), why: SIDE[loser] + " 기권" }; finish(); save(); render();
  }
  function askHint() {
    if (!G || G.end || busy || isAiTurn() || view !== null || hintBusy) return;
    hintBusy = true; say("할아버지가 판 보는 중…");
    const id = G.gameId, n = G.hist.length;
    askAI(cur().st, 3).then(r => {
      if (!G || G.gameId !== id || G.hist.length !== n) return; // 그 사이 수를 두었으면 버림
      hint = r.move; sel = r.move > 0 ? (r.move / 100) | 0 : -1;
      say(r.move === -1 ? "「이번엔 한 수 쉬어 보렴.」" : `「${AI.notation(cur().st.B, r.move, cur().st.side)} 어떠냐?」 — 노란 테두리를 보세요.`, "ok");
      render();
    }).catch(e => { if (G && G.gameId === id) say("수 추천 못 함: " + (e.message || e), "no"); })
      .finally(() => { hintBusy = false; });
  }

  // ── 형세판단: Fairy-Stockfish 다리가 있으면 그 점수, 없으면 할아버지 AI(3단계)로 읽은 점수 — 초 % 와 유리한 쪽
  // 결과는 안내 줄이 아니라 따로 둔 형세 줄(ui.judgeLine)에 — AI 대 AI 에서 다음 수의 안내에 곧바로 지워지지 않게
  function judgeShow(t) { if (!ui.judgeLine) return; ui.judgeLine.innerHTML = t; ui.judgeLine.hidden = !t; }
  function judge() {
    if (!G || judgeBusy) return;
    const st = shown().st, id = G.gameId, n = view === null ? G.hist.length - 1 : view;
    judgeBusy = true; judgeShow("판 읽는 중…");
    const fin = (pct, src, extra) => {
      judgeBusy = false; if (!G || G.gameId !== id) { judgeShow(""); return; }
      const P = AI.points(st.B), d = Math.abs(pct - 50), lead = pct >= 50 ? "초" : "한";
      const word = d < 5 ? "비슷해요" : d < 15 ? `${j(lead, "이", "가")} 조금 유리해요` : d < 30 ? `${j(lead, "이", "가")} 유리해요` : `${j(lead, "이", "가")} 크게 유리해요`;
      judgeShow(`<b>형세(${n}수째 판): ${word}</b> — 초 ${Math.round(pct)}% · 한 ${Math.round(100 - pct)}% (${src}${extra ? " · " + extra : ""}). 남은 말 점수 초 ${P.cho} · 한 ${P.han}(덤 포함).`);
      speak(word);
    };
    if (fsf.state === "ready") {
      getJSON(BRIDGE + "/analyse", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ fen: AI.toFen(st), movetime: 800 }) }, 8000).then(a => {
        const p = a.mate != null ? (a.mate > 0 ? 100 : 0) : AI.toPct(a.cp), pct = st.side === "cho" ? p : 100 - p;
        const bm = AI.fromUci(st, a.move);
        fin(pct, "Fairy-Stockfish", (a.mate != null ? `${Math.abs(a.mate)}수 안 외통 수가 보임` : `점수 ${(a.cp / 100 * (st.side === "cho" ? 1 : -1)).toFixed(1)}`) + (bm != null && AI.legalMoves(st, G.bik).includes(bm) ? ` · 권하는 수 ${AI.notation(st.B, bm, st.side)}` : ""));
      }).catch(() => thinkJudge());
    } else thinkJudge();
    function thinkJudge() {
      askAI(st, 3).then(r => { const p = AI.toPct(r.score || 0), pct = st.side === "cho" ? p : 100 - p; fin(pct, "할아버지 AI 3단계", r.move != null && r.move !== -1 ? `권하는 수 ${AI.notation(st.B, r.move, st.side)}` : ""); })
        .catch(() => { judgeBusy = false; judgeShow("형세 못 읽음"); });
    }
  }

  // ── 내 대국: 끝난 판(또는 「내 대국에 저장」)을 모아 둔다 — localStorage "bj.janggi.mine" = [{ id, d, title, sets, moves, me, opp, level, bik, result, wr?, best?, notes? }], 30판까지
  const MINE_KEY = "bj.janggi.mine";
  function gameTitle() { return AVA() ? `${sideName("cho")} 대 ${sideName("han")}` : G.opp === "ai" ? `나(${SIDE[G.me]}) 대 ${levelName(G.level)}` : "사람끼리"; }
  // 멈춤 · 이어 두기(AI 대 AI)
  function togglePause() {
    if (!AVA() || G.end) return;
    G.paused = !G.paused;
    if (G.paused) { G.gameId = ++gameSeq; busy = false; say("멈춤 — 형세판단 · 엔진 해설 · 기보 보기, 「이어 두기」로 다시", "ok"); render(); }
    else { view = null; say("이어 둠"); render(); aiMove(); }
  }
  function saveMine(quiet) {
    if (!G || G.hist.length < 2) return null;
    const list = store.get(MINE_KEY, []);
    const moves = G.hist.slice(1).map(x => x.m);
    const old = G.mineId && list.find(x => x.id === G.mineId);
    const item = Object.assign(old || { id: "my" + Date.now().toString(36) }, {
      d: new Date().toISOString().slice(0, 10), title: gameTitle(), sets: G.sets, moves, me: G.me, opp: G.opp, level: G.level, bik: G.bik,
      result: G.end ? (G.end.winner ? SIDE[G.end.winner] + " 승 — " + G.end.why : "비김 — " + G.end.why) : "두는 중(" + moves.length + "수)"
    });
    if (old && old.moves && old.moves.length !== moves.length) { delete item.wr; delete item.best; delete item.notes; }
    G.mineId = item.id;
    store.set(MINE_KEY, [item].concat(list.filter(x => x.id !== item.id)).slice(0, 30));
    if (!quiet && G.end) {} // finish 에서 부르면 조용히
    return item;
  }
  // 엔진 해설: 수마다 형세를 읽어 그래프 · 승부처를 붙이고 기보 서고에서 연다
  async function review() {
    if (!G || busy || G.hist.length < 3) { say("해설은 두 수 넘게 둔 뒤에", "no"); return; }
    const item = saveMine(true), id = G.gameId, useF = fsf.state === "ready";
    busy = true; render();
    const states = G.hist.map(x => x.st), wr = [], best = [];
    try {
      for (let i = 0; i < states.length; i++) {
        if (!G || G.gameId !== id) return;
        say(`${useF ? "Fairy-Stockfish" : "할아버지 AI"}가 판을 하나씩 읽는 중… ${i}/${states.length - 1}`);
        const st = states[i];
        if (i === states.length - 1 && G.end) { wr.push(G.end.winner === "cho" ? 100 : G.end.winner === "han" ? 0 : 50); best.push(null); break; }
        let p, bm;
        if (useF) {
          const a = await getJSON(BRIDGE + "/analyse", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ fen: AI.toFen(st), movetime: 250 }) }, 8000);
          p = a.mate != null ? (a.mate > 0 ? 100 : 0) : AI.toPct(a.cp); bm = AI.fromUci(st, a.move);
        } else { const r = await askAI(st, 2); p = AI.toPct(r.score || 0); bm = r.move; }
        wr.push(st.side === "cho" ? p : Math.round((100 - p) * 10) / 10);
        best.push(bm != null && AI.legalMoves(st, G.bik).includes(bm) ? AI.notation(st.B, bm, st.side) : null);
      }
    } catch (e) { busy = false; say("해설 실패: " + e.message, "no"); render(); return; }
    const moves = item.moves, notes = AI.turningPoints(moves, wr, best, states, useF ? "Fairy-Stockfish" : "할아버지 AI");
    notes[1] = notes[1] || `첫 수 ${AI.notation(states[0].B, moves[0], "cho")}. 초 ${G.sets.cho} · 한 ${G.sets.han}.`;
    notes[moves.length] = notes[moves.length] || `마지막 수 — ${item.result}.`;
    const list = store.get(MINE_KEY, []), it = list.find(x => x.id === item.id);
    if (it) { Object.assign(it, { wr, best, notes, engine: useF ? "Fairy-Stockfish" : "할아버지 AI(2단계)" }); store.set(MINE_KEY, list); }
    busy = false; render();
    announceLoss(moves, wr, best, states);
    say(`해설을 붙였어요(승부처 ${Object.keys(notes).length - 2}곳). <a href="janggi_library.html#${item.id}">기보 서고에서 보기 →</a>`, "ok");
  }

  // 해설이 끝나면 사범(sabeom.js)에게 내 가장 큰 손해 수 하나를 — 「오늘 배울 것」에 더한다(바둑 announceReview 와 같은 뜻)
  function announceLoss(moves, wr, best, states) {
    if (!G || G.opp !== "ai" || !G.end) return;
    let big = null;
    for (let k = 0; k < moves.length && k + 1 < wr.length; k++) {
      const st = states[k]; if (st.side !== G.me) continue;
      const d = st.side === "cho" ? wr[k] - wr[k + 1] : wr[k + 1] - wr[k], at = AI.notation(st.B, moves[k], st.side);
      if (best[k] && best[k] === at) continue; // 엔진과 같은 수는 실수 아님
      if (d > 8 && (!big || d > big.d)) big = { k, d, at, best: best[k] || "" };
    }
    if (big) window.dispatchEvent(new CustomEvent("bj:review", { detail: { game: "janggi", n: big.k + 1, at: big.at, best: big.best, pct: Math.round(big.d) } }));
  }

  // ── 기보 글(저장 · 복사)
  function recordText() {
    const lines = [`[장기왕 대국실] ${new Date().toISOString().slice(0, 10)}`, `[상차림] 초 ${G.sets.cho} · 한 ${G.sets.han}`,
      `[대국] ${AVA() ? `AI 대 AI — ${levelName(G.levels.cho)}(초) 대 ${levelName(G.levels.han)}(한)` : G.opp === "ai" ? (G.me === "cho" ? "나(초) 대 " + levelName(G.level) + "(한)" : levelName(G.level) + "(초) 대 나(한)") : "사람끼리"} · 빅장 ${({ score: "점수로", draw: "비김", off: "금지" })[G.bik]}${G.byo ? ` · 초읽기 ${G.byo}초 ${BYO_N}번` : ""}`,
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
    say("기보 저장함", "ok");
  }
  function loadText(t) {
    const sets = /\[상차림\] 초 (\S+) · 한 (\S+)/.exec(t), codes = /\[수 코드\] ([-\d,]*)/.exec(t);
    if (!sets || !codes || !AI.SETUPS[sets[1]] || !AI.SETUPS[sets[2]]) { say("장기왕 기보 아님", "no"); return; }
    const moves = codes[1] ? codes[1].split(",").map(Number) : [];
    start({ sets: { cho: sets[1], han: sets[2] }, opp: "human", me: "cho", level: S.level, bik: /빅장 비김/.test(t) ? "draw" : /빅장 금지/.test(t) ? "off" : "score", moves });
    say(`기보 불러옴(${G.hist.length - 1}수) — 사람끼리로 이어 둠`, "ok");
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
    if (window.BJMotion) BJMotion.fast = AVA() && G.speed <= 400;
    const ck = AI.inCheck(st.B, st.side) ? AI.kingSq(st.B, st.side) : -1;
    board.draw({ pieces, dots, pick, check: ck >= 0 ? ck : null, moved: live && last != null && ui.lastDrawn !== G.hist.length ? { id: last % 100, from: [dx((last / 100) | 0), dy((last / 100) | 0)] } : null });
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
    board.svg.appendChild(over); board.after(over);
    if (window.Board25D) Board25D.fit(board.svg);
    board.svg.setAttribute("aria-label", `장기판 — ${G.hist.length - 1}수째, ${SIDE[st.side]} 차례` + (flip() ? " (한 쪽에서 본 판)" : ""));

    // 선수 칸
    const p = AI.points(st.B);
    ui.players.innerHTML = (flip() ? ["cho", "han"] : ["han", "cho"]).map(s => {
      const turn = !G.end && st.side === s && live;
      const who = AVA() ? levelName(G.levels[s]) : G.opp === "ai" ? (s === G.me ? "나" : levelName(G.level)) : SIDE[s] + " 차례 사람";
      const lvl = AVA() ? G.levels[s] : G.opp === "ai" && s !== G.me ? G.level : null, ch = lvl != null ? sbChar(lvl) : null;   // AI 사범 얼굴(sabeom_face.js, 12-02)
      const mark = `<i class="jp-mark ${s}">${s === "cho" ? "楚" : "漢"}</i>`;
      return `<div class="pr-pl jp-pl ${s}${ch ? " sf-on" : ""}${turn ? " turn" : ""}"${ch ? ` title="${esc(SF.tip(ch))}"` : ""}>${ch ? SF.face(ch, mark) : mark}<b>${SIDE[s]} · ${ch ? esc(ch.name) : who}${turn && busy && isAiTurn() ? " · 생각 중…" : ""}</b><small>점수 ${p[s]}${s === "han" ? " (덤 1.5 포함)" : ""}${clockOn(s) ? ` · <span class="jp-clock" data-s="${s}"></span>` : ""}</small></div>`;
    }).join("");
    const n = G.hist.length - 1;
    ui.info.textContent = (AVA() ? `AI 대 AI · 수 사이 ${G.speed / 1000}초${G.paused && !G.end ? " · 멈춤" : ""} · ` : "") + `초 ${G.sets.cho} · 한 ${G.sets.han} · 빅장 ${({ score: "점수로", draw: "비김", off: "금지" })[G.bik]}${G.byo ? ` · 초읽기 ${G.byo}초 ${BYO_N}번` : ""} · ${live ? n + "수" : view + "/" + n + "수 보는 중"}` + (G.end ? " · 끝" : "");
    // 단추
    const canMove = live && !G.end && !busy && !isAiTurn();
    // AI 가 생각할 때마다 단추를 잠갔다 풀면 수마다 깜빡여서(12-02) 판이 살아 있으면 켜 두고, 누르면 처리 함수가 막음
    ui.pass.disabled = !(live && !G.end);
    ui.pass.textContent = canMove && st.bik ? "빅장 받기(쉼)" : "한 수 쉬기";
    ui.undo.disabled = n < 1 || (G.opp === "ai" && !G.hist.slice(1).some(x => x.side === G.me));
    ui.resign.disabled = !!G.end;
    ui.hint.disabled = !(live && !G.end);
    ui.judge.disabled = false;
    ui.review.disabled = G.hist.length < 3;
    ui.retry.hidden = !(isAiTurn() && !busy && !(AVA() && G.paused));
    ui.back.hidden = live;
    // AI 대 AI: 사람용 단추(수 추천 · 쉬기 · 무르기 · 기권)는 숨기고 멈춤 · 이어 두기를 보임. 엔진 해설은 멈췄거나 끝났을 때, 형세판단은 언제나
    const ava = AVA();
    [ui.hint, ui.pass, ui.undo, ui.resign].forEach(b => { b.hidden = ava; });
    ui.pause.hidden = !ava || !!G.end;
    if (ava) {
      ui.pause.textContent = G.paused ? "▶ 이어 두기" : "⏸ 멈춤";
      ui.pause.disabled = G.paused && busy;
      if (!G.end && !G.paused) ui.review.disabled = true; // 형세판단은 두는 중에도(대국과 따로 읽음)
      ui.speedBox.hidden = !!G.end;
      ui.speedBox.querySelectorAll("button").forEach(b => { const on = +b.dataset.ms === G.speed; b.classList.toggle("on", on); b.setAttribute("aria-pressed", on); });
    } else ui.speedBox.hidden = true;
    // 기보
    const ms = G.hist.slice(1);
    ui.rec.innerHTML = ms.length ? ms.map((x, i) => `${i % 2 ? "" : `<span class="jp-no">${i / 2 + 1}.</span>`}<button type="button" class="jp-mv ${x.side}${view === i + 1 ? " on" : ""}" data-v="${i + 1}">${x.note}${x.check ? "+" : ""}</button>`).join("") : `<span class="sub">아직 둔 수가 없어요.</span>`;
    const on = ui.rec.querySelector(".on") || ui.rec.lastElementChild; if (on && on.scrollIntoView && live) ui.rec.scrollTop = ui.rec.scrollHeight;
    if (banHere.length && !dots.length) say("되풀이 금지(회색 ×) — 다른 말로", "no");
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
          if (!vbyo("period", c.left[side] + 1, G.byo)) speak("초읽기"); say(`<b>${j(SIDE[side], "이", "가")} 시간을 넘겼어요.</b> 초읽기 기회 하나를 썼어요(남은 기회 ${c.left[side]}번).`, "no");
        } else {
          G.gameId = ++gameSeq; busy = false; vbyo("loss");
          G.end = { winner: AI.other(side), why: SIDE[side] + " 시간 초과" }; finish(); save(); render(); return;
        }
      }
      const r = Math.ceil(rest);
      if (r <= 5 && c.beeped !== r) { c.beeped = r; if (getVoice().count === false) beep(r <= 3); else if (!vbyo("count", r)) speak(["", "하나", "둘", "셋", "넷", "다섯"][r]); }
      else if ((r === 10 || r === 20 || r === 30) && r < G.byo && c.beeped !== r) { c.beeped = r; if (getVoice().count !== false && !vbyo("left", r)) speak(r + "초"); }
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
    if (sfx(hi ? "tick-last" : "tick")) return;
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
    ui.engine.innerHTML = (ready ? `AI: 브라우저 안 할아버지(다섯 단계) + <b>Fairy-Stockfish 준비됨</b>${fsf.version ? " (" + fsf.version + ")" : ""}.`
      : `AI: 브라우저 안 할아버지(다섯 단계)가 둡니다. Fairy-Stockfish: ${fsf.state === "error" ? "다리는 켜졌지만 엔진을 못 찾음 — " + fsf.message : "못 찾음(다리가 꺼져 있음)"}.`) +
      `<details class="jp-eng"><summary>엔진 설정 · Fairy-Stockfish 안내</summary>
        <p><b>무엇인가요?</b> Fairy-Stockfish 는 체스 프로그램 Stockfish 를 바탕으로 장기 · 상기 · 쇼기 같은 여러 장기류를 두게 만든 무료 프로그램(GPL-3.0)이에요. 장기(janggi)도 아주 세게 둬요. 이 대국실에서는 「FSF 약하게 · 보통 · 최강」 상대, 「형세판단」, 「엔진 해설」에 써요.</p>
        <p><b>어디서 받나요?</b> 공식 GitHub 릴리스 <a href="https://github.com/fairy-stockfish/Fairy-Stockfish/releases" target="_blank" rel="noopener">github.com/fairy-stockfish/Fairy-Stockfish/releases</a> 에서 <b>largeboard</b> 가 이름에 든 파일을 받아요(장기판이 9×10 이라 꼭 largeboard). 이 집에서 쓰는 것: <code>fairy-stockfish-largeboard_x86-64-bmi2.exe</code>(fairy_sf_14, 약 1.9MB). 오래된 PC 는 <code>…largeboard_x86-64.exe</code>.</p>
        <p><b>어느 폴더에?</b> 저장소 맨 위의 <code>engine/fairy-stockfish/</code> 폴더에 그대로 둬요(이름은 바꾸지 않아도 돼요 — <code>fairy-stockfish</code> 로 시작하고 <code>largeboard</code> 가 든 파일을 찾아요). 엔진 파일은 저장소에 넣지 않아요.</p>
        <p><b>다리 켜기</b> — 브라우저는 프로그램을 바로 못 부르니 작은 다리를 켜 둬요. 저장소 맨 위에서 <code>python docs/janggi/tools/fsf_bridge.py</code> → <code>127.0.0.1:8779</code> 에서 기다려요. 다른 주소면 이 페이지 주소 뒤에 <code>?engine=http://127.0.0.1:포트</code>. PC 를 다시 켜면 다리도 다시 켜야 해요. 자세한 것은 <code>docs/janggi/tools/README.md</code>.</p>
        <p>지금 찾는 주소: <code>${BRIDGE}</code> · 상태: ${ready ? "준비됨" : fsf.state === "error" ? "엔진 없음" : "꺼짐"} <button class="btn" type="button" data-a="probe" style="padding:1px 8px;font-size:12px">다시 찾기</button></p>
      </details>`;
    const pb = ui.engine.querySelector("[data-a=probe]"); if (pb) pb.addEventListener("click", () => { pb.textContent = "찾는 중…"; probe(); });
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
    // 다리가 꺼져 있으면 FSF 고른 것을 화면에서만 5단계(할아버지)로(저장값은 그대로 — 다리를 켜면 다시 FSF)
    const lv = k => (FSF_LEVELS[S[k]] && !ready ? 5 : S[k]);
    const fm = l => (SF ? SF.mini(charOf(l)) : "");
    const lvOpts = () => { const o = [1, 2, 3, 4, 5].map(l => ({ v: l, t: `${fm(l)}${l}단계 ${AI.LEVELS[l].name} <small>약 ${levelRank(l)}</small>` })); if (ready) Object.keys(FSF_LEVELS).forEach(l => o.push({ v: +l, t: `${fm(+l)}${FSF_LEVELS[l].name.replace("Fairy-Stockfish ", "FSF ")} <small>약 ${levelRank(l)}</small>` })); return o; };
    const RANK_NOTE = " 급수는 AI 끼리 둔 결과로 미루어 본 짐작(추정)이에요.";
    const lvSay = l => (AI.LEVELS[l] ? AI.LEVELS[l].say : "장기 프로그램 Fairy-Stockfish. 「약하게」는 할아버지(진심)와 비슷하거나 조금 세요. 「보통」부터는 할아버지(진심)도 이겨요.") + RANK_NOTE;
    if (FSF_LEVELS[S.level] && !ready) S.level = 5;
    box.appendChild(chips("상대", "opp", [{ v: "ai", t: "할아버지(AI)" }, { v: "human", t: "사람끼리 <small>한 화면에서 번갈아</small>" }, { v: "aivai", t: "AI 대 AI <small>구경하기</small>" }]));
    if (S.opp === "ai") {
      box.appendChild(chips("AI 세기", "level", lvOpts(), lvSay(S.level)));
      if (SF) { const SB = window.Sabeom, ch = charOf(S.level); box.appendChild(h("div", "", SF.card(SB && SB.pick ? SB.dress(ch, SB.pick({ vsAI: true, level: S.level })) : ch))); }
      box.appendChild(chips("내 편", "me", [{ v: "cho", t: "초 <small>먼저 둠 · 초록</small>" }, { v: "han", t: "한 <small>나중 · 빨강 · 덤 1.5</small>" }]));
    }
    if (S.opp === "aivai") {
      const c0 = S.choLv, h0 = S.hanLv; S.choLv = lv("choLv"); S.hanLv = lv("hanLv");
      box.appendChild(chips("초 AI", "choLv", lvOpts(), lvSay(S.choLv)));
      box.appendChild(chips("한 AI", "hanLv", lvOpts(), lvSay(S.hanLv) + (ready ? "" : " (Fairy-Stockfish 는 다리를 켜면 고를 수 있어요.)")));
      if (SF) box.appendChild(h("div", "", SF.vs(charOf(S.choLv), charOf(S.hanLv), "초", "한")));
      box.appendChild(chips("빠르기", "speed", [{ v: 800, t: "0.8초" }, { v: 2500, t: "2.5초" }, { v: 6000, t: "6초" }], "수 사이에 기다리는 시간이에요(생각하는 시간 포함). 두는 중에도 바꿀 수 있고, 「멈춤」 · 「이어 두기」 단추가 있어요."));
      if (!ready) { S.choLv = c0; S.hanLv = h0; }
    }
    box.appendChild(chips(S.opp === "ai" ? "내 상차림" : "초 상차림", "mySet", SETS.map(n => ({ v: n, t: n })), setPic(S.mySet) + " " + SET_TIP[S.mySet]));
    box.appendChild(chips(S.opp === "ai" ? "상대 상차림" : "한 상차림", "oppSet", [{ v: "random", t: "맡기기" }].concat(SETS.map(n => ({ v: n, t: n })))));
    box.appendChild(chips("빅장", "bik", [{ v: "score", t: "점수로 가리기" }, { v: "draw", t: "비김" }, { v: "off", t: "금지" }],
      "빅장: 두 궁이 같은 줄에서 사이에 아무것도 없이 마주 보는 것. 상대가 풀지 않으면 판이 끝나요."));
    if (S.opp !== "aivai") box.appendChild(chips("초읽기", "byo", [{ v: 0, t: "없음" }, { v: 60, t: "60초" }, { v: 30, t: "30초" }, { v: 20, t: "20초" }],
      S.byo ? `한 수를 ${S.byo}초 안에 둬요. 넘기면 기회를 하나 쓰고 다시 ${S.byo}초 — 기회 ${BYO_N}번을 다 쓰고 또 넘기면 시간패예요.` + (S.opp === "ai" ? " 할아버지가 생각하는 시간은 안 세요." : "") : "시간 걱정 없이 천천히 둬요. 익숙해지면 60초부터 써 봐요."));
    if (S.opp !== "aivai" && S.byo) box.appendChild(byoVoiceChips());
    box.appendChild(chips("소리", "sound", [{ v: true, t: "말 소리 · 장군 목소리" }, { v: false, t: "끄기" }]));
    if (window.Sfx) { const r = h("div", "pr-opt"); r.appendChild(h("span", "pr-lab", "효과음 음량")); r.appendChild(Sfx.control("")); box.appendChild(r); }
    box.appendChild(voiceRow());
    box.appendChild(styleRow());
    if (SF && SF.settingRow) box.appendChild(SF.settingRow(() => { renderSetup(); render(); }));   // 12-03 사범 얼굴 모양(지금 · 옛 PC 게임풍 · 격투 대전풍)
    box.appendChild(h("p", "sub", "되풀이 금지: 같은 판(말 자리와 차례가 모두 같음)이 세 번째로 나오게 하는 수는 둘 수 없어요. 그런 자리는 회색 ×로 보여요."));
    box.appendChild(h("p", "sub", "점수: 차 13 · 포 7 · 마 5 · 상 3 · 사 3 · 졸(병) 2 — 한 편 72점. 나중에 두는 한은 덤 1.5를 받아 73.5점. 빅장이나 200수로 끝나면 점수가 많은 쪽이 이겨요."));
    const mine = store.get(MINE_KEY, []).slice(0, 5);
    if (mine.length) {
      const row = h("div", "pr-opt"); row.appendChild(h("span", "pr-lab", "내 대국"));
      const col = h("div");
      mine.forEach(m => {
        const li = h("p", "sub jp-note", `${m.d.slice(5)} ${m.title} · ${m.result}${m.wr ? " · 해설 있음" : ""} `);
        const a = h("a", null, "기보 서고에서 보기"); a.href = "janggi_library.html#" + m.id; li.appendChild(a);
        li.append(" · ");
        const b = h("button", "btn", "여기서 이어 두기"); b.type = "button"; b.style.cssText = "padding:1px 8px;font-size:12px";
        b.addEventListener("click", () => { start({ sets: m.sets, opp: "human", me: "cho", level: S.level, bik: m.bik, moves: m.moves }); G.mineId = m.id; say(`내 대국 불러옴(${m.moves.length}수) — 사람끼리로 이어 둠`, "ok"); });
        li.appendChild(b); col.appendChild(li);
      });
      row.appendChild(col); box.appendChild(row);
    }
    const log = store.get("bj.janggi.log", []).slice(0, 6);
    if (log.length) box.appendChild(h("p", "sub pr-log", "최근 AI 대국: " + log.map(l => `${l.d.slice(5)} ${levelName(l.level)} ${l.r}`).join(" · ")));
    const go = h("div", "row");
    const st = h("button", "btn pr-start", "대국 시작"); st.type = "button"; st.addEventListener("click", newGame); go.appendChild(st);
    if (G && !G.end) { const b = h("button", "btn", AVA() ? "보던 판으로" : "두던 판으로"); b.type = "button"; b.addEventListener("click", () => { showSetup(false); if (AVA() && G.setupPaused) { G.setupPaused = false; togglePause(); } }); go.appendChild(b); }
    const lab = h("label", "btn", '기보 불러오기<input type="file" accept=".txt,text/plain" hidden>');
    lab.querySelector("input").addEventListener("change", e => { const f = e.target.files[0]; if (!f) return; const rd = new FileReader(); rd.onload = () => loadText(String(rd.result)); rd.readAsText(f, "utf-8"); e.target.value = ""; });
    go.appendChild(lab);
    box.appendChild(go);
  }
  // 초읽기 바로 아래 목소리 고르기(12-02, 바둑 대국실과 같은 모양) — 녹음 1~3 · 기기 목소리(세부는 아래 「목소리」 줄) · 삑. 누르면 짧게 들려 줌
  function byoVoiceChips() {
    const cur = getVoice().count === false ? "beep" : window.Voice && Voice.on() ? "rec:" + Voice.pack() : "tts";
    const opts = (window.Voice ? Voice.packs.map(o => ({ v: "rec:" + o.id, t: "🎙 " + o.t.replace("녹음 ", "") })) : [])
      .concat([{ v: "tts", t: "기기 목소리" }, { v: "beep", t: "삑 소리" }]);
    const hear = v => {
      const s0 = S.sound; S.sound = true;
      if (v === "beep") { beep(false); setTimeout(() => beep(false), 1000); setTimeout(() => beep(true), 2000); }
      else if (v.startsWith("rec:")) Voice.say(["t10", "tl5", "tl4", "tl3"]);
      else { if (window.Voice) Voice.stop(); speak("10초. 다섯, 넷, 셋"); }
      S.sound = s0;
    };
    const row = h("div", "pr-opt"); row.appendChild(h("span", "pr-lab", "초읽기 목소리"));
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
    const col = h("div"); col.appendChild(box); row.appendChild(col); return row;
  }
  function voiceRow() {
    const row = h("div", "pr-opt"); row.appendChild(h("span", "pr-lab", "목소리"));
    const col = h("div"), sel = h("select"), V = getVoice();
    sel.setAttribute("aria-label", "목소리 고르기");
    const fill = () => {
      sel.textContent = "";
      if (window.Voice) Voice.packs.forEach(p => { const o = h("option", null, "🎙 " + p.t); o.value = "rec:" + p.id; sel.appendChild(o); });
      const o0 = h("option", null, "브라우저 기본(한국어)"); o0.value = ""; sel.appendChild(o0);
      koVoices().forEach(v => { const o = h("option", null, voiceLabel(v)); o.value = v.name; sel.appendChild(o); });
      sel.value = window.Voice && Voice.on() ? "rec:" + Voice.pack() : koVoices().some(v => v.name === V.name) ? V.name : "";
    };
    fill(); try { if (!koVoices().length) speechSynthesis.addEventListener("voiceschanged", fill, { once: true }); } catch (e) {}
    const rate = h("select"); rate.setAttribute("aria-label", "말 빠르기");
    [["0.85", "느리게"], ["1", "보통"], ["1.15", "빠르게"]].forEach(([v, t]) => { const o = h("option", null, t); o.value = v; rate.appendChild(o); });
    rate.value = String(V.rate || 1) === "1" ? "1" : String(V.rate);
    const cnt = h("label", null, ""); cnt.innerHTML = '<input type="checkbox"> 초읽기를 목소리로(끄면 삑 소리)'; cnt.querySelector("input").checked = V.count !== false;
    const saveV = () => {
      const rec = sel.value.startsWith("rec:");
      store.set("bj.voice", Object.assign(getVoice(), rec ? {} : { name: sel.value }, { rate: +rate.value, count: cnt.querySelector("input").checked }));
      if (window.Voice) Voice.setPack(rec ? sel.value.slice(4) : "");
    };
    [sel, rate].forEach(x => x.addEventListener("change", saveV)); cnt.addEventListener("change", saveV);
    const t = h("button", "btn", "미리 듣기"); t.type = "button"; t.addEventListener("click", () => { saveV(); const s0 = S.sound; S.sound = true; if (window.Voice && Voice.on()) Voice.preview(); else speak("대국을 시작합니다. 장군! 다섯, 넷, 셋."); S.sound = s0; });
    const line = h("div", "row"); line.append(sel, rate, t); col.append(line, cnt);
    col.appendChild(h("p", "sub jp-note", koVoices().length ? "이 브라우저에 있는 한국어 목소리예요. (여) · (남)은 이름으로 짐작한 것이에요. 바둑 대국실과 같은 설정을 써요." : "한국어 목소리를 아직 못 찾았어요 — 잠시 뒤 다시 열면 나올 수 있어요. 없으면 브라우저 기본 목소리로 말해요."));
    row.appendChild(col); return row;
  }
  function styleRow() {
    const row = h("div", "pr-opt"); row.appendChild(h("span", "pr-lab", "판 · 말 모양"));
    const col = h("div"), st = getStyle();
    const group = (label, key, opts) => {
      const b = h("div", "levels"); b.setAttribute("role", "group"); b.setAttribute("aria-label", label);
      opts.forEach(([v, t]) => { const c = h("button", "chip" + (st[key] === v ? " on" : ""), t); c.type = "button"; c.setAttribute("aria-pressed", st[key] === v);
        c.addEventListener("click", () => { st[key] = v; setStyle(st); renderSetup(); }); b.appendChild(c); });
      return b;
    };
    col.append(group("판 색", "board", [["light", "밝은 나무"], ["dark", "진한 나무"], ["paper", "종이"]]), group("말 모양", "pieces", [["octagon", "팔각"], ["round", "동그라미"]]));
    // 작은 미리보기
    const pv = h("div"); pv.style.cssText = "width:120px;margin-top:6px"; col.appendChild(pv);
    if (window.Board25D) { // 보기(bj.board.view)
      const b = h("div", "levels"); b.setAttribute("role", "group"); b.setAttribute("aria-label", "보기");
      [["2d", "평면"], ["25d", "입체 <small>뒤로 눕힌 판</small>"]].forEach(([v, t]) => { const on = Board25D.view() === v, c = h("button", "chip" + (on ? " on" : ""), t); c.type = "button"; c.setAttribute("aria-pressed", on); c.addEventListener("click", () => { Board25D.set(v); setStyle(getStyle()); renderSetup(); }); b.appendChild(c); });
      col.prepend(b);
    }
    pv.className = "jp-pv";
    const mini = JBoard.create(pv, look3d(st)); mini.draw({ pieces: [{ x: 4, y: 1, t: "K", side: "han" }, { x: 1, y: 2, t: "C", side: "han" }, { x: 4, y: 8, t: "K", side: "cho" }, { x: 2, y: 6, t: "P", side: "cho" }, { x: 7, y: 9, t: "H", side: "cho" }] });
    if (window.Board25D) Board25D.fit(mini.svg);
    if (window.BJMotion) { // 착점 움직임(bj.move.anim)
      const b = h("div", "levels"); b.setAttribute("role", "group"); b.setAttribute("aria-label", "착점 움직임");
      [[true, "착점 움직임 켜기"], [false, "끄기"]].forEach(([v, t]) => { const on = BJMotion.on() === v, c = h("button", "chip" + (on ? " on" : ""), t); c.type = "button"; c.setAttribute("aria-pressed", on); c.addEventListener("click", () => { BJMotion.set(v); renderSetup(); }); b.appendChild(c); });
      col.appendChild(b);
    }
    col.appendChild(h("p", "sub jp-note", "한 번 고르면 다음에도 이 모양으로 열려요."));
    row.appendChild(col); return row;
  }
  function showSetup(on) {
    if (on && AVA() && !G.end && !G.paused) { togglePause(); G.setupPaused = true; } // 차림 화면을 보는 동안 AI 대 AI 는 쉼
    ui.setup.hidden = !on; ui.game.hidden = on; if (G) G.clock.n = -1; if (on) renderSetup(); else render(); }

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
            <p class="sub jp-judge" aria-live="polite" hidden></p>
            <div class="row">
              <button class="btn" type="button" data-a="hint">수 추천</button>
              <button class="btn" type="button" data-a="pass">한 수 쉬기</button>
              <button class="btn" type="button" data-a="undo">무르기</button>
              <button class="btn" type="button" data-a="resign">기권</button>
              <button class="btn" type="button" data-a="retry" hidden>AI 다시 두기</button>
              <button class="btn" type="button" data-a="pause" hidden>⏸ 멈춤</button>
              <span class="levels jp-speed" role="group" aria-label="수 사이 빠르기" hidden><button class="chip" type="button" data-ms="800">0.8초</button><button class="chip" type="button" data-ms="2500">2.5초</button><button class="chip" type="button" data-ms="6000">6초</button></span>
            </div>
            <div class="row">
              <button class="btn" type="button" data-a="judge">형세판단</button>
              <button class="btn" type="button" data-a="review">엔진 해설</button>
              <button class="btn" type="button" data-a="exit">나가기</button>
            </div>
            <h4 class="jp-h">기보 <small>수를 누르면 그때 판을 봐요</small></h4>
            <div class="jp-rec" aria-label="기보"></div>
            <div class="row">
              <button class="btn" type="button" data-a="back" hidden>지금 판으로</button>
              <button class="btn" type="button" data-a="save">기보 저장</button>
              <button class="btn" type="button" data-a="copy">기보 복사</button>
              <button class="btn" type="button" data-a="mine">내 대국에 저장</button>
              <button class="btn" type="button" data-a="new">새 판</button>
            </div>
            <p class="sub jp-note">말을 누르면 갈 수 있는 곳에 초록 점(잡을 수 있으면 동그라미)이 나와요. 장군을 받으면 궁 둘레가 빨개져요. 「무르기」는 몇 번이든 돼요.</p>
          </div>
        </div>
      </div>`;
    const q = s => root.querySelector(s);
    ui.engine = q(".pr-engine"); ui.setup = q(".pr-setup"); ui.game = q(".pr-game"); ui.info = q(".pr-info");
    ui.players = q(".pr-players"); ui.msg = q(".jp-msg"); ui.judgeLine = q(".jp-judge"); ui.rec = q(".jp-rec");
    ["hint", "pass", "undo", "resign", "retry", "back", "save", "copy", "new", "judge", "review", "exit", "mine", "pause"].forEach(k => { ui[k] = q(`[data-a=${k}]`); });
    ui.speedBox = q(".jp-speed");
    ui.pause.addEventListener("click", togglePause);
    ui.speedBox.addEventListener("click", e => { const b = e.target.closest("[data-ms]"); if (!b || !AVA()) return; G.speed = S.speed = +b.dataset.ms; store.set("bj.janggi.settings", S); save(); render(); });
    board = JBoard.create(q(".jp-board"), look3d(getStyle()));
    ui.judge.addEventListener("click", judge);
    ui.review.addEventListener("click", review);
    ui.mine.addEventListener("click", () => { const it = saveMine(true); if (it) say(`내 대국에 저장했어요(${it.moves.length}수). 차림 화면 「내 대국」이나 <a href="janggi_library.html#${it.id}">기보 서고</a>에서 다시 볼 수 있어요.`, "ok"); });
    ui.exit.addEventListener("click", () => {
      save(); if (G && !G.end && G.hist.length > 1) saveMine(true);
      say("두던 판 저장 — 다음에 이어 둠", "ok");
      setTimeout(() => { location.href = "janggi.html"; }, 500);
    });
    window.addEventListener("pagehide", save);
    ui.hint.addEventListener("click", askHint);
    ui.pass.addEventListener("click", () => act(-1));
    ui.undo.addEventListener("click", undo);
    ui.resign.addEventListener("click", () => { if (confirm("정말 기권할까요?")) resign(); });
    ui.retry.addEventListener("click", aiMove);
    ui.back.addEventListener("click", () => { view = null; render(); });
    ui.save.addEventListener("click", download);
    ui.copy.addEventListener("click", () => { try { navigator.clipboard.writeText(recordText()).then(() => say("기보 복사함", "ok"), () => say("복사 막힘 — 「기보 저장」으로", "no")); } catch (e) { say("복사 막힘", "no"); } });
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
      if (saved && saved.sets && !saved.end && saved.moves && saved.moves.length) { start(saved); say(AVA() ? `보던 AI 대 AI 판을 이어 봅니다(${G.hist.length - 1}수). 새로 하려면 「새 판」.` : `두던 판을 이어 둡니다(${G.hist.length - 1}수). 새로 두려면 「새 판」.`); }
      else showSetup(true);
      probe(); setInterval(() => { if (fsf.state !== "ready") probe(); }, 20000);
    },
    // 시험용
    _state: () => ({ G, S, sel, view, busy, fsf }),
    _act: m => act(m),
    _new: o => { Object.assign(S, o || {}); newGame(); }
  };
})();
