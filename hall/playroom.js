/* 대국실 — 9 · 13 · 19줄 판에서 사람끼리, 또는 KataGo(사람 흉내 9급~5단 · 프로 · 최강) · 브라우저 AI(작은 신경망)와 둔다. AI 대 AI 관전도(11-29).
   (11-28) 설정 창(판 모양 · 색 · 초읽기 목소리 · KataGo 안내) · AI 조언 탭 · 형세판단 · 나가기(자동 저장) · 내 기보 목록 · AI 해설.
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
  const SPD = v => [800, 2500, 6000].includes(+v) ? +v : !v ? 2500 : +v <= 300 ? 800 : +v <= 1000 ? 2500 : 6000; // AI 대 AI 수 사이(12-02 사용자 「2~3배 느리게」 — 옛 0.3/1/2~2.5초 → 0.8/2.5/6초)
  S.speed = SPD(S.speed);
  let g = null, me = 1, view = null, ghost = -1, cursor = -1, busy = false, scoring = null, marks = [], fresh = -1, gameId = 0;
  let reviewData = null, judge = null, advice = null, recId = 0, tab = "play", pvShow = -1; // pvShow: 수순을 판 위에 보일 후보 차례
  // 복기 학습 흐름(12-05 개선): vari = 변화도 보는 중 { t, pv:[자리…], k(몇 수까지) }, quiz = 그 장면 다시 풀기 { t, c, best, tries, st, text }, doneRec = 끝난 기보를 연 판
  let vari = null, quiz = null, doneRec = false;
  const RVKEY = "bj.reviewProblems.v1";   // 복기 문제(큰 손해 장면) — 나중에 다시 풀기
  // 형세판단 · AI 조언은 본 대국과 따로 돈다(12-05): 두는 쪽의 busy 를 건드리지 않고, 그 수의 판을 떠서(gameAt) 읽는다.
  //   judgeOn = 형세판단 켜짐(수가 바뀌면 저절로 다시 읽음), S.advAuto = 조언을 수마다 저절로, advAsk = 이번 판 조언 한 번 부탁, anaRun = 읽는 중인 일
  let judgeOn = false, advAsk = false, anaRun = null;
  // 「수마다 저절로」 조언은 관전(S.advAuto)과 사람 대국(S.advAutoMe, 기본 꺼짐)을 따로 기억(12-06 QA P2-3 — 관전에서 켠 것이 사람끼리 새 판 0수에 1~3순위로 보이던 것)
  const advKey = () => ava() ? "advAuto" : "advAutoMe", advAutoOn = () => !!S[advKey()];
  // 판 모양 · 색 — 처음 한 번 고르고(bj.boardStyle.baduk), 다음부터는 그대로. 설정에서 바꿈.
  const LOOKS = {
    kaya: { t: "비자(기본)", a: "#e6c483", b: "#cf9f57", line: "#3b2a14", lab: "#5a4022", edge: "#9c6b2e" },
    light: { t: "밝은 계수", a: "#f4e4ba", b: "#e3c78c", line: "#4a3518", lab: "#6b5028", edge: "#b98a45" },
    walnut: { t: "짙은 호두", a: "#be8b57", b: "#93623a", line: "#1e1309", lab: "#2b1b0b", edge: "#5a381b" },
    slate: { t: "돌빛 회색", a: "#dcd7ca", b: "#bcb5a4", line: "#262626", lab: "#363636", edge: "#857f70" },
    moss: { t: "이끼 녹색", a: "#a8c196", b: "#84a371", line: "#1b2714", lab: "#24321b", edge: "#4d683d" },
    // U6 시안 세 판(12-07, 디자인 캔버스 「같은 국면, 세 가지 판」) — u6 = 나무 결 종류. 이 판들은 좌표를 왼쪽 · 아래 두 변만,
    //   조언 2 · 3순위를 흰 원 + 먹 테(빨강은 1순위 · 승자에만), 사석 × 를 돌 오른쪽 위 작은 배지로. lw/ew = 안쪽 · 바깥 줄 굵기, soft = 돌 대비 한 단계 낮춤
    u6a: { t: "A 비자 원목", a: "#e4bd6d", b: "#cc9a45", line: "#3a240e", lab: "#4a3018", edge: "#8a5a24", u6: "grain", lw: 1.1, ew: 2.4 },
    u6b: { t: "B 밝은 현대", a: "#f4e6c4", b: "#ead6ab", line: "#1f1c18", lab: "#38322a", edge: "#c3a173", u6: "plain", lw: .9, ew: 1.6 },
    u6c: { t: "C 저채도", a: "#d8d1c4", b: "#c6beb0", line: "#4e483f", lab: "#625b50", edge: "#8f877a", u6: "mute", lw: 1, ew: 1.8, soft: 1 }
  };
  // 나무 결(U6 A · C): 처음 한 번 캔버스로 세로 결 무늬를 그려 data URL 로(판을 다시 그릴 때마다 만들지 않음)
  let grainImg = null;
  function grainURL() {
    if (grainImg != null) return grainImg;
    try {
      const cv = document.createElement("canvas"); cv.width = cv.height = 256; const x = cv.getContext("2d"); let s = 11;
      const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
      for (let i = 0; i < 110; i++) {
        const px = rnd() * 256, k = 1 + (i % 3), ph = rnd() * 6.3, wob = .6 + rnd() * 2.6;
        x.strokeStyle = `rgba(${96 + (i % 4) * 8},${54 + (i % 3) * 6},18,${(.03 + rnd() * .1).toFixed(3)})`; x.lineWidth = .5 + rnd() * 2.6; x.beginPath();
        for (let y = 0; y <= 256; y += 8) { const xx = px + Math.sin(y / 256 * Math.PI * 2 * k + ph) * wob; if (y) x.lineTo(xx, y); else x.moveTo(xx, y); }
        x.stroke();
      }
      grainImg = cv.toDataURL("image/png");
    } catch (e) { grainImg = ""; }
    return grainImg;
  }
  const isU6 = () => !!(LOOKS[look().color] || {}).u6;
  // 장기 대국실과 함께 쓰는 키: bj.boardStyle = { baduk: { style, color }, janggi: {…} } — 바둑은 자기 칸만 고친다. (옛 키 bj.play.look 은 한 번 옮김)
  const getLook = () => { const all = store.get("bj.boardStyle", {}) || {}; if (all.baduk) return all.baduk; const old = store.get("bj.play.look", null); if (old) { setLook(old); store.del("bj.play.look"); } return old; };
  function setLook(v) { const all = store.get("bj.boardStyle", {}) || {}; all.baduk = v; store.set("bj.boardStyle", all); }
  let LOOK = getLook(), lookTmp = null;
  const look = () => Object.assign({ style: "flat", color: "kaya" }, LOOK || lookTmp || {});
  const esc = t => String(t == null ? "" : t).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  const pct = w => Math.round(w * 100) + "%";
  // 판 위 표시 켜고 끄기(12-05 관전 3단계): 땅 · 죽은 돌 · 추천 수 — 형세판단 · AI 조언 칸 아래 칩, 설정에 남음
  const layers = () => Object.assign({ land: true, dead: true, cand: true }, S.layers || {});
  const layerRow = () => { const L = layers(); return `<div class="row pr-layers" role="group" aria-label="판 위 표시">판 위: ` +
    [["land", "땅"], ["dead", "죽은 돌 ×"], ["cand", "추천 수"]].map(([k, t]) => `<button class="chip${L[k] ? " on" : ""}" type="button" data-layer="${k}" aria-pressed="${L[k]}">${t}</button>`).join("") + `</div>`; };
  const leadText = l => Math.abs(l) < .25 ? "비슷함" : (l > 0 ? "흑 " : "백 ") + Math.abs(l).toFixed(1) + "집 앞섬";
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
  // 다리 다시 확인(12-05 QA P1-3): 로비에 있는 동안 4초마다 · 대국 시작 · 요청이 실패했을 때. 예전엔 한 번 「준비됨」 이면 다시 보지 않아
  //   다리가 꺼져도 「KataGo ● 준비됨」 이 남았음. 상태가 바뀐 때만 다시 그림(로비를 4초마다 새로 짜면 고르던 칸이 닫힘)
  const engSig = e => [e.state, e.message, (e.ranks || []).join()].join("|");
  let probing = null;
  function probe() { return probing || (probing = probe1().finally(() => { probing = null; })); }
  async function probe1() {
    const was = engine.state, sig0 = engSig(engine);
    for (const b of bridge ? [bridge] : BRIDGES) {
      try {
        const j = await getJSON(b + "/status", {}, 1500); bridge = b; engine = j; store.set("bj.play.bridge", b);
        if (engSig(j) !== sig0) renderEngine();
        else { const pt = ui.engine && ui.engine.querySelector(".pr-prep-t"); if (pt) pt.textContent = prepT(); } // 준비 시간만 바뀜 — 로비를 다시 짜지 않고 글만
        if (j.state === "starting") setTimeout(probe, 4000);
        if (j.state === "ready" && was !== "ready") { warmAna(); aiFail = false; if (g && isAiTurn() && !busy && view === null) aiMove(); else if (g) renderAll(); }
        return;
      }
      catch (e) { /* 다음 */ }
    }
    const had = !!bridge; bridge = null; engine = { state: "off", message: "" };
    if (had || engSig(engine) !== sig0) { renderEngine(); if (g) renderAll(); }
  }
  // 처음 준비(12-06 QA P2-1): 앱 다리가 prepSince(준비 시작 뒤 초)를 알려 주면 로비 「켜는 중」 옆에 지난 시간
  const prepT = () => { const s = Math.max(0, Math.round(+engine.prepSince || 0)); return `${Math.floor(s / 60)}분 ${s % 60}초 지남`; };
  // 분석 엔진 예열(12-06 QA P3-5): 다리가 준비되면 빈 판을 한 번 짧게 읽혀 분석 엔진을 미리 띄움 — 첫 판 승률 점이 15수 근처부터 그려지던 것(첫 기동 약 25초)
  function warmAna() { if (!bridge) return; post("/analyze", { size: 19, komi: 6.5, setupB: [], setupW: [], moves: [], visits: 1, maxTime: 1 }, 90000).catch(() => {}); }
  // 오류를 우리말로(12-05 QA P1-3): 원문(Failed to fetch · signal is aborted …)은 접어서 따로
  function failText(e) {
    const m = String((e && e.message) || e || "");
    if (e && e.kind === "gone" || /Failed to fetch|NetworkError|Load failed|ERR_CONNECTION/i.test(m)) return "KataGo 다리에 닿지 못했어요 — 다리(엔진)가 꺼졌거나 다시 켜는 중이에요";
    if (e && e.kind === "slow" || /abort/i.test(m)) return "KataGo 가 너무 오래 답하지 않았어요";
    if (/엔진이 켜져 있지 않|응답이 끊겼|꺼졌/.test(m)) return "KataGo 엔진이 꺼졌어요";
    return "KataGo 가 수를 내지 못했어요";
  }
  const TAURI = window.__TAURI_INTERNALS__;
  // 「KataGo 다시 켜기」: 앱(타우리)이면 다리 · 엔진을 다시 켜는 명령, 웹이면 켜는 법 안내
  async function kgRestart() {
    if (!TAURI) { openSettings("katago"); return; }
    engine = { state: "starting", message: "KataGo 를 다시 켜는 중…" }; renderEngine(); aiFail = false; if (g) renderAll();
    say("KataGo 를 다시 켜는 중… 준비되면 저절로 이어 둡니다");
    let r = ""; try { r = await TAURI.invoke("katago_restart"); } catch (e) { r = "error"; }
    if (r === "port") say("다른 KataGo 다리(8766)가 켜져 있어 그쪽을 씁니다");
    bridge = null; setTimeout(probe, 1500);
  }
  // 브라우저 AI 로 바꿔 계속 — KataGo 로 두던 쪽을 같은 급수(없으면 가까운 급수)의 브라우저 AI 로
  //   (12-06 QA P3-9) 이 판에서만 바꿈: 관전은 avaSides, 사람 대 AI 는 S.opp 를 이 판 동안만 — 로비에서 고른 KataGo 는 그대로 두고 한 줄 알림(swapNote)
  //   (12-06 QA P3-7) 기보 이름(PB · PW)도 바뀐 쪽으로, EV 에 「n수부터 …」
  //   (12-06 QA #11) [나가기]로 바둑방에 갔다 오면 메모리의 안내가 사라져 로비에 안 보이던 것 — bj.play.swapnote 에 남겨 두고 다시 올 때 읽음(새 판을 시작하면 지움)
  let swapNote = null; // { gid, rec(그 판 recId), opp(사람 대 AI 에서 로비로 돌아갈 때 되돌릴 값), text }
  function toWeb() {
    const sw = v => String(v || "").replace(/^ai:/, "web:"), n = g ? g.moves.length : 0, was = [];
    if (ava()) {
      const cur = [1, 2].map(c => String((avaSides ? avaSides[c - 1] : c === 1 ? S.aiB : S.aiW) || ""));
      avaSides = cur.map(sw); cur.forEach((v, k) => { if (v !== avaSides[k]) was.push(k + 1); });
    } else if (S.opp === "ai") { S.opp = "web"; was.push(3 - me); }
    if (g && g.meta && was.length) was.forEach(c => { const nm = aiName(c); g.meta[c === 1 ? "black" : "white"] = nm; g.meta.event = (g.meta.event || "바둑왕 대국실") + ` · ${n + 1}수부터 ${CNAME(c)} ${nm}(KataGo 꺼짐으로 바꿈)`; });
    if (was.length) swapNote = { gid: gameId, rec: recId, opp: ava() ? null : "ai", text: `지난 판 ${n + 1}수에서 KataGo 가 꺼져 ${was.map(c => CNAME(c) + "을 " + aiName(c)).join(" · ")}으로 바꿔 이었어요 — 여기 고른 AI 는 그대로예요.` };
    if (swapNote) store.set("bj.play.swapnote", { rec: swapNote.rec, opp: swapNote.opp, text: swapNote.text });
    aiFail = false; failInfo = null; persist(); say("브라우저 AI 로 바꿔 이어 둡니다"); renderAll();
    if (isAiTurn() && !busy) aiMove();
  }
  const aiReady = () => engine.state === "ready";
  const sleep = ms => new Promise(res => setTimeout(res, ms));
  // 대국 AI 의 수(12-05 QA P1-4): 판 크기를 처음 쓰면 엔진이 그래픽을 준비하느라 몇 분 걸릴 수 있어 시간으로 끊지 않는다.
  //   5초마다 /status 를 보며 다리가 살아 있으면 기다리고(오래 걸리면 「엔진 준비 중」 안내), 다리가 답하지 않으면 바로 끊음(kind "gone"). 15분은 넘기지 않음(kind "slow")
  async function genmove(body, id, who) {
    const c = new AbortController(), t0 = performance.now(); let done = false, why = "";
    (async () => {
      let miss = 0;
      while (!done) {
        await sleep(5000); if (done) return;
        if (id !== gameId) { why = "old"; c.abort(); return; }
        let st = null; try { st = await getJSON(bridge + "/status", {}, 3000); miss = 0; } catch (e) { if (++miss >= 2) { why = "gone"; c.abort(); return; } continue; }
        if (done) return;
        const sec = (performance.now() - t0) / 1000;
        if (st.state !== "ready" && st.state !== "starting") { why = "gone"; c.abort(); return; }
        if ((st.prep || sec >= 20) && view === null && id === gameId) say(`${who} 생각 중… KataGo 엔진 준비 중(판 크기를 처음 쓸 때 한 번, 몇 분) — 끝나면 저절로 둡니다 · ${Math.round(sec)}초`);
        if (sec > 900) { why = "slow"; c.abort(); return; }
      }
    })();
    try {
      const r = await fetch(bridge + "/genmove", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), signal: c.signal });
      const j = await r.json(); if (!r.ok) throw new Error(j.error || r.status); return j;
    } catch (e) { if (why) { const x = new Error(e.message || String(e)); x.kind = why; throw x; } throw e; }
    finally { done = true; }
  }
  const post = (path, body, ms) => getJSON(bridge + path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }, ms || 60000);
  function payload(extra, x) {
    x = x || g; const N = x.N;
    return Object.assign({
      size: N, komi: x.komi, setupB: x.setup.b.map(i => GB.toGTP(i, N)), setupW: x.setup.w.map(i => GB.toGTP(i, N)),
      moves: x.moves.map(m => [m.c === 1 ? "B" : "W", GB.toGTP(m.i, N)])
    }, extra || {});
  }

  // ── 소리: 비자나무 판에 돌 놓는 「딱」, 초읽기 목소리
  let audio;
  function clack(soft) {
    if (!S.sound) return;
    if (window.Sfx && Sfx.play(soft ? "stone-soft" : "stone")) return; // 녹음(sfx.js), 못 쓰면 아래 합성음
    try { const a = new Audio("sfx/stone-go-" + (1 + Math.floor(Math.random() * 4)) + ".wav"); a.volume = soft ? .35 : .8; const p = a.play(); if (p) p.catch(() => {}); } catch (e) { /* 소리 없음 */ } // 녹음을 못 쓰면 사용자가 준 바둑알 원본을 <audio> 로(합성음 안 씀)
  }
  // 목소리: 장기 대국실과 함께 쓰는 키 bj.voice = { name(SpeechSynthesisVoice.name, 빈 = 기본 한국어), rate, count(false 면 초읽기를 삑으로), pitch(바둑만 씀) }.
  //   기기마다 한국어 목소리가 다르니, 있는 목소리에 높낮이 · 빠르기를 바꾼 것을 더 둔다. 고르기 칸의 값은 "이름|높낮이|빠르기".
  const getVoice = () => Object.assign({ name: "", rate: 1, pitch: 1, count: true }, store.get("bj.voice", {}) || {});
  function setVoice(v) { store.set("bj.voice", Object.assign(getVoice(), v)); }
  if (S.voice) { // 옛 설정(bj.play.settings.voice = "URI|높낮이|빠르기") 한 번 옮김
    const [uri, p, r] = String(S.voice).split("|"), v = window.speechSynthesis && speechSynthesis.getVoices().find(x => x.voiceURI === uri);
    if (!store.get("bj.voice", null)) setVoice({ name: v ? v.name : "", pitch: +p || 1, rate: +r || 1 });
    delete S.voice; store.set("bj.play.settings", S);
  }
  const voiceId = v => (v.name || "") + "|" + (+v.pitch || 1) + "|" + (+v.rate || 1);
  function voiceList() {
    const all = window.speechSynthesis ? speechSynthesis.getVoices() : [];
    const ko = all.filter(v => /^ko/i.test(v.lang));
    const isMale = n => /injoon|in-joon|hyunsu|minho|bongjin|gookmin|jihun|male|남성|남자/i.test(n) && !/female/i.test(n);
    const short = n => n.replace(/^Microsoft\s+/i, "").replace(/^Google\s+/i, "구글 ").replace(/\s*-\s*Korean.*$/i, "").replace(/\s*\(Korean.*\)$/i, "").replace(/Online \(Natural\)/i, "자연스러운").trim();
    const out = [{ id: "|1|1", t: "기본 한국어 목소리" }].concat(ko.map(v => ({ id: v.name + "|1|1", t: (isMale(v.name) ? "남성" : "여성") + " · " + short(v.name) })));
    const f = ko.find(v => !isMale(v.name)) || ko[0], m = ko.find(v => isMale(v.name));
    const fn = f ? f.name : "", mn = m ? m.name : fn;
    out.push({ id: fn + "|1.35|1.08", t: "여성 · 맑고 높게" }, { id: fn + "|1.05|0.88", t: "여성 · 차분하게" });
    out.push({ id: mn + "|0.62|0.95", t: m ? "남성 · 낮게" : "남성 느낌 · 낮게 (높낮이로 바꾼 목소리)" },
      { id: mn + "|0.42|0.84", t: m ? "남성 · 굵고 느리게" : "남성 느낌 · 굵고 느리게 (높낮이로 바꾼 목소리)" });
    return out;
  }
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
  // 효과음: 대국실 「소리」가 꺼져 있으면 안 냄
  function sfx(name, o) { if (S.sound && window.Sfx) Sfx.play(name, o); }
  const capSound = n => { if (n) sfx(n > 1 ? "capture-many" : "capture-one", { delay: .3 }); }; // 돌이 놓인 뒤 돌통에
  // 녹음 목소리(voice.js, 설정 bj.voice.pack) — 맡았으면 true, 아니면 아래 합성 목소리로. 「소리」를 끄면 둘 다 안 냄
  const vbyo = (...a) => !S.sound || !!(window.Voice && Voice.byo(...a));
  function beep(hi) { // 초읽기를 목소리 대신 삑으로(bj.voice.count === false)
    if (!S.sound) return;
    if (window.Sfx && Sfx.play(hi ? "tick-last" : "tick")) return;
    try {
      audio = audio || new (window.AudioContext || window.webkitAudioContext)();
      if (audio.state === "suspended") audio.resume();
      const t = audio.currentTime, o = audio.createOscillator(), g2 = audio.createGain();
      o.frequency.value = hi ? 1320 : 880; g2.gain.setValueAtTime(.25, t); g2.gain.exponentialRampToValueAtTime(.001, t + .15);
      o.connect(g2).connect(audio.destination); o.start(t); o.stop(t + .16);
    } catch (e) {}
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
    if (ava() || (vsAI() && side !== me)) return;
    clk.side = side; clk.left = b.sec;
    if (!clk.announced[side]) { clk.announced[side] = true; if (getVoice().count !== false && !vbyo("enter", b.sec)) speak("삼십 초", true); }
    clk.timer = setInterval(() => {
      clk.left--;
      if (clk.left >= 1 && clk.left <= 9) { if (getVoice().count === false) beep(clk.left <= 3); else if (!vbyo("count", 10 - clk.left)) speak(NUM_KO[10 - clk.left]); }
      else if (clk.left >= 10 && (b.sec - clk.left) % 10 === 0 && getVoice().count !== false && S.sound && window.Voice && Voice.on()) Voice.byo("elapsed", b.sec - clk.left); // 녹음: 10초 · 20초 …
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

  // ── 연습 계획(첫 AI 대국 날부터 주 세기) · 대국 기록
  function planWeek() { const p = store.get("bj.play.plan", null); if (!p) return 0; return Math.floor((new Date(ymd(new Date())) - new Date(p)) / 864e5 / 7) + 1; }
  function planAdvice(w) {
    if (!w || w <= 4) return { h: 4, text: "1~4주: 4점 접바둑" };
    if (w <= 8) return { h: w <= 6 ? 3 : 2, text: "5~8주: 2~3점 접바둑" };
    return { h: 0, text: "9~12주: 호선(덤 6.5)" };
  }

  // ── 판 그리기
  let mot = null; // 착점 움직임(motion.js): { r, i, n }
  // 「딱」은 돌이 판에 닿는 순간에. 아주 빠른 AI 대 AI 는 움직임 없이
  function knock() {
    const B = window.BJMotion; if (!B) return clack();
    B.fast = ava() && +S.speed <= 400; B.sound(clack, B.STONE.land);
  }
  function drawBoard() {
    const N = g.N, W = PAD * 2 + CELL * (N - 1), LK = look(), C = LOOKS[LK.color] || LOOKS.kaya, V3 = !!(window.Board25D && Board25D.on()), D3 = V3 || LK.style === "25d", T = D3 && !V3 ? 16 : 0; // V3 = 입체 보기(판 두께는 CSS)
    svg.setAttribute("viewBox", `0 0 ${W} ${W + T}`);
    svg.textContent = "";
    svg.style.setProperty("--b25-edge", C.edge);
    const defs = el("defs", {}, svg);
    defs.innerHTML =
      `<linearGradient id="prKaya" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${C.a}"/><stop offset="1" stop-color="${C.b}"/></linearGradient>` +
      `<linearGradient id="prEdge" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${C.edge}"/><stop offset="1" stop-color="#2a1a0a"/></linearGradient>` +
      (C.soft ? '<radialGradient id="prB" cx=".35" cy=".3" r=".75"><stop offset="0" stop-color="#6a6762"/><stop offset="1" stop-color="#2a2826"/></radialGradient>' +
        '<radialGradient id="prW" cx=".35" cy=".3" r=".8"><stop offset="0" stop-color="#f7f5f0"/><stop offset=".7" stop-color="#e6e2d9"/><stop offset="1" stop-color="#c8c2b6"/></radialGradient>'
      : '<radialGradient id="prB" cx=".35" cy=".3" r=".75"><stop offset="0" stop-color="#5a5a5a"/><stop offset="1" stop-color="#0d0d0d"/></radialGradient>' +
        '<radialGradient id="prW" cx=".35" cy=".3" r=".8"><stop offset="0" stop-color="#fff"/><stop offset=".7" stop-color="#ece8df"/><stop offset="1" stop-color="#c9c3b6"/></radialGradient>') +
      '<pattern id="prGrain" width="44" height="9" patternUnits="userSpaceOnUse" patternTransform="rotate(7)"><path d="M0 4 Q11 2 22 4 T44 4" fill="none" stroke="rgba(120,80,30,.12)" stroke-width="1.2"/></pattern>';
    if (D3 && !V3) { // 약간 2.5D: 판 두께(아래 모서리)와 짙은 그림자
      el("rect", { x: 2, y: T * .6, width: W - 4, height: W + T * .4, rx: 7, fill: "rgba(0,0,0,.28)" }, svg);
      el("rect", { y: 6, width: W, height: W + T - 6, rx: 6, fill: "url(#prEdge)" }, svg);
    }
    el("rect", { width: W, height: W, rx: 6, fill: "url(#prKaya)" }, svg);
    const U6 = C.u6 || "", RP = U6 && window.SabeomFace && SabeomFace.ROOM ? SabeomFace.ROOM : null, PH = RP && RP.board[LK.color] ? RP.board[LK.color] : null; // U6 사진(판 나무 · 돌) — 이름 · 자리는 sabeom_face.js ROOM 한 곳
    const STI = PH ? { 1: RP.dir + PH.b, 2: RP.dir + PH.w } : null, gu = !PH && U6 && U6 !== "plain" ? grainURL() : "";
    if (PH) { // 판 나무 사진(둥근 모서리로 잘라 깖)
      const cp = el("clipPath", { id: "prFace" }, defs); el("rect", { width: W, height: W, rx: 6 }, cp);
      el("image", { href: RP.dir + PH.tex, x: 0, y: 0, width: W, height: W, preserveAspectRatio: "xMidYMid slice", "clip-path": "url(#prFace)" }, svg);
    } else if (gu) { // U6 A · C: 세로 곧은 결(C 는 옅게)
      const pt = el("pattern", { id: "prGrainU6", width: 256, height: 256, patternUnits: "userSpaceOnUse" }, defs);
      el("image", { href: gu, width: 256, height: 256, preserveAspectRatio: "none" }, pt);
      el("rect", { width: W, height: W, rx: 6, fill: "url(#prGrainU6)", opacity: U6 === "mute" ? .35 : 1 }, svg);
    } else if (!U6) el("rect", { width: W, height: W, rx: 6, fill: "url(#prGrain)" }, svg);
    const end = PAD + CELL * (N - 1);
    for (let k = 0; k < N; k++) {
      const p = PAD + k * CELL, edge = k === 0 || k === N - 1, sw = U6 ? (edge ? C.ew : C.lw) : edge ? 2 : 1;
      el("line", { x1: p, y1: PAD, x2: p, y2: end, stroke: C.line, "stroke-width": sw }, svg);
      el("line", { x1: PAD, y1: p, x2: end, y2: p, stroke: C.line, "stroke-width": sw }, svg);
      const lab = { fill: C.lab, "font-size": 12, "text-anchor": "middle", "font-family": U6 === "plain" ? "Noto Sans KR, sans-serif" : "Gowun Batang, serif" };
      if (!U6) el("text", Object.assign({ x: p, y: 14 }, lab), svg).textContent = COLS[k]; // U6 판: 좌표는 왼쪽 · 아래 두 변만(판 둘레를 덜 붐비게)
      el("text", Object.assign({ x: p, y: W - 5 }, lab), svg).textContent = COLS[k];
      el("text", Object.assign({ x: 12, y: p + 4 }, lab), svg).textContent = N - k;
      if (!U6) el("text", Object.assign({ x: W - 12, y: p + 4 }, lab), svg).textContent = N - k;
    }
    GB.hoshi(N).forEach(i => el("circle", { cx: PAD + (i % N) * CELL, cy: PAD + ((i / N) | 0) * CELL, r: U6 === "plain" ? 3 : 3.4, fill: C.line }, svg));

    let shown = view === null ? g : gameAt(view), vnum = null;
    if (vari && view === vari.t) { // 복기 변화도: 그 장면에서 AI 수순을 k 수까지 실제로 두어 본 판 + 돌 위 차례 숫자
      shown.toPlay = g.moves[vari.t] ? g.moves[vari.t].c : shown.toPlay; vnum = new Map();
      (vari.real ? [g.moves[vari.t].i] : vari.pv.slice(0, vari.k)).forEach((i, j) => { if (i < 0) { shown.pass(); return; } if (shown.play(i).err) shown.play(i, true); vnum.set(i, j + 1); });
    }
    const vReal = vnum && !vari.real && g.moves[vari.t] ? g.moves[vari.t].i : -1; // 변화도(추천 수순)에도 실제로 둔 자리를 빨간 × 고리로(12-05 관전 4단계)
    const b = shown.board, lastMv = vnum ? null : shown.moves[shown.moves.length - 1], last = lastMv ? lastMv.i : -1;
    // 종국 판 계가 근거(12-06 QA P2-4): 계가로 끝난 판의 끝 수에는 확정 때의 집 칸 · 사석 × 를 남김(결과를 눈으로 검산)
    const fin = !scoring && view === null && !vnum && g.over && g.over.how === "score" && g.over.dead && g.over.score && g.over.score.owner ? g.over : null;
    const deadSet = scoring || (fin ? fin.dead : null);
    const sc = scoring ? g.score(scoring) : fin ? fin.score : null, jd =judge && !judge.busy && judge.n <= g.moves.length && view === null && !scoring ? judge : null;
    const jdNow = jd && jd.n === g.moves.length ? jd : null; // 옛 판 형세(대국이 몇 수 나아감)는 새 결과가 올 때까지 흐리게 남김 — 매 수 깜빡이지 않게(12-05 관전 1단계)
    const R = CELL * .47, BM = window.BJMotion;
    const deadX = (cx, cy) => { const d = `M${cx - 6} ${cy - 6}L${cx + 6} ${cy + 6}M${cx + 6} ${cy - 6}L${cx - 6} ${cy + 6}`; el("path", { d, stroke: "rgba(255,255,255,.85)", "stroke-width": 4.4, "stroke-linecap": "round" }, svg); el("path", { d, stroke: "#b8322a", "stroke-width": 2.4, "stroke-linecap": "round" }, svg); }; // 사석 ×(흰 테두리 — 검은 칸 위에서도 보이게)
    const deadMark = U6 ? (cx, cy) => { // U6 판: 돌 오른쪽 위 작은 × 배지(가운데 집 칸을 덮지 않음)
      const bx = cx + R * .62, by = cy - R * .62, r = Math.max(4.6, R * .34), q = r * .5;
      el("circle", { cx: bx, cy: by, r, fill: "#fffdf8", stroke: "#d23a2e", "stroke-width": 1.2 }, svg);
      el("path", { d: `M${bx - q} ${by - q}L${bx + q} ${by + q}M${bx + q} ${by - q}L${bx - q} ${by + q}`, stroke: "#d23a2e", "stroke-width": 1.6, "stroke-linecap": "round" }, svg);
    } : deadX;
    if (fresh >= 0 && BM) { BM.fast = ava() && +S.speed <= 400; mot = { r: BM.start(BM.STONE.land, BM.STONE.total), i: fresh, n: g.moves.length }; }
    const A = mot && BM.live(mot.r) && view === null && !scoring && shown.moves.length === mot.n && last === mot.i ? mot.r : null; // 무르기 · 지난 수 보기에는 붙지 않음
    for (let i = 0; i < N * N; i++) {
      const c = b[i]; if (!c) continue;
      const cx = PAD + (i % N) * CELL, cy = PAD + ((i / N) | 0) * CELL, dead = (deadSet && deadSet.has(i)) || (jdNow && layers().dead && jdNow.dead.has(i));
      const grp = el("g", { opacity: dead ? .45 : 1 }, svg);
      el("circle", V3 ? { cx: cx + 2.4, cy: cy + 4.6, r: R, fill: "rgba(0,0,0,.36)" } : D3 ? { cx: cx + 2.2, cy: cy + 3.6, r: R, fill: "rgba(0,0,0,.38)" } : { cx: cx + 1.2, cy: cy + 2, r: R, fill: "rgba(0,0,0,.25)" }, grp);
      if (D3) el("circle", { cx, cy: cy + (V3 ? 2.8 : 1.4), r: R, fill: c === 1 ? "#000" : "#a59d8e" }, grp); // 돌 두께
      if (STI) el("image", { href: STI[c], x: cx - R, y: cy - R, width: R * 2, height: R * 2 }, grp); // U6: 돌 사진(무광 흑 · 조개 결 백)
      else el("circle", { cx, cy, r: R, fill: c === 1 ? "url(#prB)" : "url(#prW)" }, grp);
      if (D3 && !STI) el("ellipse", { cx: cx - R * .3, cy: cy - R * .38, rx: R * .32, ry: R * .2, fill: c === 1 ? (V3 ? "rgba(255,255,255,.2)" : "rgba(255,255,255,.28)") : (V3 ? "#fff" : "rgba(255,255,255,.75)") }, grp); // 흑은 무광, 백은 윤기
      if (V3 && c === 2 && !STI) el("path", { d: `M${cx - R * .6} ${cy + R * .25}q${R * .6} ${R * .35} ${R * 1.2} 0M${cx - R * .45} ${cy + R * .55}q${R * .45} ${R * .22} ${R * .9} 0`, fill: "none", stroke: "rgba(150,135,110,.35)", "stroke-width": .7 }, grp); // 조개 결
      if (A && i === last) BM.drop(grp, A);
      if (i === last && !scoring) { const mk = el("circle", { cx, cy, r: 5, fill: "none", stroke: c === 1 ? "#fff" : "#000", "stroke-width": 1.8 }, svg); if (A) BM.after(mk, A); }
      if (dead && !(sc && deadSet && deadSet.has(i) && sc.owner[i])) deadMark(cx, cy); // 집 칸이 덮을 자리는 칸 뒤에 그림(아래)
    }
    if (wr.gid === gameId && wr.swings.length && !vnum && !scoring) wr.swings.forEach(sw => { // 승부처 돌: 빨간 점선 고리
      if (sw.i < 0 || shown.moves.length < sw.n || b[sw.i] !== sw.c) return;
      el("circle", { cx: PAD + (sw.i % N) * CELL, cy: PAD + ((sw.i / N) | 0) * CELL, r: R + 2.2, fill: "none", stroke: "#b8322a", "stroke-width": 2.2, "stroke-dasharray": "4 2" }, svg);
    });
    if (A) lastMv.captured.forEach((i, k) => { // 따낸 돌: 살짝 들려 사라짐
      const cx = PAD + (i % N) * CELL, cy = PAD + ((i / N) | 0) * CELL, grp = el("g", { "pointer-events": "none" }, svg);
      if (D3) el("circle", { cx, cy: cy + 2, r: R, fill: lastMv.c === 2 ? "#000" : "#a59d8e" }, grp);
      el("circle", { cx, cy, r: R, fill: lastMv.c === 2 ? "url(#prB)" : "url(#prW)" }, grp);
      BM.lift(grp, k, A);
    });
    if (sc) for (let i = 0; i < N * N; i++) if (sc.owner[i] && (!b[i] || deadSet.has(i))) {
      const cx = PAD + (i % N) * CELL, cy = PAD + ((i / N) | 0) * CELL;
      el("rect", { x: cx - 5, y: cy - 5, width: 10, height: 10, fill: sc.owner[i] === 1 ? "#1a1a1a" : "#f7f3ea", stroke: "#3b2a14", "stroke-width": .8 }, svg);
      if (b[i] && deadSet.has(i)) deadMark(cx, cy); // 사석 × 는 집 칸 위에(QA v0.4.15 — 칸이 × 를 덮어 범례 「× = 사석」 이 안 보였음)
    }
    const jov = jd && (jdNow ? svg : el("g", { opacity: .4, "pointer-events": "none" }, svg)), LY = layers(); // 옛 판이면 한 묶음으로 흐리게
    if (jd) for (let i = 0; i < N * N; i++) { // 형세판단: 영역(네모 크기 = 확신) · 죽은 돌 ×
      const cx = PAD + (i % N) * CELL, cy = PAD + ((i / N) | 0) * CELL, o = jd.own[i], svg = jov;
      if (!jdNow && (jd.dead.has(i) ? !b[i] : b[i])) continue; // 그 뒤 돌이 놓이거나 따내진 점은 건너뜀
      if (LY.land && !(b[i] && !jd.dead.has(i))) {
      // 땅(12-05 관전 3단계): 기호 대신 칸을 반투명으로 칠함 — 진할수록 확실(소유 확률 = 투명도), 미정은 주황 점선 테두리
      const u = jd.unc && jd.unc.has(i), a = Math.min(1, Math.abs(o)), dash = u ? { stroke: "#d8781a", "stroke-width": 1.3, "stroke-dasharray": "3 2" } : {};
      if (a > .2) el("rect", Object.assign({ x: cx - CELL / 2 + .6, y: cy - CELL / 2 + .6, width: CELL - 1.2, height: CELL - 1.2, rx: 2, fill: o > 0 ? "#1a1a1a" : "#fbf8f0", "fill-opacity": (u ? .1 : .18) + .34 * a }, dash), svg);
      else if (u) el("rect", Object.assign({ x: cx - CELL / 2 + .6, y: cy - CELL / 2 + .6, width: CELL - 1.2, height: CELL - 1.2, rx: 2, fill: "rgba(216,120,26,.12)" }, dash), svg); // 흔들림만 큰 빈 점
      }
      if (LY.dead && jd.dead.has(i)) el("path", { d: `M${cx - 6} ${cy - 6}L${cx + 6} ${cy + 6}M${cx + 6} ${cy - 6}L${cx - 6} ${cy + 6}`, stroke: "#b8322a", "stroke-width": 2.4 }, svg);
    }
    const pvm = advice && advice.moves && advice.n === g.moves.length && view === null && !scoring && pvShow >= 0 ? advice.moves[pvShow] : null;
    if (pvm) (pvm.pv || []).slice(0, 10).forEach((i, k) => { // 수순 미리보기: 반투명 돌 + 차례 숫자
      if (i < 0 || b[i]) return;
      const cx = PAD + (i % N) * CELL, cy = PAD + ((i / N) | 0) * CELL, blk = (advice.c === 1) === (k % 2 === 0);
      el("circle", { cx, cy, r: R, fill: blk ? "url(#prB)" : "url(#prW)", opacity: .72 }, svg);
      el("text", { x: cx, y: cy + 4.5, fill: blk ? "#fff" : "#111", "font-size": 13, "font-weight": 700, "text-anchor": "middle" }, svg).textContent = k + 1;
    });
    else if (LY.cand && advice && advice.moves && advice.n === g.moves.length && view === null && !scoring) advice.moves.slice(0, 3).forEach((m, k) => { // 추천 수 위 3개 — 테두리 = 둘 차례 색(누구의 후보인지)
      if (m.i < 0) return;
      const cx = PAD + (m.i % N) * CELL, cy = PAD + ((m.i / N) | 0) * CELL, tc = (advice.c || g.toPlay) === 1 ? "#111" : "#fff";
      // 1 · 2순위는 다르게(12-05 사용자 요청): 1 = 큰 빨간 원 + 별 꼭지(12-06 사용자 요청 U1: 금색 → 빨강), 2 = 중간 청색 원, 3 = 작은 초록 원. 초기 참고(탐색 적음)는 옅은 점선
      // U6 판: 2 · 3순위 = 흰 원 + 먹 테 + 먹 숫자(빨강은 1순위만), 별 꼭지 없음
      const RK = U6 ? [{ r: 13.5, f: "#d23a2e", fs: 15 }, { r: 12, f: "#fffdf8", fs: 13.5, ink: 1 }, { r: 11, f: "#fffdf8", fs: 12.5, ink: 1 }][Math.min(k, 2)]
        : [{ r: 13.5, f: "#d23a2e", fs: 15 }, { r: 12, f: "#3f6fb5", fs: 13.5 }, { r: 10, f: "rgba(31,95,74,.7)", fs: 12 }][Math.min(k, 2)];
      el("circle", { cx, cy, r: RK.r, fill: RK.f, "fill-opacity": m.low ? .35 : .95, stroke: RK.ink ? "#2a2622" : tc, "stroke-width": RK.ink ? 1.6 : k ? 2 : 2.6, ...(m.low ? { "stroke-dasharray": "3 2" } : {}) }, svg);
      if (!k && !m.low && !U6) el("path", { d: `M${cx} ${cy - RK.r - 6}l2 4.2 4.6.5-3.4 3.1 1 4.5-4.2-2.4-4.2 2.4 1-4.5-3.4-3.1 4.6-.5z`, fill: "#f6d873", stroke: "#7a5a10", "stroke-width": .8 }, svg); // 1순위 별
      el("text", { x: cx, y: cy + RK.fs * .36, fill: RK.ink ? "#1f1b17" : "#fff", "font-size": RK.fs, "font-weight": 800, "text-anchor": "middle" }, svg).textContent = k + 1;
      if (m.winB != null) { // 원 아래 작은 글씨로 둘 차례 쪽 승률 %(12-06 사용자 요청 U2)
        const w = (advice.c || g.toPlay) === 1 ? m.winB : 1 - m.winB, t = Math.round(w * 100) + "%", y = cy + RK.r + 7.5;
        el("rect", { x: cx - 11.5, y: y - 6.8, width: 23, height: 9, rx: 2.5, fill: "rgba(255,255,255,.85)", stroke: "rgba(0,0,0,.25)", "stroke-width": .5 }, svg);
        el("text", { x: cx, y: y, fill: "#222", "font-size": 7.5, "font-weight": 700, "text-anchor": "middle" }, svg).textContent = t;
      }
    });
    if (vnum) vnum.forEach((k, i) => { if (!b[i]) return; // 변화도 차례 숫자(따내져 없어진 돌은 건너뜀)
      const cx = PAD + (i % N) * CELL, cy = PAD + ((i / N) | 0) * CELL;
      el("text", { x: cx, y: cy + 4.5, fill: b[i] === 1 ? "#fff" : "#111", "font-size": 13, "font-weight": 700, "text-anchor": "middle" }, svg).textContent = k;
    });
    if (vReal >= 0) {
      const cx = PAD + (vReal % N) * CELL, cy = PAD + ((vReal / N) | 0) * CELL;
      el("circle", { cx, cy, r: 12, fill: "none", stroke: "#b8322a", "stroke-width": 2.6, "stroke-dasharray": "4 3" }, svg);
      if (!b[vReal]) el("path", { d: `M${cx - 5} ${cy - 5}L${cx + 5} ${cy + 5}M${cx + 5} ${cy - 5}L${cx - 5} ${cy + 5}`, stroke: "#b8322a", "stroke-width": 2.2 }, svg);
    }
    marks.forEach(m => {
      if (vnum && m.kind === "best") return; // 변화도 중에는 1 번 돌이 곧 추천 수
      const cx = PAD + (m.i % N) * CELL, cy = PAD + ((m.i / N) | 0) * CELL, col = m.kind === "best" ? "#1f7a4a" : m.kind === "try" ? "#2456a6" : "#b8322a";
      el("circle", { cx, cy, r: 11, fill: "none", stroke: col, "stroke-width": 3, "stroke-dasharray": m.kind === "played" ? "4 3" : "" }, svg);
    });
    if (ghost >= 0 && view === null) {
      const cx = PAD + (ghost % N) * CELL, cy = PAD + ((ghost / N) | 0) * CELL;
      // 십자 안내선 — 작은 화면에서 고른 줄 · 칸이 한눈에 보이게
      el("path", { d: `M${PAD} ${cy}H${PAD + (N - 1) * CELL}M${cx} ${PAD}V${PAD + (N - 1) * CELL}`, stroke: "#b8322a", "stroke-width": 1.6, opacity: .55, "pointer-events": "none" }, svg);
      el("circle", { cx, cy, r: R, fill: g.toPlay === 1 ? "url(#prB)" : "url(#prW)", opacity: .55 }, svg);
      el("circle", { cx, cy, r: R + 2, fill: "none", stroke: "#b8322a", "stroke-width": 2, "stroke-dasharray": "3 3" }, svg);
    }
    if (cursor >= 0 && document.activeElement === svg) {
      const cx = PAD + (cursor % N) * CELL, cy = PAD + ((cursor / N) | 0) * CELL;
      el("rect", { x: cx - 13, y: cy - 13, width: 26, height: 26, fill: "none", stroke: "#b8322a", "stroke-width": 2 }, svg);
    }
    if (window.Board25D) Board25D.hits(svg, N, PAD, CELL);
    fresh = -1;
  }

  // k 수까지 둔 판(지난 수 보기 · 복기)
  function gameAt(k, from) {
    const f = from || g, x = new GB.Game({ size: f.N, handicap: f.handicap, komi: f.komi, setup: f.setup, toPlay: f.moves.length ? f.moves[0].c : f.toPlay });
    f.moves.slice(0, k).forEach(m => { x.toPlay = m.c; if (m.i < 0) x.pass(); else if (x.play(m.i).err) x.play(m.i, true); });
    return x;
  }

  function say(t, cls) { msgEl.textContent = t; msgEl.title = t; msgEl.className = "msg " + (cls || ""); }
  const vsAI = () => S.opp === "ai" || S.opp === "web";
  // AI 대 AI 관전(2026-11-29): 흑 · 백 AI 를 따로 고른다 — S.aiB · S.aiW = "web:1d"(브라우저 AI) | "ai:pro"(KataGo), S.speed = 수 사이 쉼(ms)
  const ava = () => S.opp === "aivai";
  // 세기(2026-11-29): 9급~5단. KataGo 는 다리가 알려 주는 목록(engine.ranks — 새 다리면 프로 · 최강까지), 브라우저 AI 는 9급~5단
  const RANKS = ["9k", "8k", "7k", "6k", "5k", "4k", "3k", "2k", "1k", "1d", "2d", "3d", "4d", "5d"], KG_ONLY = ["pro", "max"];
  const rankName = r => r === "pro" ? "프로" : r === "max" ? "최강" : String(r).replace("k", "급").replace("d", "단");
  const kgRanks = () => (engine.ranks && engine.ranks.length ? engine.ranks : ["5k", "4k", "3k", "2k", "1k", "1d", "2d"]);
  const fitRank = (eng, r) => eng === "web" ? (RANKS.includes(r) ? r : "5d") : (kgRanks().includes(r) ? r : kgRanks().includes("1d") ? "1d" : kgRanks()[0]);
  function sideAI(c) {
    if (!ava()) return { eng: S.opp, rank: fitRank(S.opp, S.rank) };
    const [e, r] = String((avaSides ? avaSides[c - 1] : c === 1 ? S.aiB : S.aiW) || "web:1d").split(":"), eng = e === "ai" && aiReady() ? "ai" : "web";
    return { eng, rank: fitRank(eng, r) };
  }
  // ── 연속 대국(12-05 관전 4단계): 같은 두 AI 를 N판, 판마다 흑백을 바꿔 둠 → 엔진별 승 · 흑/백 승 · 평균 집 차이 · 평균 수 · 엔진 판(버전)을 남김.
  //   지금 리그 bj.league.cur, 끝난 리그 bj.league.log(최근 20). A = 처음 흑, B = 처음 백. 판마다 [흑, 백] 은 avaSides 로 고정(끝난 뒤 이름이 바뀌지 않게)
  const LKEY = "bj.league.cur", LLOG = "bj.league.log";
  let avaSides = null, lgId = null, lgTimer = 0;
  const lgCur = () => store.get(LKEY, null);
  const lgPair = (L, k) => k % 2 === 0 ? [L.a, L.b] : [L.b, L.a];
  const aiText = v => { const [e, r] = String(v).split(":"); return (e === "ai" ? "KataGo " : "브라우저 AI ") + rankName(r); };
  function lgStart() {
    const L = { id: Date.now(), d: ymd(new Date()), a: S.aiB, b: S.aiW, size: S.size, handicap: S.handicap >= 2 ? S.handicap : 0, total: +S.leagueN, games: [],
      ver: { kata: aiReady() ? String(engine.version || "KataGo") : "", web: "b10c128 작은 신경망" + (webBackend ? " · " + webBackend : "") } };
    store.set(LKEY, L); return L;
  }
  function lgEnd(L, stopped) { if (stopped) L.stopped = true; L.done = true; const log = store.get(LLOG, []); log.unshift(L); store.set(LLOG, log.slice(0, 20)); store.del(LKEY); }
  function lgRecord() { // 끝난 판 하나를 지금 리그에 더함
    const L = lgCur(); if (!L || L.id !== lgId || !g || !g.over) return null;
    const bA = L.games.length % 2 === 0, o = g.over, wAB = o.winner ? ((o.winner === 1) === bA ? "A" : "B") : null;
    L.games.push({ bA, w: wAB, how: o.how, diff: o.score ? Math.abs(o.score.diff) : null, moves: g.moves.length, text: o.text });
    if (L.games.length >= L.total) lgEnd(L); else store.set(LKEY, L);
    return L;
  }
  function lgStat(L) {
    const z = () => ({ win: 0, winB: 0, winW: 0, nB: 0, nW: 0, mg: 0, mgN: 0, res: 0 }), st = { A: z(), B: z() };
    let mv = 0;
    L.games.forEach(x => {
      st.A[x.bA ? "nB" : "nW"]++; st.B[x.bA ? "nW" : "nB"]++; mv += x.moves;
      if (!x.w) return;
      const w = st[x.w], asB = (x.w === "A") === x.bA; w.win++; w[asB ? "winB" : "winW"]++;
      if (x.diff != null) { w.mg += x.diff; w.mgN++; } else w.res++;
    });
    return { st, mv: L.games.length ? Math.round(mv / L.games.length) : 0 };
  }
  function lgHtml(L) {
    const { st, mv } = lgStat(L), n = L.games.length, row = (k, v) => { const x = st[k]; return `<tr><th>${esc(aiText(v))}</th><td><b>${x.win}</b>/${n}</td><td>${x.winB}/${x.nB}</td><td>${x.winW}/${x.nW}</td><td>${x.mgN ? (x.mg / x.mgN).toFixed(1) + "집" : "—"}${x.res ? ` · 불계 ${x.res}` : ""}</td></tr>`; };
    return `<p><b>연속 대국 ${n}/${L.total}판</b> <small>${L.size}줄 ${L.handicap ? L.handicap + "점" : "호선"} · 판마다 흑백 바꿈 · 평균 ${mv}수${L.stopped ? " · 중간에 그만둠" : ""}</small></p>` +
      `<table class="pr-lg"><thead><tr><th>AI</th><th>승</th><th>흑일 때</th><th>백일 때</th><th>이긴 판 평균 차</th></tr></thead><tbody>${row("A", L.a)}${row("B", L.b)}</tbody></table>` +
      (n ? `<p class="sub">${L.games.map((x, k) => `${k + 1}. 흑 ${esc(aiText(x.bA ? L.a : L.b))} — ${esc(x.text)} (${x.moves}수)`).join("<br>")}</p>` : "") +
      `<p class="sub">엔진: ${esc([L.ver.kata, L.ver.web].filter(Boolean).join(" · "))} · ${L.d}</p>`;
  }
  function renderLeague() {
    const box = ui.league; if (!box) return;
    const C = lgCur(), L = lgId ? (C && C.id === lgId ? C : store.get(LLOG, []).find(x => x.id === lgId) || null) : null;
    if (!L || !g) { box.hidden = true; return; }
    box.hidden = false;
    const next = !L.done && g.over;
    box.innerHTML = lgHtml(L) + `<div class="row">${next ? `<button class="btn pr-place" type="button" data-lg="next">다음 판 바로</button>` : ""}${!L.done ? `<button class="btn" type="button" data-lg="stop">연속 대국 그만</button>` : ""}</div>` +
      (next ? `<p class="sub">5초 뒤 다음 판(색 바꿈)을 저절로 시작해요.</p>` : "");
    box.querySelectorAll("[data-lg]").forEach(b => b.addEventListener("click", () => {
      clearTimeout(lgTimer); const X = lgCur();
      if (b.dataset.lg === "next") { if (X && X.id === lgId) newGame({ league: X }); }
      else { if (X && X.id === lgId) lgEnd(X, true); say("연속 대국 그만 — 지금까지 결과는 로비 「엔진 대결 기록」에"); renderLeague(); }
    }));
  }
  function renderLeagueLog(box) { // 로비(관전): 엔진 대결 기록 — 지난 연속 대국들
    const log = store.get(LLOG, []), C = lgCur();
    const d = h("details", "pr-lglog"); d.open = !!(C || log.length);
    d.innerHTML = `<summary>엔진 대결 기록 (${log.length + (C ? 1 : 0)}번)</summary>` +
      `<p class="sub">「1단 · 5급」 같은 세기는 같은 급수의 KataGo 사람 흉내와 두어 맞춘 <b>난이도 이름</b>이에요(공인 기력 아님). 「연속 대국」으로 흑백을 바꿔 여러 판 두면 두 AI 를 직접 비교할 수 있어요.</p>` +
      (C ? `<div class="pr-lgitem">${lgHtml(C)}<p class="sub">끝나지 않은 연속 대국 — <button class="btn" type="button" data-lgl="go">이어서 다음 판</button> <button class="btn" type="button" data-lgl="stop">그만</button></p></div>` : "") +
      log.slice(0, 5).map(L => `<div class="pr-lgitem">${lgHtml(L)}</div>`).join("") +
      (log.length ? `<button class="btn" type="button" data-lgl="clear">기록 지우기</button>` : "");
    d.addEventListener("click", e => {
      const b = e.target.closest("[data-lgl]"); if (!b) return;
      const k = b.dataset.lgl, X = lgCur();
      if (k === "go" && X) { S.opp = "aivai"; newGame({ league: X }); }
      else if (k === "stop" && X) { lgEnd(X, true); renderSetup(); }
      else if (k === "clear" && window.confirm("엔진 대결 기록을 지울까요?")) { store.del(LLOG); renderSetup(); }
    });
    box.appendChild(d);
  }
  const aiName = c => { const a = sideAI(c == null ? 3 - me : c); return (a.eng === "web" ? "브라우저 AI " : "KataGo ") + rankName(a.rank); };
  let failInfo = null; // KataGo 가 수를 못 냈을 때 { text(우리말), raw(원문) } — 판 옆 「KataGo 꺼짐」 칸(12-05 QA P1-3)
  let paused = false, aiFail = false; // aiFail: AI 가 수를 못 냄 → 그때만 「AI 다시 두기」(AI 대 AI 에서 수마다 단추가 들락거려 줄이 흔들리던 것 막음)
  const isAiTurn = () => !!g && !g.over && !scoring && (ava() ? !paused : vsAI() && g.toPlay !== me);
  // AI 사범 캐릭터(sabeom_face.js): AI 가 두는 쪽이면 { name, title, rank, … }, 사람이면 null
  const SF = window.SabeomFace;
  const charOf = c => { if (!SF || !(ava() || (vsAI() && c !== me))) return null; const a = sideAI(c), ch = SF.baduk(a.rank, a.eng), SB = window.Sabeom;
    return SB && SB.pick && g ? SB.dress(ch, SB.pick({ vsAI: vsAI(), rank: a.rank, size: g.N, handicap: g.handicap })) : ch; };   // 수련장에서 고른 사범의 판이면 그 사범 얼굴
  const callName = c => { const ch = charOf(c); return ch ? ch.name : nameOf(c); };   // 안내 줄에서 부르는 이름(사범 이름)
  const nameOf = c => ava() ? aiName(c) : vsAI() ? (c === me ? "나" : aiName(c)) : (g.meta && (c === 1 ? g.meta.black : g.meta.white)) || CNAME(c);

  // ── 착점
  const ERR = {
    occupied: "이미 돌이 있는 자리예요.",
    ko: "패예요 — 바로 되따낼 수 없어요. 다른 곳(팻감)을 먼저 두세요.",
    suicide: "스스로 활로를 다 막는 수(자충)는 둘 수 없어요.",
    superko: "같은 판 모양이 되풀이되는 수(동형 반복)는 둘 수 없어요."
  };
  function pointFromEvent(e) {
    const hit = e.target.getAttribute && e.target.getAttribute("data-i"); if (hit != null) return +hit; // 입체: 눌린 칸이 곧 자리
    const pt = svg.createSVGPoint(); pt.x = e.clientX; pt.y = e.clientY;
    const p = pt.matrixTransform(svg.getScreenCTM().inverse()), N = g.N;
    const x = Math.round((p.x - PAD) / CELL), y = Math.round((p.y - PAD) / CELL);
    return x < 0 || y < 0 || x >= N || y >= N ? -1 : y * N + x;
  }
  function onPoint(i) {
    if (!g || i < 0) return;
    if (scoring) { // 계가: 누른 돌 무리를 사석 ↔ 산 돌(죽은 돌을 가리는 동안 · 관전은 손대지 않음)
      if (scoreWait || ava()) return;
      const grp = g.areaGroupAt(i); if (!grp.length) return;
      const on = !scoring.has(grp[0]); grp.forEach(k => on ? scoring.add(k) : scoring.delete(k));
      clack(true); drawBoard(); renderScore(); return;
    }
    if (quiz && view === quiz.t) { quizPick(i); return; }
    if (vari && view === vari.t) { say("변화도 보는 중 — 복기 칸의 ◀ ▶ 로 수순을 넘기거나 [닫기]"); return; }
    if (view !== null) { say("지난 수 보는 중 — ⏭ 로 끝 수에 가면 이어 둠"); return; }
    if (g.over) { say("대국 끝 — 옆 칸의 [복기 시작]으로 큰 손해 수를 짚어 보세요"); return; }
    if (ava()) { say("AI 끼리 두는 판 — ⏸ 멈춤 · ◀ ▶ 지난 수"); return; }
    if (busy || isAiTurn()) { say("상대 생각 중…"); return; }
    const r = g.tryPlay(i, g.toPlay);
    if (r.err) { say(ERR[r.err] || "둘 수 없는 자리예요.", "no"); ghost = -1; drawBoard(); renderConfirm(); return; }
    if (S.confirm && ghost !== i) { ghost = i; drawBoard(); renderConfirm(); say(`${GB.label(i, g.N)} 에 둘까? 한 번 더 누르거나 [여기 착점]`); return; }
    commit(i);
  }
  function commit(i) {
    const r = g.play(i); if (r.err) return;
    ghost = -1; fresh = i; knock(); capSound(r.captured.length);
    if (r.captured.length) say(`${CNAME(3 - g.toPlay)} ${GB.label(i, g.N)} — ${r.captured.length}점 따냄`);
    else say(`${g.moves.length}수 ${CNAME(3 - g.toPlay)} ${GB.label(i, g.N)}`);
    afterMove();
  }
  function doPass() {
    if (!g || g.over || scoring || busy || isAiTurn() || view !== null || ava()) return;
    const c = g.toPlay, r = g.pass(); ghost = -1;
    say(`${CNAME(c)} 쉼.` + (r.bothPassed ? "" : " 상대도 쉬면 계가로 넘어갑니다."));
    if (r.bothPassed) return enterScoring();
    afterMove();
  }
  function afterMove() {
    persist(); renderAll();
    if (ava()) avaEval();
    if (isAiTurn()) {
      if (ava()) { const id = gameId; setTimeout(() => { if (id === gameId && isAiTurn() && !busy && view === null) aiMove(); }, SPD(S.speed)); }
      else aiMove();
    } else startClock();
  }

  // ── 관전 돌 던지기(12-05 관전 2단계): 한쪽 승률이 3% 아래로 10수 넘게 이어지면 그쪽 차례에 돌을 던짐(로비 「돌 던지기」 끄면 끝까지). 95% 넘게 기울면 판 아래 [끝내기].
  //   판 크기 × 2 수 전에는 보지 않음(포석 짐작은 흔들림)
  const RES_W = .03, RES_N = 10;
  // 승률 계열(12-05 QA P1-1 — 한 판 안에서는 한 출처): wr.pts = 수 번호 → { w(흑 승률), src, pri }.
  //   KataGo 다리가 있으면 KataGo 값만 모은다(관전에선 형세판단을 안 켜도 읽기 줄이 수마다 짧게 읽음 — 「짐작」). 다리가 없을 때만 브라우저 AI 값.
  //   같은 수에 더 믿을 값이 늦게 오면 덮어씀: 브라우저 AI 0 < KataGo 조언 1 < KataGo 짐작 2 < KataGo 형세판단 3 — 형세 칸 · 툴바 · 그래프 머리가 같은 값.
  //   툴바 승률 · 그래프 · 승부처 · 돌 던지기 카운터가 모두 이 계열만 본다(예전엔 툴바 · 던지기가 브라우저 AI, 그래프는 수마다 출처가 섞여 가짜 급변 · 승부처가 쏟아졌음)
  // 승부처: 같은 출처의 이웃한 두 점(2수 안)이 20%p 넘게 다르면. 출처가 다르거나 값이 없는 수는 보류. 판 초반(9줄 10수 · 13줄 20수 · 19줄 30수까지)은 안 봄
  const SWING = .2, swingFrom = N => N <= 9 ? 10 : N <= 13 ? 20 : 30;
  const WR_PRI = { advice: 1, eval: 2, judge: 3 };
  let wr = { gid: -1 };
  const wrNew = () => ({ gid: gameId, pts: new Map(), swings: [] });
  const wrSrc = () => aiReady() && !oldBridge ? "KataGo" : webOK() ? "브라우저 AI" : ""; // 지금 계열을 채우는 출처
  const wrKeys = () => [...wr.pts.keys()].sort((a, b) => a - b);
  function wrAdd(n, winB, src, kind) {
    if (!g || winB == null || !isFinite(winB)) return;
    if (wr.gid !== gameId) wr = wrNew();
    const pri = src === "KataGo" ? WR_PRI[kind] || 2 : 0, had = wr.pts.get(n);
    if (had && had.pri >= pri) return;
    if (!had && src !== "KataGo" && wrSrc() === "KataGo") return; // KataGo 가 채우는 판에 브라우저 값은 넣지 않음(섞어 그리지 않기)
    wr.pts.set(n, { w: winB, src, pri });
    wrSwings(n);
    avaTally(); renderWr(); renderDock();
  }
  // 승부처를 계열 전체에서 다시 셈(값이 덮어써져도 맞게). 새로 생긴 것이 지금 판 언저리면 알림 · 「멈추고 조언」
  function wrSwings(n, quiet) {
    const ks = wrKeys(), old = wr.swings, out = [], from = swingFrom(g.N);
    for (let k = 1; k < ks.length; k++) {
      const t = ks[k], a = wr.pts.get(ks[k - 1]), b = wr.pts.get(t);
      if (a.src !== b.src || t - ks[k - 1] > 2 || t <= from) continue;
      const d = b.w - a.w; if (Math.abs(d) < SWING) continue;
      const mv = g.moves[t - 1]; out.push({ n: t, i: mv ? mv.i : -1, c: mv ? mv.c : 0, d, a: a.w });
    }
    wr.swings = out;
    const key = x => x.n + ":" + Math.round(x.d * 100), changed = old.map(key).join() !== out.map(key).join();
    const sw = out.find(x => (x.n === n || x.n === n + 1) && !old.some(o => o.n === x.n));
    if (sw && !quiet && sw.c && view === null && g.moves.length - sw.n <= 3) {
      say(`승부처 — ${sw.n}수 ${sideTag(sw.c)} ${sw.i < 0 ? "쉼" : GB.label(sw.i, g.N)}: 흑 승률 ${pct(sw.a)} → ${pct(sw.a + sw.d)} (${sw.d > 0 ? "+" : ""}${Math.round(sw.d * 100)}%p)`, "no");
      if (ava() && S.swingStop === "on" && !paused && !g.over) { paused = true; advAsk = true; say(`승부처에서 멈춤 — ${sw.n}수 ${sideTag(sw.c)} ${sw.i < 0 ? "쉼" : GB.label(sw.i, g.N)}(흑 승률 ${sw.d > 0 ? "+" : ""}${Math.round(sw.d * 100)}%p). ◀ 로 앞 판 · AI 조언 탭에 다음 추천 수 · Space 로 이어 보기`, "no"); renderAll(); }
    }
    if (changed && !quiet) drawBoard();
  }
  function renderWr() {
    const box = ui.wr; if (!box) return;
    const ok = g && wr.gid === gameId && wr.pts.size >= 2;
    box.hidden = !ok; if (!ok) return;
    const n = Math.max(g.moves.length, 10), W = 320, H = 72, x = t => 6 + (W - 12) * t / n, y = w => 5 + (H - 10) * (1 - w);
    const ks = wrKeys(), lastN = ks[ks.length - 1], last = wr.pts.get(lastN), cur = view === null ? g.moves.length : view;
    // 출처가 바뀐 곳(다리가 꺼져 브라우저 AI 로 바꾼 판 등)은 선을 끊어 그림 — 서로 다른 출처를 한 선으로 잇지 않음
    const runs = []; ks.forEach(k => { const p = wr.pts.get(k), r = runs[runs.length - 1]; if (r && r.src === p.src) r.ks.push(k); else runs.push({ src: p.src, ks: [k] }); });
    const pts = r => r.ks.map(k => `${x(k).toFixed(1)},${y(wr.pts.get(k).w).toFixed(1)}`).join(" ");
    const area = r => `${x(r.ks[0]).toFixed(1)},${y(.5)} ${pts(r)} ${x(r.ks[r.ks.length - 1]).toFixed(1)},${y(.5)}`;
    const mixed = runs.length > 1 ? ` · 출처 바뀜(${[...new Set(runs.map(r => r.src))].join("→")})` : "";
    // U4(12-07): 위 = 「흑 승률」 + 큰 숫자, 아래 = 수 · 출처 · ○ 승부처 n [?](누르면 풀이)
    const helpOn = box.dataset.help === "1";
    box.innerHTML = `<p class="pr-wr-h"><b>흑 승률</b><span class="pr-wr-big">${pct(last.w)}</span></p>` +
      `<svg viewBox="0 0 ${W} ${H}" data-w="${W}" data-n="${n}" role="img" aria-label="수마다 흑 승률 그래프 — 누르면 그 수로">` +
      `<rect width="${W}" height="${H}" rx="4" fill="rgba(185,165,127,.15)"/><clipPath id="wrUp"><rect width="${W}" height="${y(.5)}"/></clipPath><clipPath id="wrDn"><rect y="${y(.5)}" width="${W}" height="${H}"/></clipPath>` +
      runs.map(r => `<polygon points="${area(r)}" fill="rgba(26,26,26,.32)" clip-path="url(#wrUp)"/><polygon points="${area(r)}" fill="rgba(247,243,234,.85)" stroke="rgba(0,0,0,.12)" clip-path="url(#wrDn)"/>`).join("") +
      `<line x1="6" x2="${W - 6}" y1="${y(.5)}" y2="${y(.5)}" stroke="#b9a57f" stroke-dasharray="3 3"/>` +
      runs.map(r => `<polyline points="${pts(r)}" fill="none" stroke="currentColor" stroke-width="1.6"${r.src !== last.src ? ' stroke-dasharray="2 2" opacity=".55"' : ""}/>`).join("") +
      wr.swings.map(sw => wr.pts.has(sw.n) ? `<circle cx="${x(sw.n)}" cy="${y(wr.pts.get(sw.n).w)}" r="3.6" fill="var(--card, #fffdf8)" stroke="currentColor" stroke-width="1.5"><title>${sw.n}수 승부처 ${sw.d > 0 ? "+" : ""}${Math.round(sw.d * 100)}%p</title></circle>` : "").join("") +
      `<circle cx="${x(lastN)}" cy="${y(last.w)}" r="3.4" fill="currentColor"/>` +
      `<text x="9" y="13" font-size="9.5" fill="currentColor" opacity=".6">흑 유리</text><text x="9" y="${H - 6}" font-size="9.5" fill="currentColor" opacity=".6">백 유리</text>` +
      `<line x1="${x(cur)}" x2="${x(cur)}" y1="3" y2="${H - 3}" stroke="#b8322a" stroke-width="1.1"/></svg>` +
      `<p class="pr-wr-f"><small>${lastN}수 · ${esc(last.src)}${mixed}</small><span>${wr.swings.length ? `○ 승부처 ${wr.swings.length}` : "승부처 없음"} <button class="pr-help" type="button" data-wrhelp aria-expanded="${helpOn}" aria-label="승부처 도움말">?</button></span></p>` +
      (helpOn ? `<p class="pr-tip">승부처 — 승률이 크게 바뀐 수(○, 판 위엔 빨간 점선 고리). 그래프를 누르면 그 수로 가요.</p>` : "");
  }
  // 돌 던지기 카운터 — 계열의 마지막 값에서 거꾸로, 같은 출처 · 같은 쪽 3% 아래가 이어진 첫 수부터 센 수(값이 없는 수는 앞 값이 이어진 것으로)
  let avaEv = { gid: -1 };
  function avaTally() {
    if (!ava() || !g || wr.gid !== gameId || !wr.pts.size) return;
    const lowOf = w => w < RES_W ? 1 : w > 1 - RES_W ? 2 : 0, ks = wrKeys(), n = ks[ks.length - 1], p = wr.pts.get(n), low = lowOf(p.w);
    let from = n;
    if (low) for (let k = ks.length - 2; k >= 0; k--) { const q = wr.pts.get(ks[k]); if (q.src !== p.src || lowOf(q.w) !== low) break; from = ks[k]; }
    const run = low ? n - from + 1 : 0, late = n >= g.N * 2;
    avaEv = { gid: gameId, n, winB: p.w, src: p.src, low, run, lose: late && Math.abs(p.w - .5) >= .45 ? (p.w < .5 ? 1 : 2) : 0, due: late && S.avaEnd !== "off" && run >= RES_N ? low : 0 };
  }
  // 관전 수마다: KataGo 가 계열을 채우면 읽기 줄(anaKick 「짐작」)에 맡기고, 아니면 브라우저 AI 가치 머리(한 번 몇 ms)
  async function avaEval() {
    if (!ava() || !g || g.over || scoring) return;
    if (wrSrc() !== "브라우저 AI") return;
    const n = g.moves.length, id = gameId;
    try {
      await getWorker("ana"); if (id !== gameId || !g || g.moves.length !== n) return;
      const x = gameAt(n), [r] = await webEval([posOf(x)]);
      if (id !== gameId || !g || g.over) return;
      wrAdd(n, x.toPlay === 1 ? r.win : r.loss, "브라우저 AI");
    } catch (e) { /* 다음 수에 */ }
  }
  function renderDock() {
    if (!g || !ui.speed) return;
    const on = ava() && !g.over && !scoring, A = ui.acts, ev = avaEv.gid === gameId && avaEv.n >= 0 ? avaEv : null;
    ui.speed.hidden = !on;
    ui.speed.querySelectorAll("[data-speed]").forEach(b => { const v = +b.dataset.speed === SPD(S.speed); b.classList.toggle("on", v); b.setAttribute("aria-pressed", v); });
    A.finish.hidden = !(on && ev && ev.lose);
    if (!A.finish.hidden) A.finish.textContent = `끝내기 — ${CNAME(ev.lose)} 돌 던짐`;
    ui.eval.hidden = !(on && ev);
    if (!ui.eval.hidden) ui.eval.textContent = `${ev.n}수 흑 승률 ${pct(ev.winB)} · ${ev.src}${ev.run && S.avaEnd !== "off" ? ` · ${CNAME(ev.low)} 3% 아래 ${Math.min(ev.run, RES_N)}/${RES_N}수` : ""}`;
  }
  // 생각 시간(두 엔진 같은 꼴로 선수 칸에): think[c] = 마지막 수에 걸린 ms
  const think = {}; let tlog = []; // tlog[수 번호 - 1] = 그 수에 걸린 ms(복기의 흑/백 평균 생각 시간)
  const secText = ms => ms < 1000 ? Math.round(ms) + "ms" : (ms / 1000).toFixed(1) + "초";
  const engShort = c => sideAI(c).eng === "web" ? "브라우저" : "KataGo";
  const sideTag = c => ava() ? `${CNAME(c)}(${engShort(c)})` : CNAME(c);

  // ── AI 차례
  let resWait = ""; // 돌 던지기 경계에서 값을 기다린 판:수(한 번만)
  async function aiMove() {
    if (!g || busy) return;
    // 돌 던지기 경계(12-05 QA P1-1): 카운터가 8 이상인데 KataGo 값이 앞 수까지 안 왔으면, 진 쪽 차례에 그 값을 잠깐(10초까지) 기다림 —
    //   읽기가 착수보다 늦어 한 차례 늦게(11수째) 던지던 것을 정확히 10수째로
    if (ava() && avaEv.gid === gameId && S.avaEnd !== "off" && avaEv.low === g.toPlay && avaEv.run >= RES_N - 2 && avaEv.n < g.moves.length && wrSrc() === "KataGo" && !paused && view === null && resWait !== gameId + ":" + g.moves.length) {
      const id = gameId, n = g.moves.length; resWait = id + ":" + n; busy = true; anaKick();
      for (let t = 0; t < 40 && id === gameId && g && !g.over && !wr.pts.has(n); t++) await sleep(250);
      busy = false; if (id !== gameId || !g || g.over) return;
      return aiMove();
    }
    if (ava() && avaEv.gid === gameId && avaEv.due && avaEv.due === g.toPlay && !paused && view === null) { // 관전 돌 던지기
      const c = g.toPlay; g.resign(c);
      const why = `${sideTag(c)} 돌을 던짐 — ${CNAME(c)} 승률 ${Math.round(RES_W * 100)}% 아래가 ${avaEv.run}수 이어짐`; endGame(); say(`${g.over.text} · ${why}`, "ok"); return;
    }
    aiFail = false;
    const A = sideAI(g.toPlay);
    // KataGo 로 고른 쪽인데 다리가 꺼졌으면(관전은 예전엔 말없이 브라우저 AI 로 대신 둠) 멈추고 고르게: 다시 켜기 · 브라우저 AI 로 바꿔 계속
    const want = ava() ? String((avaSides ? avaSides[g.toPlay - 1] : g.toPlay === 1 ? S.aiB : S.aiW) || "").split(":")[0] : S.opp;
    if (A.eng === "web" && want !== "ai") return webMove();
    if (!aiReady()) {
      aiFail = true; failInfo = { text: engine.state === "starting" ? "KataGo 가 아직 켜지는 중이에요 — 준비되면 저절로 둡니다" : "KataGo 가 꺼져 있어요", raw: [bridge ? "다리 " + bridge + " · 엔진 " + engine.state : "다리 응답 없음(127.0.0.1:8766)", engine.message].filter(Boolean).join(" — ") }; // 「자세한 내용」 = 다리 · 엔진 상태 그대로(12-06 QA P3-8)
      say(engine.state === "starting" ? "KataGo 엔진 준비 중 — 준비되면 저절로 둡니다" : "KataGo 꺼짐 — 아래에서 다시 켜거나 브라우저 AI 로 바꿔 이어 두세요", "no"); renderAll(); return;
    }
    const id = gameId, c = g.toPlay;
    busy = true;
    try { // 그리기에서 오류가 나도 busy 가 걸린 채 대국이 멈추지 않게 try 안에서(12-05)
      const who = ava() ? sideTag(c) : callName(c) + "(" + CNAME(c) + ")";
      stopClock(); renderAll(); say(`${who} 생각 중…` + (A.rank === "pro" || A.rank === "max" ? " (수 읽기 — 몇 초)" : ""));
      const t0 = performance.now(), r = await genmove(payload({ color: c === 1 ? "B" : "W", rank: A.rank, noDelay: !!+store.get("bj.qa.noDelay", 0) }), id, who);   // noDelay: QA 시험용 — KataGo 의 사람 흉내 뜸(수마다 최대 3초)을 끔(localStorage bj.qa.noDelay = 1 · __bjTest.noDelay(true), QA v0.4.16 긴급 2차 4)
      if (id !== gameId || !g || g.over) return;
      think[c] = performance.now() - t0;
      busy = false;
      if (ava() && paused) { renderAll(); return; } // 멈춘 사이에 온 수는 버림
      const i = GB.fromGTP(r.move, g.N);
      if (i == null) throw new Error("알 수 없는 수: " + r.move);
      applyAi(c, i);
    } catch (e) {
      if (id !== gameId) return;
      busy = false; aiFail = true; failInfo = { text: failText(e), raw: String(e.message || e) };
      say(failInfo.text, "no"); renderAll();
      probe(); // 다리가 정말 꺼졌는지 다시 봄 → 엔진 상태 · 아래 단추
    }
  }
  // AI 가 고른 수 놓기: i = 자리, -1 쉼, -2 기권
  function applyAi(c, i, note) {
    if (i === -2) { g.resign(c); say(`${ava() ? sideTag(c) : callName(c) + "(" + CNAME(c) + ")"} 돌을 던짐(불계)`); return endGame(); }
    if (i === -1) {
      const pr = g.pass();
      if (pr.bothPassed) { say("AI 도 쉼 — 계가로"); return enterScoring(); }
      say("AI 쉼 — 둘 곳 없으면 [쉼] 눌러 계가");
    } else {
      if (g.play(i).err) g.play(i, true);
      if (think[c] != null) tlog[g.moves.length - 1] = think[c];
      fresh = i; knock();
      const cap = g.moves[g.moves.length - 1].captured.length;
      capSound(cap);
      if (view === null) say(`${g.moves.length}수 ${sideTag(c)} ${GB.label(i, g.N)}${cap ? " — " + cap + "점 따냄" : ""}.${ava() ? " " + sideTag(3 - c) + " 차례." : " 당신 차례."}${note || ""}`); // 지난 수 보는 중엔 그 판 안내 그대로(판 위 칩이 새 수를 셈)
    }
    afterMove();
  }

  // ── 브라우저 AI: play_net.js 를 웹 워커로 돌려 정책(첫 느낌)으로 둔다. 읽기 없음.
  // 워커 둘(12-05): play = 대국 AI 의 수, ana = 형세판단 · 조언 · 해설. 조언이 몇 판을 읽는 동안에도 대국 AI 는 기다리지 않는다.
  let reqNo = 0, webBackend = "";
  const pending = new Map(), WK = { play: { w: null, ready: null }, ana: { w: null, ready: null } };
  function getWorker(kind) {
    const k = WK[kind || "ana"];
    if (k.ready) return k.ready;
    k.ready = new Promise((res, rej) => {
      const w = k.w = new Worker(new URL("play_net.js?v=18", location.href)); // v: 바꾸면 옛 사본을 안 씀
      w.onmessage = e => {
        const d = e.data;
        if (d.cmd === "init") { webBackend = d.backend || "cpu"; return d.ok ? res() : rej(new Error(d.error)); }
        const p = pending.get(d.id); if (!p) return; pending.delete(d.id);
        d.error ? p.rej(new Error(d.error)) : p.res(d);
      };
      w.onerror = e => rej(new Error(e.message || "워커 오류"));
      w.postMessage({ cmd: "init", base: new URL(".", location.href).href, cpu: qs.has("cpu") }); // ?cpu = 웹GPU 끄고 비교
    });
    k.ready.catch(() => { k.ready = null; k.w = null; });
    return k.ready;
  }
  function webPolicy() {
    const sn = g.snaps, pos = {
      N: g.N, board: Array.from(g.board), ko: g.ko, toPlay: g.toPlay, komi: g.komi, setupB: g.setup.b.length, setupW: g.setup.w.length,
      moves: g.moves.map(m => ({ c: m.c, i: m.i })),
      prev: [sn[sn.length - 1], sn[sn.length - 2]].filter(Boolean).map(s => ({ board: Array.from(s.board), ko: s.ko }))
    };
    const id = ++reqNo;
    return new Promise((res, rej) => { pending.set(id, { res, rej }); WK.play.w.postMessage({ cmd: "policy", id, pos }); });
  }
  // 고르기: 둘 수 있는 자리만 소프트맥스 → play_net.js 의 PlayNet.pick(세기 S.rank: 5k … 2d, LEVELS 참고).
  function pickMove(logits, passLogit) {
    const N2 = g.N * g.N, cand = [];
    for (let i = 0; i < N2; i++) if (g.legal(i)) cand.push([i, logits[i]]);
    cand.push([-1, passLogit]);
    return PlayNet.pick(cand, g.moves.length, sideAI(g.toPlay).rank, null, { board: g.board, N: g.N, c: g.toPlay });
  }
  async function webMove() {
    const id = gameId, c = g.toPlay;
    busy = true;
    try {
      stopClock(); renderAll();
      if (!WK.play.w) say("신경망 읽는 중…(처음 한 번, 약 6MB)");
      await getWorker("play");
      if (id !== gameId) return;
      say(`${ava() ? sideTag(c) : callName(c) + "(" + CNAME(c) + ")"} 생각 중…`);
      const r = await webPolicy();
      if (id !== gameId || !g || g.over) return;
      think[c] = r.ms;
      busy = false;
      if (ava() && paused) { renderAll(); return; } // 멈춘 사이에 온 수는 버림(이어 보기에서 다시 생각)
      const m = pickMove(r.policy, r.pass);
      applyAi(c, m.i, ` (신경망 ${r.ms < 1000 ? r.ms + "ms" : (r.ms / 1000).toFixed(1) + "초"}${r.backend === "webgpu" ? " · GPU" : ""})`);
    } catch (e) {
      if (id !== gameId) return;
      busy = false; aiFail = true; renderAll();
      say("브라우저 AI 못 씀: " + (e.message || e) + " — [AI 다시 두기]", "no");
    }
  }

  // ── 분석(형세판단 · AI 조언 · 해설): KataGo 가 있으면 KataGo(보통 모델), 없으면 브라우저 AI(가치 머리: 승률 · 집 차이 · 영역)
  const webOK = () => !!window.Worker && location.protocol !== "file:";
  let oldBridge = false;
  function posOf(x) {
    const sn = x.snaps;
    return { N: x.N, board: Array.from(x.board), ko: x.ko, toPlay: x.toPlay, komi: x.komi, setupB: x.setup.b.length, setupW: x.setup.w.length,
      moves: x.moves.map(m => ({ c: m.c, i: m.i })), prev: [sn[sn.length - 1], sn[sn.length - 2]].filter(Boolean).map(q => ({ board: Array.from(q.board), ko: q.ko })) };
  }
  function webEval(poss) {
    const id = ++reqNo;
    return new Promise((res, rej) => { pending.set(id, { res: d => res(d.res), rej }); WK.ana.w.postMessage({ cmd: "eval", id, poss }); });
  }
  // x = 읽을 판(gameAt 으로 뜬 사본 — 읽는 동안 본 대국이 몇 수 나아가도 섞이지 않음)
  // → { n, c(둘 차례), src, winB(흑 승률), leadB(흑이 앞선 집), own(+1 흑 땅 … -1 백 땅), moves: [{ i, winB, leadB, pv, prior }] }
  // KataGo 결과 → 화면 모양. visits = 읽은 횟수(전체), 후보마다 visits · prior(첫 느낌), sd = 영역 흔들림(불확실)
  function kataOf(r, n, c, N) {
    return { n, c, src: "KataGo", winB: r.winrate, leadB: r.scoreLead, visits: r.visits, partial: !!r.partial,
      own: Float32Array.from(r.ownership || new Array(N * N).fill(0)), sd: r.ownershipStdev ? Float32Array.from(r.ownershipStdev) : null,
      moves: cands(r.moves, N) };
  }
  // 후보 순위(12-05 관전 2단계): 탐색 횟수 순(KataGo 관례 — 오래 읽은 수가 1위). 탐색이 1위의 10% 또는 20회보다 적으면 low(「초기 참고」) —
  //   한두 번 읽은 수의 승률은 아직 믿기 어려워 흐리게 · 판 위 번호도 옅게. 예전엔 KataGo 순서 그대로라 탐색 77회가 100회보다 위에 오기도 함
  function cands(ms, N) {
    const out = (ms || []).map(m => ({ i: GB.fromGTP(m.move, N), winB: m.winrate, leadB: m.scoreLead, visits: m.visits, prior: m.prior, pv: (m.pv || []).map(v => GB.fromGTP(v, N)) }));
    if (out.some(m => m.visits != null)) out.sort((a, b) => (b.visits || 0) - (a.visits || 0));
    const top = out.length ? out[0].visits || 0 : 0;
    out.forEach(m => { m.low = m.visits != null && m.visits < Math.max(20, top * .1); });
    return out.slice(0, 8);
  }
  // 실시간 분석(2026-12-05 — analysis 엔진 중간 보고): 0.4초마다 지금까지 읽은 결과를 onPart 로. 판이 바뀌면(stale) 멈추고 그때까지 것을 돌려줌.
  let liveOK = true;
  async function kataLive(x, opts, onPart, stale) {
    const n = x.moves.length, N = x.N, c = x.toPlay;
    const { id: lid } = await post("/analyze/start", payload(Object.assign({ who: "room", every: .4 }, opts), x), 15000);
    let last = null;
    for (;;) {
      await new Promise(res => setTimeout(res, 400));
      if (stale()) { post("/analyze/stop", { id: lid }, 5000).catch(() => {}); return last; }
      const r = await getJSON(bridge + "/analyze?id=" + lid, {}, 8000);
      if (r.moves && r.moves.length) { last = kataOf(r, n, c, N); if (!r.done && onPart) onPart(last); }
      if (r.done) { if (r.error) throw new Error(r.error); return last; }
    }
  }
  async function analyzeAt(x, withMoves, onPart, stale) {
    const n = x.moves.length, N = x.N, c = x.toPlay;
    if (aiReady() && !oldBridge) {
      const opts = { visits: withMoves ? 400 : 150, maxTime: withMoves ? 10 : 5 };
      if (liveOK) {
        try { return await kataLive(x, opts, onPart, stale || (() => false)); }
        catch (e) { if (!/없는 길|404/.test(e.message || "")) throw e; liveOK = false; } // 중간 보고 길이 없는 옛 다리 — 한 번에 받기로
      }
      try {
        const r = await post("/analyze", payload(opts, x), 70000);
        return kataOf(r, n, c, N);
      } catch (e) {
        if (!/없는 길|404/.test(e.message || "") || !webOK()) throw e;
        oldBridge = true; // 옛 다리(분석 길 없음) — 다리를 다시 켜기 전까지 브라우저 AI 로
      }
    }
    if (!webOK()) throw new Error("KataGo 도 브라우저 AI 도 쓸 수 없어요(웹 서버로 열어 주세요)");
    await getWorker("ana");
    const [r] = await webEval([posOf(x)]), sg = c === 1 ? 1 : -1, own = new Float32Array(N * N);
    for (let k = 0; k < N * N; k++) own[k] = sg * r.own[k];
    const out = { n, c, src: "브라우저 AI", winB: c === 1 ? r.win : r.loss, leadB: sg * r.lead, own, moves: [] };
    if (withMoves) { // 첫 느낌 상위 4수를 실제로 두어 본 판을 다시 평가
      const cand = [];
      for (let i = 0; i < N * N; i++) if (x.legal(i)) cand.push([i, r.policy[i]]);
      cand.sort((a, b) => b[1] - a[1]);
      const mx = cand.length ? cand[0][1] : 0, z = cand.reduce((a, q) => a + Math.exp(q[1] - mx), Math.exp(r.pass - mx));
      const top = cand.slice(0, 4), kids = top.map(([i]) => { const y = gameAt(n, x); y.play(i); return posOf(y); });
      const rs = await webEval(kids);
      out.moves = top.map(([i, l], k) => ({ i, prior: Math.exp(l - mx) / z, winB: c === 1 ? rs[k].loss : rs[k].win, leadB: -sg * rs[k].lead, pv: [i] }));
      out.moves.sort((a, b) => c === 1 ? b.winB - a.winB : a.winB - b.winB);
    }
    return out;
  }
  // 형세판단 결과 → 판 위 임시 계가(사석 · 땅)
  function judgeOf(a, x) {
    const N = x.N, dead = new Set();
    for (let i = 0; i < N * N; i++) { const c = x.board[i]; if (c && a.own[i] * (c === 1 ? 1 : -1) < -.4) dead.add(i); }
    // 확정 셈(12-05 관전 1단계 — 문턱 하나로): 빈 점은 |영역| > .6 이고 흔들림(ownershipStdev) ≤ .3 일 때만 그쪽 집.
    //   예전엔 계가는 .5 · 확정은 .6 이라 .5~.6 점이 「계가」 와 「미정」 에 함께 들어갔음.
    //   죽은 돌은 집 1 + 따낸 돌 1 = 2점(한국 규칙 — KataGo 다리 rules:"korean", goban.score 와 같음)
    let deadB = 0, deadW = 0; dead.forEach(i => { if (x.board[i] === 1) deadB++; else deadW++; });
    const unc = new Set(); let sureB = 0, sureW = 0;
    for (let i = 0; i < N * N; i++) {
      if (x.board[i]) continue;
      const o = a.own[i], sd = a.sd ? a.sd[i] : null, firm = !(sd > .3);
      if (o > .6 && firm) sureB++; else if (o < -.6 && firm) sureW++;
      else if (Math.abs(o) >= .2 || sd > .3) unc.add(i); // 한쪽으로 기울었지만 확정 아님 · 읽을 때마다 흔들림
    }
    const tb = sureB + x.caps[1] + 2 * deadW, tw = sureW + x.caps[2] + 2 * deadB;
    return Object.assign(a, { dead, tb, tw: tw + x.komi, unc, sureB, sureW, capB: x.caps[1], capW: x.caps[2], deadB, deadW });
  }

  // ── 읽기 줄: 형세판단(켜져 있으면) · 조언(부탁했거나 「수마다」면)을 한 번에 하나씩, 늘 지금 판을 읽는다.
  //   두는 쪽(busy · aiMove)과 따로 — 기다리게 하지도, 멈추게 하지도 않음. 읽는 사이 판이 바뀌면 끝난 뒤 새 판을 다시 읽는다(중간 수는 건너뜀).
  function anaKick() {
    if (anaRun || !g || g.over || scoring || view !== null) return;
    const n = g.moves.length;
    const needJ = judgeOn && !(judge && judge.n === n), needA = (advAsk || advAutoOn()) && !(advice && advice.n === n);
    // 둘 다 밀렸으면 「지금 판 조언 받기」를 누른 것 먼저, 아니면 더 오래된 쪽부터(번갈아) — 형세판단만 늘 먼저 읽어
    //   빨리 두면 「수마다」 조언이 몇십 수 동안 안 바뀌던 것(KataGo 다리, 12-05 확인)
    // 관전 · KataGo 계열: 형세판단을 안 켜도 수마다 짧게 읽어(「짐작」) 승률 계열을 채움(12-05 QA P1-1). 조언 · 형세판단이 그 수를 읽으면 그 값을 씀
    const needE = ava() && wrSrc() === "KataGo" && !needJ && !(wr.gid === gameId && wr.pts.has(n) && wr.pts.get(n).src === "KataGo") && evalSkip !== gameId + ":" + n;
    const kind = needJ && needA ? (advAsk || (advice ? advice.n : -1) < (judge ? judge.n : -1) ? "advice" : "judge") : needJ ? "judge" : needA ? "advice" : needE ? "eval" : null;
    if (kind) runAna(kind);
  }
  let evalSkip = ""; // 짐작이 실패한 판:수 — 같은 수를 되풀이해 읽지 않음
  async function runAna(kind) {
    const id = gameId, x = gameAt(g.moves.length), n = x.moves.length, me2 = anaRun = { kind, n };
    const first = kind === "judge" && !judge; // 처음 켤 때만 안내 줄에 알림(수마다 다시 읽을 때는 형세 칸만 바뀜)
    if (first) say(`형세판단 중… (${aiReady() ? "KataGo" : "브라우저 AI"})`);
    else renderAdvice();
    try {
      const stale = () => id !== gameId || !g || g.moves.length !== n || (kind === "judge" && !judgeOn);
      const a = await analyzeAt(x, kind === "advice", p => { // 읽는 중에도 판 · 후보를 새로
        if (stale() || kind === "eval") return;
        if (kind === "judge") { judge = judgeOf(p, x); drawBoard(); renderJudge(); }
        else { if (!advice || advice.n !== n) pvShow = -1; advice = Object.assign(p, { n }); drawBoard(); if (tab === "advice") renderAdvice(); }
      }, stale);
      if (id !== gameId) return;
      if (!a) { if (anaRun === me2) anaRun = null; anaKick(); return; } // 판이 바뀌어 읽기를 멈춤 — 새 판으로
      wrAdd(a.n, a.winB, a.src, kind);
      if (kind === "eval") { /* 계열에만 */ }
      else if (kind === "judge") {
        if (!judgeOn) return;
        judge = judgeOf(a, x);
        if (first && !ava()) say(`형세판단(${a.src}) — ${leadText(a.leadB)} · 흑 승률 ${pct(a.winB)}`, "ok");
      } else { if (!advice || advice.n !== n) pvShow = -1; advice = Object.assign(a, { n, partial: false }); if (g.moves.length === n) advAsk = false; }
    } catch (e) {
      if (id !== gameId) return;
      if (kind === "eval") { evalSkip = id + ":" + n; probe(); }
      else if (kind === "judge") { judgeOn = false; judge = null; say("형세판단 실패: " + failText(e), "no"); probe(); }
      else { advice = { n, c: x.toPlay, error: e.message || String(e) }; advAsk = false; }
    } finally {
      if (anaRun === me2) anaRun = null;
    }
    if (id !== gameId) return;
    try { if (kind === "judge" || g.moves.length === n) drawBoard(); renderJudge(); if (tab === "advice") renderAdvice(); } catch (e) { console.error(e); }
    anaKick();
  }

  // ── 형세판단: 누르면 켜짐 — 판 위에 영역 · 죽은 돌, 몇 집 유리 · 승률(수가 바뀌면 저절로 다시). 다시 누르면 끔.
  function toggleJudge() {
    if (judgeOn) { judgeOn = false; judge = null; renderAll(); say("형세판단 끔"); return; }
    if (!g || scoring || view !== null) return;
    judgeOn = true; judge = null; renderAll();
  }
  function renderJudge() {
    const box = ui.judgeBox, live = g && view === null && !scoring;
    ui.acts.judge.textContent = judgeOn ? "형세판단 끄기" : "형세판단";
    if (!judgeOn || !live) { box.hidden = true; return; }
    const j = judge;
    box.hidden = false;
    if (!j) { box.innerHTML = `<p class="sub">형세 읽는 중…</p>`; return; }
    // 세 가지를 따로(12-05 관전 1단계): ① AI 예상(끝까지 두었을 때) ② 지금 확정된 것만 센 계가 ③ 미정 — 둘이 달라 보여도 재는 것이 다름
    const unc = j.unc ? j.unc.size : 0;
    box.innerHTML = basisHtml(j.n, g.moves.length, anaRun && anaRun.kind === "judge") +
      `<p><b>${j.src} 예상</b> ${leadText(j.leadB)} · 흑 승률 ${pct(j.winB)} <small>— 끝까지 두었을 때 짐작(미정인 곳의 주인까지)</small></p>` +
      `<p class="sub"><b>확정된 것만</b> 흑 ${j.tb} · 백 ${j.tw} <small>(집 ${j.sureB}/${j.sureW} + 따낸 돌 ${j.capB}/${j.capW} + 죽은 돌 ${j.deadW}/${j.deadB}×2, 백은 덤 ${g.komi} 포함 · 한국 규칙)</small></p>` +
      `<p class="sub"><b>미정</b> ${unc}점${unc ? ` <small>— <span style="color:#d8781a">주황 점선</span>. 미정이 많을수록 「확정된 것만」 과 「예상」 이 크게 다를 수 있어요${j.sd ? " · KataGo 가 읽을 때마다 흔들리는 곳 포함" : ""}</small>` : ""}</p>` +
      `<p class="sub">칸 색 = 그쪽 땅(진할수록 확실) · 주황 점선 칸 = 미정 · × = 죽은 돌로 본 돌</p>` + layerRow();
  }
  // 분석 기준 수(12-05 관전 1단계): 대국은 분석과 따로 흘러가므로 결과마다 「현재 n수 · 분석 m수」 를 늘 보이고, 옛 판이면 흐리게
  function basisHtml(an, n, reading) {
    const now = an === n;
    return `<p class="pr-basis${now ? "" : " old"}">현재 <b>${n}수</b> · 분석 기준 <b>${an}수</b> <small>${now ? "— 지금 판" : `— ${n - an}수 전 판이에요${reading ? " · 새 판 읽는 중" : ""}`}</small></p>`;
  }

  // ── AI 조언 탭: 지금 판의 추천 수 몇 개 + 승률 · 집 차이. 대국은 그대로 흘러가고, 조언은 옆에서 따로 읽는다.
  function runAdvice() {
    if (!g || scoring || view !== null) { say("끝 수에서만 조언"); return; }
    if (g.over) { say("대국이 끝났어요 — [AI 해설]로 보세요"); return; }
    advAsk = true; anaKick(); renderAdvice();
  }
  function renderAdvice() {
    const box = ui.advice; if (!box) return;
    const n = g ? g.moves.length : 0, lab = i => i < 0 ? "쉼" : GB.label(i, g.N);
    const reading = anaRun && anaRun.kind === "advice", waiting = !reading && (advAsk || advAutoOn()) && !(advice && advice.n === n) && g && !g.over && !scoring && view === null; // 계가 · 지난 수 보기 중엔 안 읽음
    let html = `<p class="sub">지금 판에서 AI 가 보는 좋은 수와 승률 · 집 차이. KataGo 가 켜져 있으면 KataGo(깊이 읽음), 없으면 브라우저 AI(첫 느낌 상위 수를 두어 본 판 평가)로 봅니다. 대국은 멈추지 않고 그대로 이어져요.</p>` +
      `<div class="row"><button class="btn pr-place" type="button" data-adv-run>지금 판 조언 받기</button>` +
      `<label class="chip"><input type="checkbox" data-adv-auto${advAutoOn() ? " checked" : ""}> 수마다 저절로</label> <small>${aiReady() ? "KataGo" : webOK() ? "브라우저 AI" : "쓸 수 있는 AI 없음"}</small></div>`;
    if ((reading || waiting) && !(advice && advice.partial && advice.n === n)) html += `<p>읽는 중…${reading && anaRun.n !== n ? ` <small>(${anaRun.n}수째 판)</small>` : ""}</p>`;
    if (advice && g) {
      const c = advice.c || g.toPlay, my = w => c === 1 ? w : 1 - w, now = advice.n === n;
      if (advice.error) html += `<p class="no">조언 실패: ${esc(advice.error)}</p>`;
      else if (advice.moves) {
        const vmax = Math.max(1, ...advice.moves.map(m => m.visits || 0)), hasV = advice.moves.some(m => m.visits);
        html += basisHtml(advice.n, n, reading) + `<p><b>${CNAME(c)} 차례</b> — ${CNAME(c)} 승률 ${pct(my(advice.winB))} · ${leadText(advice.leadB)}` +
          (advice.visits ? ` <small>· 읽은 횟수 ${advice.visits}${advice.partial ? " (읽는 중)" : ""}</small>` : "") + `</p><ol class="pr-adv pr-cand${now ? "" : " old"}${isU6() ? " u6" : ""}">` +
          advice.moves.map((m, k) => `<li data-k="${k}" tabindex="0" class="${[k === pvShow ? "on" : "", m.low ? "low" : "", k ? "" : "top"].join(" ").trim()}"><span class="pr-rk r${Math.min(k + 1, 3)}" aria-label="${k + 1}순위">${k + 1}</span> <b>${lab(m.i)}</b> — ${CNAME(c)} 승률 ${pct(my(m.winB))} · ${leadText(m.leadB)}` +
            (m.low ? ` <small class="pr-lowtag" title="탐색이 적어 아직 믿기 어려운 값">초기 참고</small>` : "") +
            (m.visits != null ? ` <small>탐색 ${m.visits}회</small>` : "") +
            (m.prior != null ? ` <small title="깊이 읽기 전에 신경망이 처음 매긴 확률 — 깊이 읽은 뒤 순위와 다를 수 있어요">첫 느낌 ${pct(m.prior)}</small>` : "") +
            (hasV ? `<span class="pr-vbar"><i style="width:${Math.round(100 * (m.visits || 0) / vmax)}%"></i></span>` : "") +
            (m.pv && m.pv.length > 1 ? ` <small>예상 변화 ${m.pv.slice(0, 6).map(lab).join(" ")}</small>` : "") + `</li>`).join("") +
          `</ol><p class="sub pr-rank-note">${hasV ? "순위 = 탐색 횟수 순(AI 가 가장 오래 읽은 수가 1위) · 「초기 참고」 = 탐색이 적어 승률을 아직 믿기 어려운 수 · " : "순위 = 첫 느낌 상위 4수를 한 수씩 두어 본 판의 승률 순(깊이 읽기 없음) · "}첫 느낌 = 읽기 전 신경망이 처음 매긴 확률이라 깊이 읽은 뒤 순위와 다를 수 있어요.</p><p class="sub">${now ? "판 위 번호 = 추천 차례 — " + (isU6() ? "빨간 1 = 1순위 · 원 아래 작은 % = 그 수의 승률, 흰 원 2 · 3 = 2 · 3순위(옅은 점선은 초기 참고)." : "빨간 ★1 = 1순위 · 원 아래 작은 % = 그 수의 승률, 청색 2 = 2순위, 초록 3(옅은 점선은 초기 참고).") + " 후보에 마우스를 올리거나 누르면 예상 변화가 판 위에 번호로 나와요. 막대 = 탐색 횟수(많을수록 AI 가 깊이 본 수)." : `그 뒤 ${n - advice.n}수가 더 놓였어요 — 판 위 표시는 지금 판을 다시 읽으면 나와요.`}</p>`;
      }
    }
    if (advice && advice.moves) html += layerRow();
    box.innerHTML = html;
    box.querySelectorAll(".pr-cand li").forEach(li => { // 후보 → 판 위 예상 변화
      const k = +li.dataset.k, show = on => { const v = on ? k : -1; if (pvShow !== v) { pvShow = v; drawBoard(); box.querySelectorAll(".pr-cand li").forEach(o => o.classList.toggle("on", +o.dataset.k === pvShow)); } };
      li.addEventListener("mouseenter", () => show(true)); li.addEventListener("mouseleave", () => show(false));
      li.addEventListener("focus", () => show(true)); li.addEventListener("blur", () => show(false));
      li.addEventListener("click", () => show(pvShow !== k));
    });
    box.querySelector("[data-adv-run]").addEventListener("click", runAdvice);
    box.querySelector("[data-adv-auto]").addEventListener("change", e => {
      S[advKey()] = e.target.checked; store.set("bj.play.settings", S);
      say(advAutoOn() ? "조언을 수마다 저절로 받아요(대국은 그대로 이어짐)" : "수마다 조언 끔");
      if (!advAutoOn()) { advAsk = false; if (advice && g && advice.n !== g.moves.length) advice = null; drawBoard(); }
      anaKick(); renderAdvice();
    });
  }

  // ── 내 기보: 둔 판 목록(이 브라우저, 최근 60판) — 끝나거나 나갈 때 저절로 남김
  const GKEY = "bj.play.games";
  const oppText = r => r.name ? r.name : r.opp === "aivai" ? "AI 대 AI" : r.opp === "ai" ? "KataGo " + rankName(r.rank || "1d") : r.opp === "web" ? "브라우저 AI " + rankName(r.rank || "1d") : "사람끼리";
  function saveRec(extra) {
    if (!g || (!g.moves.length && !g.over)) return;
    if (!recId) recId = Date.now();
    const list = store.get(GKEY, []), k = list.findIndex(r => r.id === recId), old = k >= 0 ? list[k] : {};
    const rec = Object.assign({}, old, { id: recId, d: old.d || new Date().toISOString(), n: g.moves.length, size: g.N, h: g.handicap,
      opp: old.opp && old.opp !== S.opp && old.done ? old.opp : S.opp, rank: S.rank, me, result: g.over ? g.over.text : (g.meta && g.meta.result) || "", done: !!(g.over || old.done), sgf: g.toSGF() }, extra || {});
    if (k >= 0) list.splice(k, 1);
    list.unshift(rec);
    store.set(GKEY, list.slice(0, 60));
  }
  function saveReview() {
    if (!reviewData || reviewData.busy || reviewData.error) return;
    if (!recId) saveRec();
    saveRec({ review: { src: reviewData.src, turns: reviewData.turns } });
  }
  function downloadText(text, name) {
    const blob = new Blob([text], { type: "application/x-go-sgf" });
    const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = name;
    document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  }
  function openRec(rec) {
    try {
      const ng = GB.fromSGF(rec.sgf);
      gameId++; stopClock(); busy = false; scoring = null; ghost = -1; marks = []; judge = null; advice = null; view = null; judgeOn = advAsk = false; anaRun = null; vari = quiz = null; doneRec = !!rec.done; rvOnly = rec.done && (rec.opp === "ai" || rec.opp === "web") ? rec.me || 1 : 0;
      g = ng; recId = rec.id; me = rec.me || 1;
      if (!rec.done && (rec.opp === "ai" || rec.opp === "web")) { S.opp = rec.opp; S.rank = rec.rank || S.rank; } else S.opp = "human";
      reviewData = rec.review ? { busy: false, turns: rec.review.turns, total: g.moves.length + 1, src: rec.review.src } : null;
      resetClock(); tab = "play"; showSetup(false); persist(); renderAll();
      say(`내 기보를 열었어요 — ${oppText(rec)} · ${g.moves.length}수${rec.result ? " · " + rec.result : ""}. ` + (rec.done ? (reviewData ? "아래에 AI 해설이 있어요." : "[AI 해설]로 해설을 붙일 수 있어요.") : "이어 둡니다."), "ok");
      if (!rec.done && isAiTurn()) aiMove(); else startClock();
    } catch (e) { say("기보 못 엶: " + e.message, "no"); }
  }
  function renderGames(box) {
    if (!box) return;
    const list = store.get(GKEY, []);
    box.innerHTML = `<p class="sub">둔 판은 끝나거나 [나가기] 할 때 저절로 여기 남습니다(이 브라우저, 최근 60판). [SGF]로 내보내 두면 다른 기기에서도 열 수 있어요.</p>` +
      `<div class="row"><label class="btn">SGF 가져오기<input type="file" accept=".sgf,application/x-go-sgf,text/plain" hidden></label></div>` +
      `<details class="pr-paste"><summary>SGF 붙여넣기</summary><textarea rows="4" spellcheck="false" aria-label="SGF 기보 글" placeholder="(;GM[1]SZ[19]KM[6.5];B[pd];W[dp]…)"></textarea>` +
      `<div class="row"><button class="btn" type="button" data-g-paste>붙여 넣은 기보 불러오기</button> <small class="no" data-g-err></small></div></details>` +
      (list.length ? `<ul class="pr-games">` + list.map(r => `<li data-id="${r.id}"><span>${esc(r.d.slice(5, 10).replace("-", "."))} · ${r.size}줄 ${r.h >= 2 ? r.h + "점" : "호선"} · ${esc(oppText(r))} · ${r.n}수 · ${esc(r.result || (r.done ? "끝" : "두던 판"))}${r.review ? " · <b>해설</b>" : ""}</span>` +
        `<span class="row"><button class="btn" type="button" data-g="open">열기</button><button class="btn" type="button" data-g="sgf">SGF</button><button class="btn" type="button" data-g="del">지우기</button></span></li>`).join("") + `</ul>`
        : `<p class="sub">아직 남은 판이 없어요.</p>`);
    box.querySelector("input[type=file]").addEventListener("change", onSgfFile);
    box.querySelector("[data-g-paste]").addEventListener("click", () => { const ta = box.querySelector(".pr-paste textarea"); if (!loadSGFText(ta.value.trim(), "")) box.querySelector("[data-g-err]").textContent = msgEl.textContent; });
    box.querySelectorAll("[data-g]").forEach(b => b.addEventListener("click", () => {
      const id = +b.closest("li").dataset.id, all = store.get(GKEY, []), rec = all.find(r => r.id === id); if (!rec) return;
      if (b.dataset.g === "open") openRec(rec);
      else if (b.dataset.g === "sgf") downloadText(rec.sgf, `대국_${rec.d.slice(0, 10).replace(/-/g, "")}_${rec.n}수.sgf`);
      else if (window.confirm("이 기보를 목록에서 지울까요? (되살릴 수 없어요)")) { store.set(GKEY, all.filter(r => r.id !== id)); if (recId === id) recId = 0; renderGames(box); }
    }));
  }
  function onSgfFile(e) {
    const f = e.target.files[0]; if (!f) return;
    const rd = new FileReader(); rd.onload = () => loadSGFText(String(rd.result), f.name); rd.readAsText(f, "utf-8"); e.target.value = "";
  }

  // ── 나가기: 두던 판을 저장하고 바둑방으로. 다시 오면 이어 두기를 묻는다.
  function exitRoom() {
    if (g && !g.over && g.moves.length) { saveRec(); persist(); }
    stopClock();
    location.href = "baduk.html";
  }

  // ── 계가
  // 계가(12-05 QA P1-5): 사석 판정(KataGo — 없으면 브라우저 AI 영역)이 끝날 때까지 「계가 중…」 만 보이고, 임시 결과를 먼저 내지 않는다.
  //   관전(AI 대 AI)은 판정이 끝나면 곧바로 확정 — 결과는 한 번만. 사람 대국은 판정을 반영한 채로 계가 화면을 열어 틀린 곳만 고치게.
  //   예전엔 판정(19줄은 십몇 초)을 기다리는 동안 사석 0 으로 센 「지금 표시대로」 결과가 보였다가 뒤집혔음(9줄은 판정이 빨라 안 보였음)
  let scoreWait = false;
  async function enterScoring() {
    stopClock(); scoring = new Set(); ghost = -1; view = null; scoreWait = true; const id = gameId;
    say("계가 중… 죽은 돌을 가리는 중"); renderAll();
    let src = "";
    try { src = await deadStones(scoring, id); } catch (e) { src = ""; }
    const qd = Math.min(10000, +store.get("bj.qa.scoreDelay", 0) || 0); if (qd > 0) await sleep(qd); // QA 시험용: 「계가 중…」 구간을 일부러 늘림(localStorage bj.qa.scoreDelay = ms, 10초까지 — 12-06 QA 판정 요청 3)
    if (id !== gameId || !scoring) return;
    scoreWait = false;
    if (ava()) return confirmScore(); // AI 대 AI 는 저절로 계가
    say(src ? `${src} 가 죽은 돌 표시(×) — 틀린 곳은 눌러 고치고 [계가 확정]` : "계가 — 죽은 돌을 눌러 표시, 다 되면 [계가 확정]");
    renderAll();
  }
  // 죽은 돌 가리기 → 고른 엔진 이름(못 가리면 "")
  async function deadStones(set, id) {
    if (aiReady()) {
      try {
        const r = await post("/dead", payload(), 120000);
        if (id === gameId) r.dead.forEach(v => { const i = GB.fromGTP(v, g.N); if (i >= 0 && g.board[i]) set.add(i); });
        return "KataGo";
      } catch (e) { probe(); }
    }
    if (!webOK()) return "";
    await getWorker("ana"); if (id !== gameId) return "";
    const x = gameAt(g.moves.length), [r] = await webEval([posOf(x)]), sg = x.toPlay === 1 ? 1 : -1; // 영역(흑 +1 … 백 -1)이 돌 색과 반대로 크게 기운 돌 = 죽은 돌
    for (let i = 0; i < x.N * x.N; i++) { const c = x.board[i]; if (c && sg * r.own[i] * (c === 1 ? 1 : -1) < -.5) set.add(i); }
    return "브라우저 AI";
  }
  function renderScore() {
    if (!scoring) { ui.scoreBox.hidden = true; return; }
    ui.scoreBox.hidden = false;
    if (scoreWait || ava()) { ui.scoreBox.innerHTML = `<p><b>계가 중…</b> <small>${aiReady() ? "KataGo" : "AI"} 가 죽은 돌을 가리고 있어요(19줄은 십몇 초). 끝나면 결과를 한 번에 보여 드려요.</small></p>`; return; }
    const s = g.score(scoring);
    ui.scoreBox.innerHTML =
      `<p>흑: 집 ${s.terrB} + 따낸 돌 ${s.capB} + 사석 ${s.deadW} = <b>${s.black}</b></p>` +
      `<p>백: 집 ${s.terrW} + 따낸 돌 ${s.capW} + 사석 ${s.deadB} + 덤 ${s.komi} = <b>${s.white}</b></p>` +
      `<p class="pr-res">→ ${s.text}(지금 표시대로)</p>`;
  }
  function confirmScore() { if (!scoring || scoreWait) return; const s = g.finishScore(scoring); g.over.dead = new Set(scoring); scoring = null; say("계가 — " + s.text); endGame(); }
  function cancelScore() { scoring = null; g.passes = 0; say("대국 이어 둠"); renderAll(); if (isAiTurn()) aiMove(); else startClock(); }

  function endGame() {
    stopClock(); busy = false; ghost = -1; judge = null; judgeOn = advAsk = false; anaRun = null;
    const o = g.over;
    sfx("game-end");
    const endTalk = () => speak("대국을 종료합니다. " + o.text.replace(/ — /, ". ").replace(/(\d+)\.5집/, "$1집 반") + ". " + (vsAI() ? (o.winner === me ? "잘 두셨습니다. " : "수고하셨습니다. ") : "두 분 수고하셨습니다. ") + "복기해 볼까요?", true);
    if (window.Voice) Voice.after(endTalk); else endTalk();
    say(o.how === "score" ? "계가 — " + o.text : o.text, "ok");
    if (vsAI()) {
      const won = o.winner === me;
      const log = store.get("bj.play.log", []);
      log.unshift({ d: ymd(new Date()), rank: S.opp === "web" ? "web" + S.rank : S.rank, h: g.handicap, n: g.N, me, won, r: o.text, mv: g.moves.length });
      store.set("bj.play.log", log.slice(0, 40));
      window.dispatchEvent(new CustomEvent(won ? "bj:stamp" : "bj:shake", { detail: { box: root, text: "勝", corner: true } }));
    } else window.dispatchEvent(new CustomEvent("bj:stamp", { detail: { box: root, text: "終", corner: true } })); // 판 모서리에(12-06 QA — 한가운데 낙관이 마지막 수 · 사석을 가림)
    store.del("bj.play.cur");
    saveRec();
    if (ava() && lgId) { // 연속 대국: 결과를 더하고 다음 판(색 바꿈)을 5초 뒤에
      const L = lgRecord();
      if (L && !L.done) { const id = gameId; lgTimer = setTimeout(() => { const C = lgCur(); if (id === gameId && C && C.id === lgId && g && g.over && ui.setup.hidden) newGame({ league: C }); }, 5000); }
      else if (L && L.done) setTimeout(() => say(`연속 대국 끝 — ${L.total}판. 옆 칸 표 · 로비 「엔진 대결 기록」`, "ok"), 50);
    }
    renderAll();
    // 수련장 · AI 사범(sabeom.js)에게: 판이 끝났음 — 「오늘 배울 것」을 고른다
    window.dispatchEvent(new CustomEvent("bj:gameover", { detail: { game: "baduk", vsAI: vsAI(), opp: S.opp, rank: S.rank, me, size: g.N, handicap: g.handicap, over: o, caps: Object.assign({}, g.caps), moves: g.moves.length, names: { 1: (g.meta && g.meta.black) || "흑", 2: (g.meta && g.meta.white) || "백" } } }));
  }

  // ── 무르기 · 기권
  function undo() {
    if (!g || busy || scoring || !g.moves.length) return;
    if (g.over) g.over = null;
    g.undo();
    if (vsAI()) while (g.moves.length && g.toPlay !== me) g.undo();
    gameId++; anaRun = null; ghost = -1; marks = []; judge = null; advice = null; vari = quiz = null; if (reviewData && reviewData.total > g.moves.length + 1) reviewData = null; say("한 수 무름"); persist(); renderAll();
    if (isAiTurn()) aiMove(); else startClock();
  }
  function resign() {
    if (!g || g.over || scoring) return;
    const c = vsAI() ? me : g.toPlay;
    if (!window.confirm(`${CNAME(c)}이(가) 돌을 던질까요(기권)?`)) return;
    g.resign(c); endGame();
  }

  // ── 새 판
  function newGame(opts) {
    if (g && !g.over && g.moves.length) saveRec(); // 두던 판은 내 기보에
    clearTimeout(lgTimer);
    const lg = ava() && opts && opts.league ? opts.league : null; // 연속 대국의 다음 판이면 그 리그의 [흑, 백]
    lgId = lg ? lg.id : null; avaSides = lg ? lgPair(lg, lg.games.length) : null; tlog = []; swapNote = null; store.del("bj.play.swapnote");
    if (!LOOK) { LOOK = look(); setLook(LOOK); }
    gameId++; stopClock(); busy = false; scoring = null; scoreWait = false; aiFail = false; failInfo = null; view = null; ghost = -1; marks = []; reviewData = null; judge = null; advice = null; judgeOn = advAsk = false; anaRun = null; vari = quiz = null; doneRec = false; rvOnly = 0; recId = Date.now(); pendingCur = null;
    const hc = S.handicap >= 2 && S.size >= 9 ? S.handicap : 0;
    g = new GB.Game({ size: S.size, handicap: hc });
    paused = false;
    if (ava()) { me = 1; g.meta = { black: aiName(1), white: aiName(2), event: "바둑왕 대국실 — AI 대 AI" + (lg ? ` · 연속 대국 ${lg.games.length + 1}/${lg.total}판` : "") }; }
    else if (vsAI()) {
      me = hc ? 1 : S.color === "white" ? 2 : S.color === "nigiri" ? (Math.random() < .5 ? 1 : 2) : 1;
      if (!store.get("bj.play.plan", null)) store.set("bj.play.plan", ymd(new Date()));
      g.meta = { black: nameOf(1), white: nameOf(2), event: "바둑왕 대국실" };
    } else { me = 1; g.meta = { black: "흑", white: "백", event: "바둑왕 대국실" }; }
    resetClock();
    const hcText = hc ? `${hc}점 접바둑(덤 ${g.komi}) — 백이 먼저 둡니다.` : `호선(덤 ${g.komi}) — 흑이 먼저 둡니다.`;
    say(`${S.size}줄 ${hcText}` + (ava() ? ` 흑 ${aiName(1)} · 백 ${aiName(2)} — 지켜보세요.` : vsAI() ? ` 당신은 ${CNAME(me)}.` : ""));
    tab = "play"; showSetup(false); persist(); renderAll();
    window.dispatchEvent(new CustomEvent("bj:gamestart", { detail: { game: "baduk" } }));
    sfx("baduk-start");
    if (!(S.sound && window.Voice && Voice.on() && Voice.start())) speak("대국을 시작합니다. " + (vsAI() ? `${CNAME(me)}을 잡으셨습니다. ` + (g.toPlay === me ? "먼저 두세요." : "상대가 먼저 둡니다.") : (hc ? "백이 먼저 둡니다." : "흑이 먼저 둡니다.")) + " 잘 부탁드립니다.");
    if (isAiTurn()) { if (sideAI(g.toPlay).eng === "web") aiMove(); else probe().then(() => { if (g && isAiTurn() && !busy) aiMove(); }); } // KataGo 차례면 다리를 한 번 더 보고
    else startClock();
  }

  // ── 저장(이 브라우저) · SGF
  // 승률 계열도 함께(12-05 — QA P2-9 이어 두기 뒤 그래프 · 승부처가 비던 것): wr = [[수, 흑 승률, 출처, 우선], …]
  function persist() { if (g && !g.over) store.set("bj.play.cur", { sgf: g.toSGF(), S: { opp: S.opp, rank: S.rank, byo: S.byo, aiB: S.aiB, aiW: S.aiW, speed: S.speed }, me, recId, n: g.moves.length, size: g.N, sides: avaSides, lg: lgId,
    wr: wr.gid === gameId ? [...wr.pts].map(([n, p]) => [n, Math.round(p.w * 1e4) / 1e4, p.src, p.pri]) : null }); }
  let pendingCur = null; // 다시 왔을 때 「이어 둘까요?」
  function restore() {
    const cur = store.get("bj.play.cur", null); if (!cur) return false;
    try {
      g = GB.fromSGF(cur.sgf); Object.assign(S, cur.S || {}); me = cur.me || 1; recId = cur.recId || 0; resetClock();
      gameId++; avaSides = cur.sides || null; lgId = cur.lg && lgCur() && lgCur().id === cur.lg ? cur.lg : null; tlog = []; // 연속 대국 중이던 판이면 그 리그로 이어감
      wr = wrNew(); (cur.wr || []).forEach(([n, w, src, pri]) => { if (n <= g.moves.length) wr.pts.set(n, { w, src, pri: pri || 0 }); }); if (wr.pts.size) { wrSwings(-1, true); avaTally(); }
      if (swapNote && swapNote.rec === recId) swapNote.gid = gameId; // 바꿔 이은 그 판을 이어 두면 이 판의 브라우저 AI 그대로
      say(`지난 대국 이어 둠(${g.moves.length}수)`); return true;
    } catch (e) { store.del("bj.play.cur"); return false; }
  }
  function saveSGF() {
    if (!g) return;
    const d = new Date(), stamp = ymd(d).replace(/-/g, "") + "_" + String(d.getHours()).padStart(2, "0") + String(d.getMinutes()).padStart(2, "0");
    downloadText(g.toSGF(), `대국_${stamp}.sgf`);
    say("SGF 저장함");
  }
  function loadSGFText(text, name) {
    try {
      if (!/\(\s*;/.test(String(text || ""))) throw new Error(String(text || "").trim() ? "SGF 형식이 아니에요 — 「(;」 로 시작하는 기보 글이어야 해요" : "빈 기보예요");
      const ng = GB.fromSGF(text);
      if (g && !g.over && g.moves.length) saveRec();
      gameId++; stopClock(); busy = false; scoring = null; ghost = -1; marks = []; reviewData = null; judge = null; advice = null; judgeOn = advAsk = false; anaRun = null; vari = quiz = null; doneRec = true; rvOnly = 0;
      g = ng; S.opp = "human"; me = 1; resetClock(); view = null; recId = 0; tab = "play";
      saveRec({ done: true, name: name ? "가져온 기보 " + name.replace(/\.sgf$/i, "") : "가져온 기보" });
      showSetup(false); persist(); renderAll();
      say(`기보를 불러왔습니다${name ? " — " + name : ""} (${g.moves.length}수${g.meta.result ? " · 결과 " + g.meta.result : ""}). ◀ ▶ 로 돌려 보거나 끝에서 이어 두세요.`, "ok");
      startClock();
    } catch (e) { say("기보 못 읽음: " + e.message + " — 지금 판은 그대로", "no"); return false; }
    return true;
  }

  // ── 지난 수 보기(keep = 복기 변화도 · 다시 풀기가 스스로 옮길 때 — 그 상태를 지우지 않음)
  function go(k, keep) {
    if (!g || scoring) return;
    const n = g.moves.length;
    k = Math.max(0, Math.min(n, k));
    if (!keep) { vari = null; quiz = null; }
    view = k === n ? null : k; ghost = -1; marks = []; judge = null;
    if (view === null) { say(`${n}수 — 끝 수`); startClock(); } else { stopClock(); say(`${k}수째 판(모두 ${n}수)`); }
    renderAll();
    if (view === null && ava() && isAiTurn() && !busy) aiMove();
  }

  // ── 복기(12-05 개선 — 대국 뒤 학습 흐름): 승률 그래프 · 손해 등급(아쉬움 · 실수 · 큰 실수) · AI 추천 수 · 변화도 · 그 장면 다시 풀기 · 복기 문제(bj.reviewProblems.v1)
  let rvOnly = 0;   // 끝난 기보를 다시 열었을 때 「내 수만」 볼 쪽(AI 와 둔 판이면 내 돌 색)
  async function startReview() {
    if (!g || g.moves.length < 2 || (reviewData && reviewData.busy)) return;
    vari = quiz = null;
    if (!aiReady()) return reviewWeb();
    const id = gameId;
    reviewData = { busy: true, turns: {}, total: g.moves.length + 1, src: "KataGo" };
    renderAll(); showReview(); say("복기 중 — KataGo 가 한 수씩 다시 읽습니다(보통 모델, 수마다 100번 읽기).");
    try {
      const { id: jid } = await post("/review", payload({ visits: 100 }), 20000);
      for (;;) {
        await new Promise(r => setTimeout(r, 1200));
        if (id !== gameId) return;
        const j = await getJSON(bridge + "/review?id=" + jid, {}, 5000);
        reviewData.turns = j.turns; reviewData.total = j.total;
        if (j.error) throw new Error(j.error);
        renderReview(); renderEnd();
        if (j.done) break;
      }
      reviewDone();
    } catch (e) { reviewData.busy = false; reviewData.error = e.message || String(e); renderReview(); renderEnd(); }
  }
  // 브라우저 AI 해설: 수마다 가치 머리로 승률 · 집 차이, 정책 1위를 「나았던 수」로
  async function reviewWeb() {
    if (!webOK()) return;
    const id = gameId, n = g.moves.length;
    reviewData = { busy: true, turns: {}, total: n + 1, src: "브라우저 AI" };
    renderAll(); showReview(); say("복기 중 — 브라우저 AI 가 수마다 판을 봅니다(19줄 한 판은 몇 분 걸려요).");
    try {
      await getWorker();
      const x = gameAt(0), poss = [posOf(x)];
      g.moves.forEach(m => { x.toPlay = m.c; if (m.i < 0) x.pass(); else if (x.play(m.i).err) x.play(m.i, true); poss.push(posOf(x)); });
      for (let t = 0; t < poss.length; t += 4) {
        const rs = await webEval(poss.slice(t, t + 4));
        if (id !== gameId) return;
        rs.forEach((r, k) => {
          const q = poss[t + k], c = q.toPlay, NN = q.N * q.N;
          let bi = -1, bv = -Infinity;
          for (let i = 0; i < NN; i++) if (!q.board[i] && i !== q.ko && r.policy[i] > bv) { bv = r.policy[i]; bi = i; }
          reviewData.turns[t + k] = { winrate: c === 1 ? r.win : r.loss, scoreLead: c === 1 ? r.lead : -r.lead, best: bi >= 0 ? GB.toGTP(bi, q.N) : null, pv: [] };
        });
        renderReview(); renderEnd();
      }
      reviewDone();
    } catch (e) { if (id !== gameId) return; reviewData.busy = false; reviewData.error = e.message || String(e); renderReview(); renderEnd(); }
  }
  function reviewDone() {
    reviewData.busy = false; saveReview(); rvRegister(); renderReview(); renderEnd(); announceReview(); showReview();
    const top = bigLosses();
    say(top.length ? `복기 끝 — 손해가 컸던 수 ${top.length}개. 「다시 풀기」로 그 장면에서 더 나은 수를 찾아보세요.` : "복기 끝 — 크게 손해 본 수가 없어요. 잘 두셨어요!", "ok");
  }
  // 손해 크기 가르기(분석 검토 표): 집 손해 0.5~2 아쉬움 · 2~5 실수 · 5 넘음 큰 실수, 승률로는 5 · 10 · 20% — 둘 중 큰 쪽
  const GNAME = ["좋음", "아쉬움", "실수", "큰 실수"];
  const gradeOf = l => Math.max(l.ds == null ? 0 : l.ds >= 5 ? 3 : l.ds >= 2 ? 2 : l.ds >= .5 ? 1 : 0, l.d >= .2 ? 3 : l.d >= .1 ? 2 : l.d >= .05 ? 1 : 0);
  const lossText = l => [l.ds != null && l.ds >= .5 ? `약 ${l.ds.toFixed(1)}집` : "", l.d >= .02 ? `승률 ${Math.round(l.d * 100)}%` : ""].filter(Boolean).join(" · ") + " 손해";
  // 수마다 손해(사람 대 AI 면 내 수만) — AI 1순위와 같은 수 · 쉼은 뺌
  function lossList(onlyArg) {
    const T = reviewData.turns, n = g.moves.length, out = [], only = onlyArg !== undefined ? onlyArg : vsAI() ? me : rvOnly;
    for (let t = 0; t < n; t++) {
      if (!T[t] || !T[t + 1] || g.moves[t].i < 0) continue;
      const c = g.moves[t].c; if (only && c !== only) continue;
      const d = c === 1 ? T[t].winrate - T[t + 1].winrate : T[t + 1].winrate - T[t].winrate;
      const ds = T[t].scoreLead != null && T[t + 1].scoreLead != null ? (c === 1 ? T[t].scoreLead - T[t + 1].scoreLead : T[t + 1].scoreLead - T[t].scoreLead) : null;
      const same = T[t].best && T[t].best === GB.toGTP(g.moves[t].i, g.N); // AI 와 같은 수는 실수 아님
      const l = { t, c, d, ds, best: T[t].best, pv: T[t].pv || [], same: !!same }; l.grade = same ? 0 : gradeOf(l);
      out.push(l);
    }
    return out;
  }
  // 큰 손해: 등급 높은 것부터, 같으면 집 손해(없으면 승률) 큰 것부터
  function bigLosses() {
    const key = l => l.ds != null ? l.ds : l.d * 30;
    return lossList().filter(l => l.grade >= 1).sort((a, b) => b.grade - a.grade || key(b) - key(a));
  }
  // 해설이 끝나면 사범(sabeom.js)에게 가장 큰 손해 수 하나를 — 「오늘 배울 것」에 더한다
  function announceReview() {
    const l = vsAI() && g.over ? bigLosses()[0] : null; if (!l || g.moves[l.t].i < 0) return;
    window.dispatchEvent(new CustomEvent("bj:review", { detail: { game: "baduk", n: l.t + 1, size: g.N, at: GB.label(g.moves[l.t].i, g.N),
      best: l.best ? GB.label(GB.fromGTP(l.best, g.N), g.N) : "", pct: Math.round(l.d * 100) } }));
  }
  const LB = i => i == null || i < 0 ? "쉼" : GB.label(i, g.N);
  const bestI = l => l.best ? GB.fromGTP(l.best, g.N) : -1;

  // ── 복기 문제: 실수 · 큰 실수 장면(판마다 셋까지)을 남겨 두고, 다시 풀면 맞힘 표시 — 대국 시작 화면 · 첫 화면 「복기하기」에서 이어 풂
  const rvAll = () => store.get(RVKEY, []);
  function rvPut(p, keepOld) {
    const L = rvAll(), k = L.findIndex(q => q.id === p.id), o = k >= 0 ? L[k] : null;
    if (k >= 0) L.splice(k, 1);
    L.unshift(o && keepOld ? Object.assign({}, p, { solved: o.solved, tries: o.tries }) : Object.assign({}, o || {}, p));
    store.set(RVKEY, L.slice(0, 40));
  }
  function rvRegister() {
    if (ava() || !recId) return;
    bigLosses().filter(l => l.grade >= 2).slice(0, 3).forEach(l => rvPut({ id: recId + ":" + l.t, rid: recId, t: l.t, c: l.c, size: g.N, d: ymd(new Date()),
      at: LB(g.moves[l.t].i), bestAt: LB(bestI(l)), best: l.best, pv: l.pv, ds: l.ds, wr: l.d, grade: l.grade, sgf: g.toSGF(), solved: false, tries: 0 }, true));
  }
  const rvOpen = () => rvAll().filter(p => !p.solved);

  // ── 변화도: 그 장면에서 AI 수순을 한 수씩 판 위에(번호 돌). KataGo 해설은 수순이 함께 오고, 브라우저 AI 는 첫 느낌 1위를 이어 두어 짧은 수순
  async function pvFor(l) {
    const N = g.N, bi = bestI(l);
    let pv = (l.pv || []).map(v => GB.fromGTP(v, N)).filter(i => i != null && i >= 0);
    if (bi >= 0 && pv[0] !== bi) pv = [bi];
    if (pv.length >= 3) return pv;
    const x = gameAt(l.t); x.toPlay = l.c;
    if (aiReady()) try {
      const a = await analyzeAt(x, true), m = (a.moves || []).find(z => z.i === bi) || (a.moves || [])[0];
      if (a.src === "KataGo" && m && m.pv && m.pv.length > pv.length) return m.pv.slice(0, 8);
    } catch (e) { /* 아래로 */ }
    if (webOK()) try {
      await getWorker("ana");
      const out = [];
      if (bi >= 0 && !x.play(bi).err) out.push(bi);
      while (out.length < 6) {
        const [r] = await webEval([posOf(x)]); let b2 = -1, bv = -Infinity;
        for (let i = 0; i < N * N; i++) if (x.legal(i) && r.policy[i] > bv) { bv = r.policy[i]; b2 = i; }
        if (b2 < 0) break; x.play(b2); out.push(b2);
      }
      if (out.length > pv.length) return out;
    } catch (e) { /* 그대로 */ }
    return pv;
  }
  async function showVari(l) {
    quiz = null; go(l.t, true);
    vari = { t: l.t, l, pv: [], k: 0, loading: true }; const v = vari;
    renderReview(); say(`${l.t + 1}수 장면 — AI 수순 읽는 중…`);
    v.pv = await pvFor(l); v.loading = false;
    if (vari !== v) return;
    v.k = Math.min(1, v.pv.length);
    say(`${l.t + 1}수 장면의 변화도 — 숫자 돌이 AI 수순(1 = 추천 수 ${LB(v.pv[0])}). ◀ ▶ 로 한 수씩.`);
    drawBoard(); renderReview();
  }
  function variStep(dk) { if (!vari || vari.loading) return; vari.k = Math.max(0, Math.min(vari.pv.length, vari.k + dk)); if (dk) clack(true); drawBoard(); renderReview(); }

  // ── 그 장면 다시 풀기: 판을 눌러 답 — AI 추천 수면 정답, 아니면 둔 뒤의 판을 추천 수를 둔 판과 견줘 1집 안쪽이면 「좋은 수」
  function startQuiz(l) {
    vari = null; go(l.t, true);
    quiz = { t: l.t, c: l.c, l, best: bestI(l), tries: 0, st: "ask", text: "", ref: null };
    say(`다시 풀기 — ${l.t + 1}수 장면, ${CNAME(l.c)} 차례. 실제로는 ${LB(g.moves[l.t].i)}(${GNAME[l.grade || 0]}). 더 나은 수를 판에서 눌러 보세요.`);
    drawBoard(); renderReview(); showReview();
  }
  async function quizPick(i) {
    const q = quiz; if (!q || q.st === "check" || q.st === "ok") return;
    const x = gameAt(q.t); x.toPlay = q.c;
    const r = x.tryPlay(i, q.c); if (r.err) { say(ERR[r.err] || "둘 수 없는 자리예요.", "no"); return; }
    clack(true); marks = [{ i, kind: "try" }]; drawBoard();
    if (i === q.best) return quizDone(q, true, 0);
    if (i === g.moves[q.t].i) { q.tries++; q.st = "no"; q.text = "실제로 둔 그 수예요 — 다른 자리를 찾아보세요."; say(q.text, "no"); renderReview(); return; }
    q.st = "check"; q.text = `${LB(i)} — AI 가 보는 중…`; renderReview();
    try {
      const loss = await quizLoss(q, i);
      if (quiz !== q) return;
      quizDone(q, loss <= 1, loss, i);
    } catch (e) { if (quiz !== q) return; q.st = "ask"; q.text = "판정 실패: " + (e.message || e) + " — 다시 눌러 보세요."; renderReview(); }
  }
  // 둔 쪽 기준 집 차이: (추천 수를 둔 뒤 판) − (고른 수를 둔 뒤 판), 둘 다 같은 AI 로 읽음
  async function quizLoss(q, i) {
    const my = a => q.c === 1 ? a.leadB : -a.leadB;
    if (q.ref == null) {
      const y = gameAt(q.t); y.toPlay = q.c;
      if (q.best >= 0) { if (y.play(q.best).err) y.play(q.best, true); }
      q.ref = my(await analyzeAt(y, false));
    }
    const z = gameAt(q.t); z.toPlay = q.c; if (z.play(i).err) z.play(i, true);
    return q.ref - my(await analyzeAt(z, false));
  }
  function quizDone(q, ok, loss, i) {
    q.tries++;
    if (ok) {
      q.st = "ok"; q.text = loss < .05 ? `정답 — AI 추천 수 ${LB(q.best)} 예요.` : `좋은 수 — AI 추천(${LB(q.best)})과 거의 같아요(차이 ${Math.max(0, loss).toFixed(1)}집).`;
      if (q.best >= 0 && q.best !== i) marks.push({ i: q.best, kind: "best" });
      window.dispatchEvent(new CustomEvent("bj:stamp", { detail: { box: root, text: "正" } }));
    } else {
      q.st = "no"; q.text = `아쉬워요 — 추천 수보다 약 ${loss.toFixed(1)}집 손해. 다시 찾아보세요${q.tries >= 2 ? " (막히면 [정답 보기])" : ""}.`;
    }
    say(q.text, ok ? "ok" : "no");
    if (recId) { const id = recId + ":" + q.t, p = rvAll().find(z => z.id === id); if (p) rvPut({ id, solved: p.solved || ok, tries: (p.tries || 0) + 1 }); }
    drawBoard(); renderReview();
  }
  function quizAnswer() {
    const q = quiz; if (!q) return;
    q.st = "shown"; marks = []; if (g.moves[q.t].i >= 0) marks.push({ i: g.moves[q.t].i, kind: "played" }); if (q.best >= 0) marks.push({ i: q.best, kind: "best" });
    q.text = `정답은 ${LB(q.best)} — 초록 원. 빨간 점선은 실제로 둔 자리. [변화도]로 이어지는 수순을 보세요.`;
    say(q.text); drawBoard(); renderReview();
  }
  // 다음 장면(목록 차례) — 끝이면 처음으로
  function nextScene(t) { const top = bigLosses().slice(0, 5); if (!top.length) return; const k = top.findIndex(l => l.t === t); startQuiz(top[(k + 1) % top.length]); }
  function closeScene() { vari = quiz = null; go(g.moves.length); }
  function showReview() { if (tab !== "play") { tab = "play"; renderTabs(); } setTimeout(() => { const b = ui.review; if (b && !b.hidden) b.scrollIntoView({ block: "nearest", behavior: "smooth" }); }, 30); }

  // 복기 진행: 읽는 판은 첫 판(0수) + 수마다 하나라 total = 수 + 1 — 화면에는 「n/모두 m수」 로(헤더 수와 같은 기준)
  const rvCount = got => `${Math.max(0, Math.min(got, reviewData.total) - 1)}/${reviewData.total - 1}수`;
  // ── 대국 끝 카드: 복기로 바로(대국 → 복기 → 다시 풀기)
  function renderEnd() {
    const box = ui.endCard; if (!box) return;
    const can = (aiReady() || webOK()) && g && g.moves.length >= 2, fin = g && (g.over || doneRec);
    if (!fin || !can || scoring || (reviewData && !reviewData.busy && !reviewData.error)) { box.hidden = true; return; }
    box.hidden = false;
    const res = g.over ? g.over.text : (g.meta && g.meta.result) || "끝난 판";
    if (reviewData && reviewData.busy) {
      const got = Object.keys(reviewData.turns).length;
      box.innerHTML = `<p><b>복기 중</b> — ${esc(reviewData.src)} 가 수마다 다시 읽어요 ${rvCount(got)}</p><progress max="${reviewData.total}" value="${got}"></progress>`;
      return;
    }
    const who = aiReady() ? "KataGo" : "브라우저 AI";
    const s = g.over && g.over.how === "score" && g.over.score; // 계가 산식(12-06 QA P2-2 · P2-4): 판 위 집 칸 · 사석 × 와 같은 수
    // U4 종국(12-07): 계가 산식을 숫자 표 한 장으로 — 집 + 따낸 돌 + 사석 (+ 덤) = 합. 판 위 집 칸 · 사석 × 와 같은 수(12-06 QA P2-2 · P2-4)
    const wTxt = g.over && g.over.winner ? `<span class="pr-endwin">${CNAME(g.over.winner)} 승</span>${s ? ` · ${Math.abs(s.diff)}집` : ""}` : esc(res);
    box.innerHTML = `<p class="pr-endh"><b>${wTxt}</b>${g.over && g.over.winner ? ` <small>${esc(res)}</small>` : ""}</p>` + (s ? `<table class="pr-endsum"><thead><tr><th></th><th>집</th><th>따낸 돌</th><th>사석</th><th>덤</th><th>합</th></tr></thead><tbody>` +
      `<tr><th><i class="pr-st b" aria-label="흑"></i></th><td>${s.terrB}</td><td>${s.capB}</td><td>${s.deadW}</td><td>—</td><td><b>${s.black}</b></td></tr>` +
      `<tr><th><i class="pr-st w" aria-label="백"></i></th><td>${s.terrW}</td><td>${s.capW}</td><td>${s.deadB}</td><td>${s.komi}</td><td><b>${s.white}</b></td></tr></tbody></table>` +
      (g.over.dead && view === null ? `<p class="sub pr-endnote">판 위 칸 = 집, × = 사석(판 위에 남았지만 죽은 것으로 치는 돌)</p>` : "") : "") + `<p class="sub">복기하면 손해가 컸던 수 · AI 추천 수 · 변화도를 짚고, 그 장면을 다시 풀어 봅니다.${reviewData && reviewData.error ? ` <span class="no">(지난 복기 실패: ${esc(reviewData.error)})</span>` : ""}</p>` +
      `<div class="row"><button class="btn pr-start" type="button" data-end="review">복기 시작 <small>${who}</small></button><button class="btn" type="button" data-end="again">같은 설정으로 한 판 더</button></div>`;
    box.querySelector("[data-end=review]").addEventListener("click", startReview);
    box.querySelector("[data-end=again]").addEventListener("click", () => newGame()); // 「새 판」 이 결과 카드 · 툴바에 둘이던 것(12-05 관찰 §4-6): 여기는 바로 다시, 툴바는 설정 바꿔 새 판

  }

  // 복기 흑/백 따로(12-05 관전 4단계): 착수 · 등급별 수 · 평균 손실(집/수) · AI 최선수 일치율 · 평균 생각 시간 — 「어느 AI 가 더 잘 뒀나」
  function sideTable() {
    const all = lossList(0), row = c => {
      const L = all.filter(l => l.c === c), k = [0, 0, 0, 0]; L.forEach(l => k[l.grade]++);
      const ds = L.filter(l => l.ds != null), avg = ds.length ? ds.reduce((a, l) => a + Math.max(0, l.ds), 0) / ds.length : null;
      const tt = g.moves.map((m, t) => m.c === c ? tlog[t] : null).filter(v => v != null), nm = (g.meta && (c === 1 ? g.meta.black : g.meta.white)) || "";
      return `<tr><th>${CNAME(c)}<small>${nm && nm !== CNAME(c) ? " " + esc(nm) : ""}</small></th><td>${L.length}</td><td><span class="pr-grade g3">${k[3]}</span> <span class="pr-grade g2">${k[2]}</span> <span class="pr-grade g1">${k[1]}</span></td>` +
        `<td>${avg == null ? "—" : avg.toFixed(2) + "집"}</td><td>${L.length ? Math.round(100 * L.filter(l => l.same).length / L.length) + "%" : "—"}</td><td>${tt.length ? secText(tt.reduce((a, v) => a + v, 0) / tt.length) : "—"}</td></tr>`;
    };
    return `<table class="pr-rvside"><thead><tr><th></th><th>착수</th><th>큰 실수 · 실수 · 아쉬움</th><th>평균 손실</th><th>AI 1순위 일치</th><th>평균 생각</th></tr></thead><tbody>${row(1)}${row(2)}</tbody></table>`;
  }
  function renderReview() {
    const box = ui.review;
    if (!reviewData || !g) { box.hidden = true; return; }
    box.hidden = false;
    const top0 = g.over || doneRec; // 끝난 판이면 복기 칸을 옆 칸 맨 위(끝 카드 아래)로
    if (top0 && box.previousElementSibling !== ui.endCard) ui.endCard.after(box);
    else if (!top0 && box.nextElementSibling) box.parentNode.appendChild(box);
    const T = reviewData.turns, n = g.moves.length, got = Object.keys(T).length;
    if (reviewData.busy || reviewData.error) {
      box.innerHTML = `<h4>복기 — ${reviewData.src || "KataGo"}</h4><p class="sub">${reviewData.error ? "복기 실패: " + esc(reviewData.error) : `읽는 중 ${rvCount(got)}…`}</p>`;
      return;
    }
    const W = 320, H = 110, x = t => 6 + (W - 12) * t / Math.max(1, n), y = w => 6 + (H - 12) * (1 - w);
    let pts = "";
    for (let t = 0; t <= n; t++) if (T[t]) pts += `${x(t).toFixed(1)},${y(T[t].winrate).toFixed(1)} `;
    const all = lossList(), top = bigLosses().slice(0, 5), cnt = [0, 0, 0, 0], np = g.moves.filter(m => m.i < 0).length; all.forEach(l => cnt[l.grade]++);
    const cur = view === null ? n : view, only = vsAI() ? me : rvOnly, solved = new Set(rvAll().filter(p => p.solved && p.rid === recId).map(p => p.t));
    let mode = "";
    if (quiz) {
      const q = quiz;
      mode = `<div class="pr-rv-mode quiz ${q.st}"><p><b>다시 풀기 · ${q.t + 1}수 장면</b> — ${CNAME(q.c)} 차례, 판을 눌러 답하세요.</p>` +
        (q.text ? `<p class="pr-rv-say">${esc(q.text)}</p>` : "") +
        `<div class="row"><button class="btn" type="button" data-q="answer">정답 보기</button><button class="btn" type="button" data-q="var">변화도</button>` +
        `<button class="btn" type="button" data-q="next">다음 장면</button><button class="btn" type="button" data-q="quit">그만</button></div></div>`;
    } else if (vari) {
      const v = vari;
      const rl = g.moves[v.t] ? LB(g.moves[v.t].i) : "";
      mode = `<div class="pr-rv-mode vari"><p><b>변화도 · ${v.t + 1}수 장면</b> — ${v.real ? `실제로 둔 수 <b>${rl}</b>(${CNAME(v.l.c)})만 놓은 판` : v.loading ? "AI 수순 읽는 중…" : `AI 수순 ${v.k}/${v.pv.length}` + (v.pv.length ? ` <small>(${v.pv.map(LB).join(" ")})</small>` : "") + ` · 빨간 점선 = 실제로 둔 ${rl}`}</p>` +
        `<div class="row"><span class="pr-seg" role="group" aria-label="수순 고르기"><button class="chip${v.real ? "" : " on"}" type="button" data-v="ai" aria-pressed="${!v.real}">AI 추천</button><button class="chip${v.real ? " on" : ""}" type="button" data-v="real" aria-pressed="${!!v.real}">실제 ${rl}</button></span>` +
        `<button class="btn" type="button" data-v="-1" aria-label="수순 한 수 앞"${v.real ? " disabled" : ""}>◀</button><button class="btn" type="button" data-v="1" aria-label="수순 한 수 뒤"${v.real ? " disabled" : ""}>▶</button>` +
        `<button class="btn" type="button" data-v="all"${v.real ? " disabled" : ""}>끝까지</button><button class="btn pr-place" type="button" data-v="quiz">${CNAME(v.l.c)} 입장에서 다시 풀기</button><button class="btn" type="button" data-v="close">닫기</button></div></div>`;
    }
    box.innerHTML = `<h4>복기 — ${reviewData.src || "KataGo"} <small>흑 승률 · 빨간 점 = 손해 큰 수</small></h4>` +
      `<svg class="pr-graph" viewBox="0 0 ${W} ${H}" role="img" aria-label="수마다 흑 승률 그래프">` +
      `<rect width="${W}" height="${H}" rx="4" fill="rgba(185,165,127,.15)"/><line x1="6" x2="${W - 6}" y1="${y(.5)}" y2="${y(.5)}" stroke="#b9a57f" stroke-dasharray="3 3"/>` +
      `<polyline points="${pts}" fill="none" stroke="currentColor" stroke-width="1.8"/>` +
      top.map(l => `<circle cx="${x(l.t + 1)}" cy="${y(T[l.t + 1].winrate)}" r="4" fill="#b8322a"/>`).join("") +
      `<line x1="${x(cur)}" x2="${x(cur)}" y1="4" y2="${H - 4}" stroke="#b8322a" stroke-width="1.2"/></svg>` +
      `<p class="pr-rv-sum">${vsAI() ? "내 착수" : only ? CNAME(only) + " 착수" : "두 쪽 착수"} ${all.length}개 <small>(모두 ${n}수${np ? ` 가운데 쉼 ${np} 뺌` : ""}${only ? ` · ${vsAI() ? "상대" : CNAME(3 - only)} 수 뺌` : n - np > all.length ? ` · 못 읽은 수 ${n - np - all.length}` : ""})</small> — <span class="pr-grade g3">큰 실수 ${cnt[3]}</span> <span class="pr-grade g2">실수 ${cnt[2]}</span> <span class="pr-grade g1">아쉬움 ${cnt[1]}</span></p>` +
      (vsAI() ? "" : sideTable() + `<div class="row pr-rvf" role="group" aria-label="손해 수 목록 보기">목록: ${[[0, "두 쪽"], [1, "흑만"], [2, "백만"]].map(([v, t]) => `<button class="chip${rvOnly === v ? " on" : ""}" type="button" data-rvf="${v}" aria-pressed="${rvOnly === v}">${t}</button>`).join("")}</div>`) +
      mode +
      (top.length ? `<ol class="pr-rvl">` + top.map(l => `<li class="${(quiz || vari) && (quiz || vari).t === l.t ? "on" : ""}">` +
        `<div class="pr-rv-h"><b>${l.t + 1}수 ${CNAME(l.c)} ${LB(g.moves[l.t].i)}</b> <span class="pr-grade g${l.grade}">${GNAME[l.grade]}</span>${solved.has(l.t) ? ' <span class="pr-solved">✓ 풀었음</span>' : ""} <small>${lossText(l)}</small></div>` +
        `<p class="pr-rv-b">AI 추천 <b>${LB(bestI(l))}</b>${l.pv.length > 1 ? ` <small>수순 ${l.pv.slice(0, 5).map(v => LB(GB.fromGTP(v, g.N))).join(" ")}</small>` : ""}</p>` +
        `<div class="row"><button class="btn" type="button" data-rv="see" data-t="${l.t}">장면</button><button class="btn" type="button" data-rv="var" data-t="${l.t}">변화도</button>` +
        `<button class="btn pr-place" type="button" data-rv="quiz" data-t="${l.t}">${CNAME(l.c)} 입장에서 다시 풀기</button></div></li>`).join("") + "</ol>"
        : `<p class="sub">크게 손해 본 수가 없어요${only ? "(내 수)" : ""} — 잘 두셨어요.</p>`);
    box.querySelector(".pr-graph").addEventListener("click", e => {
      const r = e.currentTarget.getBoundingClientRect(); go(Math.round((e.clientX - r.left) / r.width * W / (W - 12) * n));
    });
    box.querySelectorAll("[data-rvf]").forEach(b => b.addEventListener("click", () => { rvOnly = +b.dataset.rvf; renderReview(); }));
    const byT = t => top.find(z => z.t === t) || (quiz && quiz.t === t && quiz.l) || (vari && vari.t === t && vari.l);
    box.querySelectorAll("[data-rv]").forEach(b => b.addEventListener("click", () => {
      const l = byT(+b.dataset.t); if (!l) return;
      if (b.dataset.rv === "var") return showVari(l);
      if (b.dataset.rv === "quiz") return startQuiz(l);
      go(l.t); marks = [];
      if (g.moves[l.t].i >= 0) marks.push({ i: g.moves[l.t].i, kind: "played" });
      if (bestI(l) >= 0) marks.push({ i: bestI(l), kind: "best" });
      say(`${l.t + 1}수 앞의 판 — 빨간 점선은 실제로 둔 자리, 초록 원은 AI 추천(${LB(bestI(l))}).`);
      drawBoard();
    }));
    box.querySelectorAll("[data-q]").forEach(b => b.addEventListener("click", () => {
      const k = b.dataset.q, q = quiz; if (!q) return;
      if (k === "answer") quizAnswer(); else if (k === "var") showVari(q.l); else if (k === "next") nextScene(q.t); else closeScene();
    }));
    box.querySelectorAll("[data-v]").forEach(b => b.addEventListener("click", () => {
      const k = b.dataset.v, v = vari; if (!v) return;
      if (k === "ai" || k === "real") { v.real = k === "real"; clack(true); drawBoard(); renderReview(); }
      else if (k === "all") variStep(v.pv.length); else if (k === "quiz") startQuiz(v.l); else if (k === "close") closeScene(); else variStep(+k);
    }));
  }

  // ── 끝난 판을 열어 복기(첫 화면 「복기하기」 · 대국 시작 화면): ?review=1 → 가장 최근에 끝난 판, ?review=quiz → 남은 복기 문제
  function openForReview(rec, then) {
    openRec(rec);
    if (then) then();
  }
  function lastDone() { return store.get(GKEY, []).find(r => r.done && r.n >= 2); }
  function reviewLast() {
    const r = lastDone(); if (!r) { say("아직 끝난 대국이 없어요 — 한 판 두고 나면 여기서 복기해요."); return false; }
    openForReview(r, () => { if (!reviewData) startReview(); else { showReview(); say("복기 — 손해가 컸던 수의 [다시 풀기]로 그 장면을 풀어 보세요.", "ok"); } });
    return true;
  }
  function openProblem(p) {
    const rec = store.get(GKEY, []).find(r => r.id === p.rid) || { id: p.rid, sgf: p.sgf, done: true, opp: "human", me: p.c, n: 0 };
    openForReview(rec, () => {
      const l = reviewData && bigLosses().find(z => z.t === p.t) || { t: p.t, c: p.c, d: p.wr || 0, ds: p.ds, best: p.best, pv: p.pv || [], grade: p.grade || 2 };
      startQuiz(l);
    });
  }

  // ── 화면 조각
  // 엔진 「준비 상태」(KataGo 다리 · 브라우저 AI)와 「이번 대국에서 실제로 쓰는 엔진 · 급수」를 따로 보인다(12-05 개선)
  const engDesc = a => a.eng === "web" ? `브라우저 AI ${rankName(a.rank)} <small>작은 신경망${webBackend === "webgpu" ? " · GPU" : ""}</small>`
    : a.rank === "max" ? "KataGo 최강 <small>보통 모델 그대로</small>" : a.rank === "pro" ? "KataGo 프로 흉내 <small>+ 수읽기</small>" : `KataGo ${rankName(a.rank)} <small>사람 흉내</small>`;
  const anaName = () => aiReady() ? "KataGo" : webOK() ? "브라우저 AI" : "없음";
  function renderEngine() {
    const st = engine.state;
    ui.engine.className = "pr-engine " + st;
    const kg = st === "ready" ? "<b>KataGo</b> <i class=\"pr-dot ok\"></i>준비됨 <small>사람 흉내 " + rankName(kgRanks()[0]) + "~" + rankName(kgRanks().filter(x => !KG_ONLY.includes(x)).pop()) + (kgRanks().includes("pro") ? " · 프로 · 최강" : "") + "</small>"
      : st === "starting" ? "<b>KataGo</b> <i class=\"pr-dot wait\"></i>켜는 중 <small>" + esc(engine.message) + "</small>" + (engine.prepSince ? ` <small class="pr-prep-t">${prepT()}</small>` : "")
      : st === "error" ? "<b>KataGo</b> <i class=\"pr-dot no\"></i>" + (/꺼졌/.test(engine.message || "") ? "꺼짐" : "오류") + " <small>" + esc(engine.message) + "</small>"
      : "<b>KataGo</b> <i class=\"pr-dot no\"></i>꺼짐 <small>" + (TAURI ? "다리가 답하지 않아요" : "다리 없음") + "</small>";
    const web = "<b>브라우저 AI</b> " + (webOK() ? "<i class=\"pr-dot ok\"></i>쓸 수 있음" : "<i class=\"pr-dot no\"></i>웹 서버로 열어야 함");
    ui.engine.innerHTML = `<span class="pr-eng-lab">엔진 상태</span><span>${kg}</span><span>${web}</span>` +
      (st === "ready" || st === "starting" ? "" : (TAURI ? ' <button class="btn" type="button" data-kg-restart>KataGo 다시 켜기</button>' : "") + ' <button class="btn" type="button" data-kg-help>KataGo 받는 곳 · 켜는 법</button>') +
      `<span class="pr-eng-note">준비 상태일 뿐 — 실제 상대는 아래 「상대」에서 고른 엔진이에요.</span>`;
    const hb = ui.engine.querySelector("[data-kg-help]"); if (hb) hb.addEventListener("click", () => openSettings("katago"));
    const rb = ui.engine.querySelector("[data-kg-restart]"); if (rb) rb.addEventListener("click", kgRestart);
    renderSetup(); renderMatch(); if (g) { renderFail(); renderAll(); } // 엔진 상태가 바뀌면 주황 칸 단추도 새로(12-06 QA P3-10 — 엔진만 꺼진 뒤에도 [AI 다시 두기] 가 남던 것)
    if (!ui.settings.hidden) renderSettings();
  }
  // 관전 한쪽: KataGo 로 골랐는데 다리가 꺼졌으면 「KataGo n단 꺼짐」(브라우저 AI 로 바꾸기 전까지)
  const avaDesc = c => { const [e, r] = String((avaSides ? avaSides[c - 1] : c === 1 ? S.aiB : S.aiW) || "web:1d").split(":"); return e === "ai" && !aiReady() ? `KataGo ${rankName(r)} <small>꺼짐</small>` : engDesc(sideAI(c)); };
  // 대국 중 옆 칸: 이 판에서 실제로 두는 엔진 · 급수와 분석에 쓰는 엔진
  function renderMatch() {
    const box = ui.match; if (!box || !g) return;
    let t;
    if (doneRec && !vsAI() && !ava()) t = `기보 — 흑 ${esc(g.meta && g.meta.black || "흑")} · 백 ${esc(g.meta && g.meta.white || "백")}`;
    else if (ava()) t = `흑 ${avaDesc(1)} · 백 ${avaDesc(2)}` + ([S.aiB, S.aiW].some(v => String(v || "").startsWith("ai:")) && !aiReady() ? ' <span class="no">KataGo 꺼짐 — 다시 켜거나 브라우저 AI 로 바꿔 계속</span>' : "");
    else if (vsAI()) t = `상대 ${engDesc(sideAI(3 - me))}` + (S.opp === "ai" && !aiReady() ? ' <span class="no">KataGo 연결 끊김 — 다리를 켜면 이어 둠</span>' : "");
    else t = "사람끼리";
    box.innerHTML = `<span class="pr-m-who">${t}</span><span class="pr-m-ana">형세 · 조언 · 복기: ${anaName()}</span>`;
  }
  // 대국 시작 화면: 지금 고른 대로면 이번 판이 어떤 엔진 · 급수인지 한 줄로
  function pickText() {
    const sd = v => { const [e, r] = String(v || "web:1d").split(":"); if (e === "ai" && !aiReady()) return `KataGo ${rankName(r)} <small>꺼짐 — 다리가 켜지면 씀</small>`; const eng = e === "ai" ? "ai" : "web"; return engDesc({ eng, rank: fitRank(eng, r) }); };
    const who = ava() ? `흑 ${sd(S.aiB)} · 백 ${sd(S.aiW)}` : vsAI() ? `상대 ${engDesc({ eng: S.opp, rank: fitRank(S.opp, S.rank) })}` : "사람끼리";
    return `<b>이번 대국</b> — ${who} · ${S.size}줄 · ${S.handicap >= 2 ? S.handicap + "점" : "호선"} <span class="pr-m-ana">형세 · 조언 · 복기: ${anaName()}</span>`;
  }

  // ── 설정 창: 바둑판 모양 · 색, 초읽기 목소리, 소리 · 착점 확인, KataGo 안내
  function openSettings(focus) {
    ui.settings.hidden = false; renderSettings();
    const t = focus === "katago" ? ui.settings.querySelector(".pr-kg") : ui.settings;
    if (t) { if (t.tagName === "DETAILS") t.open = true; t.scrollIntoView({ block: "nearest", behavior: "smooth" }); }
  }
  function lookChips(onPick) {
    const wrap = h("div");
    const L = look(), set = (k, v) => { const nl = Object.assign(look(), { [k]: v }); if (LOOK) { LOOK = nl; setLook(LOOK); } else lookTmp = nl; onPick(); if (g) drawBoard(); };
    const row = (label, opts, key) => {
      const r = h("div", "pr-opt"); r.appendChild(h("span", "pr-lab", label));
      const box = h("div", "levels"); box.setAttribute("role", "group"); box.setAttribute("aria-label", label);
      opts.forEach(o => { const b = h("button", "chip" + (L[key] === o.v ? " on" : ""), o.t); b.type = "button"; b.setAttribute("aria-pressed", L[key] === o.v); b.addEventListener("click", () => set(key, o.v)); box.appendChild(b); });
      r.appendChild(box); wrap.appendChild(r);
    };
    if (window.Board25D) { // 보기(bj.board.view) — 판 모양 · 색과 따로 기억
      const r = h("div", "pr-opt"); r.appendChild(h("span", "pr-lab", "보기"));
      const box = h("div", "levels"); box.setAttribute("role", "group"); box.setAttribute("aria-label", "보기");
      [["2d", "평면"], ["25d", "입체 <small>뒤로 눕힌 판</small>"]].forEach(([v, t]) => { const on = Board25D.view() === v, b = h("button", "chip" + (on ? " on" : ""), t); b.type = "button"; b.setAttribute("aria-pressed", on); b.addEventListener("click", () => { Board25D.set(v); onPick(); if (g) drawBoard(); }); box.appendChild(b); });
      r.appendChild(box); wrap.appendChild(r);
    }
    row("판 모양", [{ v: "flat", t: '<i class="pr-sw flat"></i>얇게' }, { v: "25d", t: '<i class="pr-sw d3"></i>두껍게 <small>두께 · 그림자</small>' }], "style");
    row("판 색", Object.keys(LOOKS).map(k => ({ v: k, t: `<i class="pr-sw" style="background:linear-gradient(135deg,${LOOKS[k].a},${LOOKS[k].b})"></i>${LOOKS[k].t}` })), "color");
    return wrap;
  }
  function renderSettings() {
    const box = ui.settings; box.textContent = "";
    const head = h("div", "pr-sethead"); head.appendChild(h("h4", "", "⚙ 대국실 설정"));
    const close = h("button", "btn", "닫기"); close.type = "button"; close.addEventListener("click", () => { box.hidden = true; }); head.appendChild(close);
    box.appendChild(head);
    box.appendChild(lookChips(renderSettings));
    if (SF && SF.settingRow) box.appendChild(SF.settingRow(() => { renderSettings(); renderSetup(); if (g) renderPlayers(); }));   // 12-03 사범 얼굴 모양(지금 · 옛 PC 게임풍 · 격투 대전풍)
    // 목소리
    const vr = h("div", "pr-opt"); vr.appendChild(h("span", "pr-lab", "초읽기 목소리"));
    const vb = h("div", "pr-voice"), sel = document.createElement("select"), list = voiceList();
    sel.setAttribute("aria-label", "초읽기 목소리");
    const REC = window.Voice ? Voice.packs.map(o => ({ id: "rec:" + o.id, t: "🎙 " + o.t })) : [];
    const og = (label, arr) => { const gr = document.createElement("optgroup"); gr.label = label; arr.forEach(o => { const op = document.createElement("option"); op.value = o.id; op.textContent = o.t; gr.appendChild(op); }); sel.appendChild(gr); };
    if (REC.length) og("녹음 목소리(아나운서)", REC);
    og("기기 합성 목소리", list);
    const cur = window.Voice && Voice.on() ? "rec:" + Voice.pack() : voiceId(getVoice());
    sel.value = REC.concat(list).some(o => o.id === cur) ? cur : (REC[0] || list[0]).id;
    const pickV = () => {
      if (sel.value.startsWith("rec:")) { Voice.setPack(sel.value.slice(4)); return; }
      if (window.Voice) Voice.setPack("");
      const [name, p, r] = sel.value.split("|"); setVoice({ name, pitch: +p || 1, rate: +r || 1 });
    };
    const hear = full => { if (window.Voice && Voice.on()) Voice.preview(); else speak(full ? "대국을 시작합니다. 삼십 초. 하나, 둘, 셋" : "삼십 초. 하나, 둘, 셋"); };
    sel.addEventListener("change", () => { pickV(); if (S.sound) hear(false); renderSettings(); });
    const tryb = h("button", "btn", "들어 보기"); tryb.type = "button"; tryb.addEventListener("click", () => { pickV(); const was = S.sound; S.sound = true; hear(true); S.sound = was; });
    const cnt = h("label", "pr-cnt", '<input type="checkbox"> 초읽기를 목소리로 <small>(끄면 삑 소리)</small>');
    cnt.querySelector("input").checked = getVoice().count !== false;
    cnt.querySelector("input").addEventListener("change", e => setVoice({ count: e.target.checked }));
    vb.appendChild(sel); vb.appendChild(tryb); vb.appendChild(cnt);
    const nko = window.speechSynthesis ? speechSynthesis.getVoices().filter(v => /^ko/i.test(v.lang)).length : 0;
    vb.appendChild(h("small", "sub", !window.speechSynthesis ? "이 브라우저는 음성 합성이 없어요." :
      window.Voice && Voice.on() ? "녹음 목소리: 대국 시작 · 초읽기(10초 · 20초 · 하나~열 · 남은 횟수 · 시간패)를 사람 목소리로. 대국 끝 알림은 기기 목소리로." :
      (nko ? `이 기기의 한국어 목소리 ${nko}개` : "이 기기에 한국어 목소리가 없어 기본 목소리를 씁니다") + " + 높낮이 · 빠르기로 바꾼 목소리. 대국 시작 · 끝 알림도 이 목소리로."));
    vr.appendChild(vb); box.appendChild(vr);
    box.appendChild(chips("소리", "sound", [{ v: true, t: "돌 소리 · 목소리" }, { v: false, t: "끄기" }], renderSettings));
    if (window.Sfx) { const r = h("div", "pr-opt"); r.appendChild(h("span", "pr-lab", "효과음 음량")); r.appendChild(Sfx.control("")); box.appendChild(r); }
    box.appendChild(chips("착점 확인", "confirm", [{ v: true, t: "켜기 <small>두 번 눌러 착점</small>" }, { v: false, t: "끄기" }], renderSettings));
    if (window.BJMotion) { // 착점 움직임(bj.move.anim) — 장기 · 문제 방과 함께 씀
      const r = h("div", "pr-opt"); r.appendChild(h("span", "pr-lab", "착점 움직임"));
      const bx = h("div", "levels"); bx.setAttribute("role", "group"); bx.setAttribute("aria-label", "착점 움직임");
      [[true, "켜기"], [false, "끄기"]].forEach(([v, t]) => { const on = BJMotion.on() === v, b = h("button", "chip" + (on ? " on" : ""), t); b.type = "button"; b.setAttribute("aria-pressed", on); b.addEventListener("click", () => { BJMotion.set(v); renderSettings(); }); bx.appendChild(b); });
      r.appendChild(bx); box.appendChild(r);
    }
    // KataGo 안내
    const kg = h("details", "pr-kg");
    const st = engine.state, files = engine.files || {};
    kg.innerHTML = `<summary>KataGo 안내 — 무엇인지 · 받는 곳 · 폴더 · 켜는 법</summary>
      <p><b>KataGo</b> 는 누구나 쓸 수 있는 공개(오픈소스) 바둑 AI 입니다. 대국실은 「사람 흉내 모델」로 5급~2단처럼 두고, 「보통 모델」로 형세판단 · AI 조언 · 해설을 합니다. 없어도 사람끼리 · 브라우저 AI 는 됩니다.</p>
      <p><b>받는 곳</b> (모두 무료)</p>
      <ul>
        <li>엔진: <a href="https://github.com/lightvector/KataGo/releases" target="_blank" rel="noopener">github.com/lightvector/KataGo/releases</a> — 윈도는 그래픽 카드가 있으면 <code>…-opencl-windows-x64.zip</code>, 없으면 <code>…-eigenavx2-windows-x64.zip</code>(CPU, 느림).</li>
        <li>보통 모델: <a href="https://katagotraining.org/networks/" target="_blank" rel="noopener">katagotraining.org/networks</a> 의 <code>kata1-b18c384nbt-…bin.gz</code> 하나(약 95MB).</li>
        <li>사람 흉내 모델: 엔진과 같은 릴리스 페이지(v1.15.0 부터)의 <code>b18c384nbt-humanv0.bin.gz</code>(약 95MB).</li>
      </ul>
      <p><b>어느 폴더에</b> — 바둑왕 폴더 맨 위 <code>engine/katago/</code> 에 셋을 둡니다: <code>bin/katago.exe</code>(zip 을 풀어 bin 폴더로) · <code>kata1-….bin.gz</code> · <code>…human….bin.gz</code>. 다른 곳에 두려면 다리를 켤 때 <code>KATAGO_DIR</code> 에 그 폴더를 적어요.</p>
      <p><b>다리 켜기</b> — 이 PC 에서 <code>python docs/baduk/tools/katago_bridge.py</code> → <code>127.0.0.1:8766</code>. 이 화면이 저절로 찾아 위 줄이 「준비됨」으로 바뀝니다. OpenCL 판은 처음 한 번 그래픽 맞추기에 몇 분~20분 걸려요.</p>
      <p><b>PC 앱에서는</b> — 바둑왕 앱에 엔진과 다리를 함께 싣고, 앱을 열면 저절로 켜지게 합니다(따로 할 일 없음).</p>
      <p class="sub">지금: ${st === "ready" ? "준비됨" : st === "starting" ? "켜는 중" : st === "error" ? "오류 — " + esc(engine.message) : "다리 없음"}${bridge ? " · 다리 " + esc(bridge) : ""}${engine.files ? ` · 엔진 ${files.exe ? "있음" : "없음"} · 보통 모델 ${files.normal ? "있음" : "없음"} · 사람 흉내 모델 ${files.human ? "있음" : "없음"}` : ""}</p>`;
    box.appendChild(kg);
  }

  function chips(label, key, opts, after) {
    const row = h("div", "pr-opt"); row.appendChild(h("span", "pr-lab", label));
    const box = h("div", "levels"); box.setAttribute("role", "group"); box.setAttribute("aria-label", label);
    opts.forEach(o => {
      const b = h("button", "chip" + (S[key] === o.v ? " on" : ""), o.t); b.type = "button";
      b.setAttribute("aria-pressed", S[key] === o.v);
      if (o.off) { b.disabled = true; b.title = o.off; }
      b.addEventListener("click", () => { S[key] = o.v; store.set("bj.play.settings", S); (after || renderSetup)(); });
      box.appendChild(b);
    });
    row.appendChild(box); return row;
  }
  // 대국 시작 화면의 초읽기 목소리 고르기(12-02) — 녹음 1~3 · 기기 목소리(자세한 것은 ⚙ 설정) · 삑. 누르면 짧게 들려 줌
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
        if (o.v === "beep") setVoice({ count: false });
        else { setVoice({ count: true }); if (window.Voice) Voice.setPack(o.v.startsWith("rec:") ? o.v.slice(4) : ""); }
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
    if (pendingCur) { // 다시 왔을 때: 두던 판 이어 두기?
      const c = pendingCur, ask = h("div", "pr-resume");
      ask.innerHTML = `<p><b>두던 판이 있어요</b> — ${c.size || ""}줄 · ${c.n != null ? c.n + "수" : ""} · ${esc(oppText({ opp: c.S && c.S.opp, rank: c.S && c.S.rank }))}. 이어 둘까요?</p>`;
      const r = h("div", "row"), yes = h("button", "btn pr-start", "이어 두기"), no = h("button", "btn", "새 판 고르기 <small>두던 판은 내 기보에</small>");
      yes.type = no.type = "button";
      yes.addEventListener("click", () => { pendingCur = null; if (restore()) { showSetup(false); if (isAiTurn()) aiMove(); else startClock(); } else renderSetup(); });
      no.addEventListener("click", () => {
        if (restore()) { saveRec(); g = null; store.del("bj.play.cur"); recId = 0; }
        pendingCur = null; renderSetup();
      });
      r.appendChild(yes); r.appendChild(no); ask.appendChild(r); box.appendChild(ask);
    }
    { // 복기로 바로(12-05 개선): 가장 최근에 끝난 판 복기 · 남은 복기 문제 이어 풀기
      const last = lastDone(), left = rvOpen();
      if (last || left.length) {
        const rv = h("div", "pr-rvgo");
        rv.innerHTML = `<p><b>복기</b> — ${last ? `지난 대국(${esc(last.d.slice(5, 10).replace("-", "."))} · ${esc(oppText(last))} · ${esc(last.result || "끝")})${last.review ? " · 해설 있음" : ""}` : ""}${left.length ? `${last ? " · " : ""}다시 풀 장면 <b>${left.length}</b>개` : ""}</p>`;
        const row = h("div", "row");
        if (last) { const b = h("button", "btn", last.review ? "지난 대국 복기 보기" : "지난 대국 복기하기"); b.type = "button"; b.addEventListener("click", reviewLast); row.appendChild(b); }
        if (left.length) { const b = h("button", "btn pr-place", `복기 문제 이어 풀기 <small>${left[0].n || left[0].t + 1}수 장면</small>`); b.type = "button"; b.addEventListener("click", () => openProblem(left[0])); row.appendChild(b); }
        rv.appendChild(row); box.appendChild(rv);
      }
    }
    if (!LOOK) { // 처음 한 번: 판 고르기
      const first = h("div", "pr-first");
      first.appendChild(h("p", "", "<b>처음 오셨네요 — 바둑판을 골라 주세요.</b> 다음부터는 그대로 쓰고, 언제든 ⚙ 설정에서 바꿀 수 있어요."));
      first.appendChild(lookChips(renderSetup));
      const ok = h("button", "btn", "이 판으로 정하기"); ok.type = "button";
      ok.addEventListener("click", () => { LOOK = look(); setLook(LOOK); renderSetup(); });
      first.appendChild(ok); box.appendChild(first);
    }
    if (swapNote) box.appendChild(h("p", "sub pr-plan pr-swapnote", esc(swapNote.text)));
    const off = aiReady() ? null : "AI 준비 중";
    if (S.opp === "ai" && off && !box.hidden) S.opp = "human";
    const kgSpan = () => { const r = kgRanks(); return rankName(r[0]) + "~" + rankName(r.filter(x => !KG_ONLY.includes(x)).pop()) + (r.includes("pro") ? " · 프로 · 최강" : ""); };
    box.appendChild(chips("상대", "opp", [{ v: "human", t: "사람끼리" }, { v: "ai", t: `KataGo <small>${kgSpan()}</small>`, off },
      { v: "web", t: "브라우저 AI <small>작은 신경망</small>", off: webOK() ? null : "웹 서버로 열어야 해요" },
      { v: "aivai", t: "AI 대 AI <small>관전</small>", off: webOK() || aiReady() ? null : "웹 서버로 열거나 KataGo 다리를 켜야 해요" }]));
    if (S.opp === "web") box.appendChild(h("p", "sub pr-plan", WEB_NOTE));
    if (vsAI()) {
      const list = S.opp === "ai" ? kgRanks() : RANKS;
      if (!list.includes(S.rank)) S.rank = fitRank(S.opp, S.rank);
      box.appendChild(chips("AI 세기", "rank", list.map(r => ({ v: r, t: rankName(r) }))));
      if (SF) { const SB = window.Sabeom, ch = SF.baduk(S.rank, S.opp); box.appendChild(h("div", "", SF.card(SB && SB.pick ? SB.dress(ch, SB.pick({ vsAI: true, rank: S.rank, size: S.size, handicap: S.handicap })) : ch))); }   // 고른 사범의 판이면 그 사범
      box.appendChild(h("p", "sub pr-plan", S.opp === "ai"
        ? "9급~5단은 그 급수 사람이 둘 법한 수(KataGo 사람 흉내 모델). <b>프로</b>는 2023년 프로 기보 흉내에 수읽기를 더함, <b>최강</b>은 KataGo 그대로(프로보다 훨씬 셈). 프로 · 최강은 한 수에 몇 초."
        : "브라우저 AI 세기는 같은 급수 KataGo 사람 흉내와 두어 맞췄어요(19줄, 12-06 에 9 · 13줄도 다시 재어 같은 이름끼리 반반 안팎). 판이 작을수록 한 판 운이 커서 몇 판은 한쪽으로 기울 수 있어요. 6급~8급은 세기 차이가 작아요."));
    }
    if (ava()) {   // 흑 · 백 AI 고르기(고르기 칸) · 빠르기
      const opts = [].concat(webOK() ? RANKS.map(r => ["web:" + r, "브라우저 AI " + rankName(r)]) : [], aiReady() ? kgRanks().map(r => ["ai:" + r, "KataGo " + rankName(r)]) : []);
      // KataGo 로 골라 둔 쪽은 다리가 꺼져 있어도(켜는 중 · 앱을 막 켬) 그대로 둠 — 예전엔 목록에 없다고 「브라우저 AI 1단」으로 덮어써,
      //   다리가 켜지는 사이 로비가 다시 그려지면 두던 판의 백까지 바뀌었음(12-05 QA P1-3 · P2-10)
      [S.aiB, S.aiW].forEach(v => { if (String(v || "").startsWith("ai:") && !opts.some(o => o[0] === v)) opts.push([v, `KataGo ${rankName(v.slice(3))} (꺼짐 — 다리가 켜지면 씀)`]); });
      const prefer = (re, d) => (opts.find(o => re.test(o[0])) || opts[0] || [d])[0];
      if (!S.aiB || !opts.some(o => o[0] === S.aiB)) S.aiB = prefer(/:1k$/, "web:1k");
      if (!S.aiW || !opts.some(o => o[0] === S.aiW)) S.aiW = prefer(/:1d$/, "web:1d");
      ["aiB", "aiW"].forEach(k => {
        const row = h("div", "pr-opt"); row.appendChild(h("span", "pr-lab", k === "aiB" ? "흑 AI" : "백 AI"));
        // 엔진 → 급수 두 칸으로 고름(12-06 QA UI 현황 §2-1 — 엔진으로 묶어도 30여 개가 한 목록이라 찾기 어려웠음)
        const side = k === "aiB" ? "흑" : "백", pre = String(S[k]).replace(/:.*$/, ":"), mk = (lab, list, cur) => {
          const sel = document.createElement("select"); sel.className = "pr-sel"; sel.setAttribute("aria-label", side + " AI " + lab);
          list.forEach(([v, t]) => { const o = document.createElement("option"); o.value = v; o.textContent = t; o.selected = cur === v; sel.appendChild(o); });
          return sel;
        };
        const engs = [["web:", "브라우저 AI"], ["ai:", "KataGo"]].filter(([e]) => opts.some(([v]) => v.startsWith(e)));
        const se = mk("엔진", engs, pre), sr = mk("급수", opts.filter(([v]) => v.startsWith(pre)).map(([v, t]) => [v, t.replace(/^(브라우저 AI|KataGo) /, "")]), S[k]);
        se.addEventListener("change", () => { // 엔진을 바꾸면 같은 급수(없으면 1단 · 첫 칸)로
          const e = se.value, r = String(S[k]).replace(/^.*:/, ""), list = opts.filter(([v]) => v.startsWith(e));
          S[k] = (list.find(([v]) => v === e + r) || list.find(([v]) => v === e + "1d") || list[0])[0]; store.set("bj.play.settings", S); renderSetup();
        });
        sr.addEventListener("change", () => { S[k] = sr.value; store.set("bj.play.settings", S); vsBox(); const pk = box.querySelector(".pr-pick"); if (pk) pk.innerHTML = pickText(); });
        row.appendChild(se); row.appendChild(sr); box.appendChild(row);
      });
      const sw = h("button", "btn pr-swap", "⇄ 흑백 바꾸기"); sw.type = "button";
      sw.addEventListener("click", () => { [S.aiB, S.aiW] = [S.aiW, S.aiB]; store.set("bj.play.settings", S); renderSetup(); });
      box.appendChild(sw);
      const vsEl = h("div"), sideCh = k => { const [e, r] = String(S[k]).split(":"); return SF.baduk(r, e); };
      const vsBox = () => { if (SF) vsEl.innerHTML = SF.vs(sideCh("aiB"), sideCh("aiW"), "흑", "백"); };
      vsBox(); box.appendChild(vsEl);
      S.speed = SPD(S.speed);
      box.appendChild(chips("빠르기", "speed", [{ v: 800, t: "빠르게" }, { v: 2500, t: "보통" }, { v: 6000, t: "천천히" }]));
      if (![1, 4, 10].includes(+S.leagueN)) S.leagueN = 1;
      box.appendChild(chips("연속 대국", "leagueN", [{ v: 1, t: "한 판" }, { v: 4, t: "4판 <small>흑백 바꿔</small>" }, { v: 10, t: "10판" }]));
      if (S.avaEnd !== "off") S.avaEnd = "on";
      if (S.swingStop !== "on") S.swingStop = "off";
      box.appendChild(chips("승부처", "swingStop", [{ v: "off", t: "알리기만 <small>승률 20%p 넘게 바뀐 수</small>" }, { v: "on", t: "멈추고 조언" }]));
      box.appendChild(chips("돌 던지기", "avaEnd", [{ v: "on", t: "기울면 던짐 <small>승률 3% 아래 10수</small>" }, { v: "off", t: "끝까지 둠" }]));
      box.appendChild(h("p", "sub pr-plan", "AI 끼리 둡니다. 두는 중에 ⏸ 멈춤(Space) · ◀ ▶ 지난 수(← →) · 빠르기는 판 아래에서도. 결과가 기울면 열세 쪽이 돌을 던지거나 판 아래 [끝내기], 아니면 계가도 저절로 · 끝나면 [복기 시작]으로 승부처."));
    }
    box.appendChild(chips("판", "size", [19, 13, 9].map(n => ({ v: n, t: n + "줄" }))));
    const maxH = S.size === 9 ? 5 : 9;
    if (S.handicap > maxH) S.handicap = maxH;
    box.appendChild(chips("접바둑", "handicap", [{ v: 0, t: "호선 <small>덤 6.5</small>" }].concat([2, 3, 4, 5, 6, 7, 8, 9].filter(k => k <= maxH).map(k => ({ v: k, t: k + "점" })))));
    if (vsAI() && !S.handicap) box.appendChild(chips("내 돌", "color", [{ v: "black", t: "흑" }, { v: "white", t: "백" }, { v: "nigiri", t: "돌 가리기" }]));
    box.appendChild(chips("초읽기", "byo", [{ v: "none", t: "없음" }, { v: "30x3", t: "30초 3회" }, { v: "30x5", t: "30초 5회" }]));
    if (S.byo && S.byo !== "none") box.appendChild(voiceChips());
    box.appendChild(h("p", "sub", '착점 확인 · 소리 · 초읽기 목소리 · 판 모양은 <button class="btn" type="button" data-open-set>⚙ 설정</button> 에서.'));
    box.lastChild.querySelector("[data-open-set]").addEventListener("click", () => openSettings());
    const w = planWeek(), adv = planAdvice(w);
    if (ava()) renderLeagueLog(box); // 관전: 연습 계획 대신 엔진 대결 기록
    const plan = h("p", "sub pr-plan", `연습 계획 — 1~4주 4점 → 5~8주 2~3점 → 9~12주 호선. ` +
      (w ? `지금 <b>${w}주째</b>, 권하는 판: <b>${adv.text}</b>.` : `첫 AI 대국 날부터 주를 셉니다.`) +
      (S.handicap !== adv.h && vsAI() ? ` <button class="btn" type="button" data-adv>권하는 대로(${adv.h ? adv.h + "점" : "호선"})</button>` : ""));
    if (!ava()) box.appendChild(plan);
    const ab = plan.querySelector("[data-adv]"); if (ab) ab.addEventListener("click", () => { S.handicap = adv.h; store.set("bj.play.settings", S); renderSetup(); });
    const log = store.get("bj.play.log", []).slice(0, 5);
    if (log.length) box.appendChild(h("p", "sub pr-log", "최근 AI 대국: " + log.map(l => `${l.d.slice(5)} ${l.rank.startsWith("web") ? "브라우저AI" + rankName(l.rank.slice(3)) : rankName(l.rank)} ${l.h ? l.h + "점" : "호선"} ${l.won ? "승" : "패"}`).join(" · ")));
    box.appendChild(h("p", "pr-pick", pickText()));
    const go = h("div", "row");
    const start = h("button", "btn pr-start", ava() && +S.leagueN > 1 ? `연속 대국 시작 <small>${S.leagueN}판</small>` : "대국 시작"); start.type = "button";
    start.addEventListener("click", () => { if (ava() && +S.leagueN > 1) { const old = lgCur(); if (old) lgEnd(old, true); newGame({ league: lgStart() }); } else newGame(); });
    go.appendChild(start);
    if (g && !g.over) { const back = h("button", "btn", "두던 판으로"); back.type = "button"; back.addEventListener("click", () => showSetup(false)); go.appendChild(back); }
    box.appendChild(go);
    const mine = h("details", "pr-mine"); mine.innerHTML = `<summary>내 기보 (${store.get(GKEY, []).length}판) — 열기 · SGF 내보내기 · 가져오기</summary>`;
    const mb = h("div"); mine.appendChild(mb); renderGames(mb); box.appendChild(mine);
  }
  // 브라우저 AI 안내(세기 맞추기 결과에 따라 고침 — 작업내역 11-28)
  const WEB_NOTE = "브라우저 AI: KataGo 의 옛 작은 신경망(b10c128)을 이 브라우저에서만 돌려, 읽기 없이 첫 느낌(정책)으로 둡니다. 세기는 가끔 「한눈팔기」(가장 좋은 수 대신 그럴듯한 다른 수)를 섞어 같은 급수 KataGo 사람 흉내와 비슷하게 맞췄어요(19줄 6판씩, 9 · 13줄 8~12판씩 대국으로 잼). 웹GPU 가 되는 브라우저는 그래픽 칩으로 한 수 순식간, 안 되면 1~2초. 처음 한 번 약 6MB 를 읽습니다.";
  function showSetup(on) {
    if (swapNote && swapNote.opp) S.opp = on || swapNote.gid !== gameId || !g || g.over ? swapNote.opp : "web"; // 로비에선 고른 KataGo, 두던 판으로 돌아가면 이 판의 브라우저 AI
    if (on) probe(); if (on && ava() && g && !g.over) paused = true; ui.setup.hidden = !on; ui.game.hidden = on; if (on) { stopClock(); renderSetup(); } else if (g) renderAll(); }

  function renderPlayers() {
    if (!g || !ui.players) return;
    const b = byo(), same = (() => { const x = charOf(1), y = charOf(2); return !!(x && y && x.look === y.look); })();
    ui.players.innerHTML = [1, 2].map(c => {
      const turn = !g.over && !scoring && g.toPlay === c && view === null;
      let clock = "";
      if (b && !(vsAI() && c !== me)) {
        const running = clk.side === c, left = running ? clk.left : b.sec;
        clock = `<span class="pr-clock${running && left <= 10 ? " hurry" : ""}">${left}<small>초 · ${"●".repeat(Math.max(0, clk.per[c]))}${"○".repeat(Math.max(0, b.n - clk.per[c]))}</small></span>`;
      }
      const ch0 = charOf(c), ch = ch0 && same && c === 2 ? Object.assign({}, ch0, { b: 1 }) : ch0, st = `<i class="pr-st ${c === 1 ? "b" : "w"}"></i>`; // 같은 사범끼리면 백 쪽은 B(좌우 뒤집기 · 차가운 바탕, U5)   // AI 사범은 얼굴 · 이름으로(sabeom_face.js, 12-02)
      // AI 대 AI: 제목 = 엔진 + 급수(누가 어느 엔진인지), 사범 이름은 아래 작은 글로(12-05 관전 2단계 — 두 칸이 모두 「서 사범」 이던 것)
      // U4(12-07): 이름 아래 = 「흑 · 급수」, 오른쪽 = 시계 · 결과 배지 위에 「따낸 돌 n」
      const sub = ava() ? `${CNAME(c)}${ch ? " · " + esc(ch.name) : ""}${think[c] != null ? ` · 지난 수 ${secText(think[c])}` : ""}` : ch ? `${CNAME(c)} · ${esc(ch.rank)}` : nameOf(c) === CNAME(c) ? "사람" : CNAME(c);
      // 끝난 판: 이긴 쪽 카드에 「승」 배지 · 테두리, 진 쪽은 흐리게(12-06 사용자 요청 U3 — 누가 이겼는지 한눈에)
      const ov = g.over, res = ov && !scoring ? (ov.winner === c ? "won" : "lost") : ""; // 「win」 은 win.js 의 전체 화면 덮개 이름이라 피함
      if (res) clock = `<span class="pr-res ${res}">${res === "won" ? "승" + (ov.how === "score" && ov.score ? `<small> · ${Math.abs(ov.score.diff)}집</small>` : ov.how === "resign" ? "<small> · 불계</small>" : ov.how === "time" ? "<small> · 시간</small>" : "") : "패"}</span>`;
      const rt = `<span class="pr-rt">${clock}<small class="pr-cap">따낸 돌 ${g.caps[c]}</small></span>`;
      return `<div class="pr-pl${ch ? " sf-on" : ""}${turn ? " turn" : ""}${res ? " pr-" + res : ""}"${ch ? ` title="${esc(SF.tip(ch))}"` : ""}>${ch ? SF.face(ch, st) : st}<b></b><small>${sub}<span class="pr-capn"> · 따낸 돌 ${g.caps[c]}</span></small>${rt}</div>`; // 작은 화면은 따낸 돌을 아랫줄로(이름 칸 폭 지킴)
    }).join("");
    ui.players.classList.toggle("ava", ava());
    if (ava()) ui.players.querySelectorAll(".pr-pl").forEach((p, k) => { p.title = `${aiName(k + 1)}${p.title ? " — " + p.title : ""}`; });
    ui.players.querySelectorAll(".pr-pl b").forEach((x, k) => { const c = k + 1, ch = charOf(c); x.textContent = (ava() ? `${engShort(c)} ${rankName(sideAI(c).rank)}` : ch ? ch.name : nameOf(c)) + (busy && g.toPlay === c ? " · 생각 중…" : ""); });
  }
  function renderConfirm() {
    ui.confirm.hidden = !(ghost >= 0 && S.confirm && view === null);
    if (!ui.confirm.hidden) ui.confirm.querySelector("[data-act=place]").textContent = `여기 착점 (${GB.label(ghost, g.N)})`;
  }
  function renderAll() {
    if (!g) return;
    drawBoard(); renderPlayers(); renderConfirm(); renderScore(); renderJudge(); renderTabs();
    ui.game.classList.toggle("over", !!g.over); // 끝난 판은 안내 줄을 줄바꿈(기권 까닭이 잘리던 것 — 12-06 QA P3-6). 두는 중엔 한 줄 그대로(흔들림 막기)
    const live = view === null, n = g.moves.length;
    if (ui.mvno) ui.mvno.textContent = `${live ? n : view} / ${n}`; // U4: 판 아래 ◀ ▶ 사이 수 번호
    const np = g.moves.filter(m => m.i < 0).length; // 수 세기(12-05 관전 1단계): 「n수」 는 쉼까지 센 모든 차례 — 복기 · 기보 목록도 같은 기준
    ui.info.textContent = `${g.N}줄 · ${g.handicap >= 2 ? g.handicap + "점 접바둑" : "호선"} · 덤 ${g.komi} · ${live ? n : view + "/" + n}수${np ? `(쉼 ${np} 포함)` : ""}` + (g.over ? " · " + g.over.text : "");
    const A = ui.acts;
    // AI 가 생각하는 동안(busy · AI 차례)에도 단추를 잠갔다 풀지 않음 — 수마다 흐려졌다 돌아와 깜빡였음(12-02). 눌렀을 때 처리 함수가 막음
    const can = live && !g.over && !scoring;
    A.pass.disabled = !can; A.undo.disabled = !!scoring || !n; A.resign.disabled = !!g.over || !!scoring;
    A.score.hidden = !!scoring || !!g.over; A.score.disabled = false;
    A.retry.hidden = !((vsAI() || (ava() && aiFail)) && isAiTurn() && !busy) || !!(aiFail && failInfo);
    renderFail();
    A.pause.hidden = !ava() || !!g.over; A.pause.textContent = paused ? "▶ 이어 보기" : "⏸ 멈춤";
    A.pass.hidden = A.undo.hidden = A.resign.hidden = ava(); if (ava()) A.score.hidden = true;
    A.review.hidden = !((aiReady() || webOK()) && n >= 2 && (g.over || S.opp === "human"));
    A.judge.disabled = !judgeOn && (!live || !!scoring || !(aiReady() || webOK()));
    ui.scoreActs.hidden = !scoring || scoreWait || ava();
    renderEnd(); renderReview(); renderMatch(); renderDock(); renderWr(); renderLeague();
    ui.live.hidden = !(view !== null && !g.over && !scoring); // 지난 수 보는 중: 판 위 「● 실시간으로 (+k수)」
    if (!ui.live.hidden) ui.live.textContent = `● 실시간으로 (+${n - view}수)`;
    if (!ui.endCard.hidden) A.review.hidden = true; // 끝 카드에 [복기 시작]이 있음
    anaKick(); // 형세판단 · 조언이 켜져 있으면 지금 판을 따로 읽기 시작(대국과 별개)
  }

  // KataGo 가 수를 못 냈을 때: 우리말 까닭 + [KataGo 다시 켜기](앱) · [브라우저 AI 로 바꿔 계속] · [AI 다시 두기], 원문은 접어서
  function renderFail() {
    const box = ui.fail; if (!box) return;
    const show = !!(g && !g.over && !scoring && aiFail && failInfo && isAiTurn() && !busy);
    box.hidden = !show; if (!show) { box.textContent = ""; return; }
    const kg = engine.state === "ready", starting = engine.state === "starting";
    box.innerHTML = `<p><b>${kg ? "KataGo 응답 없음" : starting ? "KataGo 준비 중" : "KataGo 꺼짐"}</b> — ${esc(failInfo.text)}</p><div class="row">` +
      (TAURI && !starting ? `<button class="btn pr-place" type="button" data-fail="restart">KataGo 다시 켜기</button>` : "") +
      `<button class="btn" type="button" data-fail="web">브라우저 AI 로 바꿔 계속</button>` +
      (kg ? `<button class="btn" type="button" data-fail="retry">AI 다시 두기</button>` : "") + `</div>` +
      (failInfo.raw ? `<details class="sub"><summary>자세한 내용</summary><code>${esc(failInfo.raw)}</code></details>` : "") +
      (!TAURI && !kg ? `<p class="sub">이 PC 에서 <code>python docs/baduk/tools/katago_bridge.py</code> 를 다시 켜면 저절로 이어 둡니다.</p>` : "");
  }
  function renderTabs() {
    root.querySelectorAll("[data-tab]").forEach(b => { const on = b.dataset.tab === tab; b.classList.toggle("on", on); b.setAttribute("aria-selected", on); });
    root.querySelectorAll("[data-pane]").forEach(p => { p.hidden = p.dataset.pane !== tab; });
    if (tab === "advice") renderAdvice();
    if (tab === "games") renderGames(ui.gamesBox);
  }

  // ── 짜 맞추기
  function build() {
    root.innerHTML = `
      <div class="pr-head"><h3>대국실<span class="nakgwan" aria-hidden="true">對</span></h3>
        <span class="row"><button class="btn" type="button" data-act="settings">⚙ 설정</button><button class="btn" type="button" data-act="exit">나가기</button></span></div>
      <div class="pr-settings" hidden></div>
      <p class="pr-engine"></p>
      <div class="pr-setup"></div>
      <div class="pr-game" hidden>
        <p class="sub pr-info"></p>
        <div class="pr-grid">
          <div class="pr-boardcol">
            <div class="board-wrap pr-board"><button class="btn pr-livechip" type="button" hidden></button></div>
            <div class="row pr-dock" aria-label="재생 · 지난 수 보기">
              <button class="btn" type="button" data-act="pause" hidden aria-keyshortcuts="Space">⏸ 멈춤</button>
              <span class="pr-nav" role="group" aria-label="지난 수 보기">
                <button class="btn" type="button" data-nav="first" aria-label="처음" title="처음 (Home)">⏮</button>
                <button class="btn" type="button" data-nav="prev" aria-label="한 수 앞" title="한 수 앞 (←)">◀</button>
                <span class="pr-mvno" aria-live="off"></span>
                <button class="btn" type="button" data-nav="next" aria-label="한 수 뒤" title="한 수 뒤 (→)">▶</button>
                <button class="btn" type="button" data-nav="last" aria-label="끝 수" title="끝 수 (End)">⏭</button>
              </span>
              <span class="pr-speed" role="group" aria-label="관전 빠르기" hidden>${[[800, "빠르게"], [2500, "보통"], [6000, "천천히"]].map(([v, t]) => `<button class="chip" type="button" data-speed="${v}">${t}</button>`).join("")}</span>
              <button class="btn pr-finish" type="button" data-act="finish" hidden></button>
              <small class="pr-eval" hidden></small>
            </div>
          </div>
          <div class="pr-side">
            <div class="pr-players"></div>
            <p class="pr-match"></p>
            <div class="pr-wr" hidden></div>
            <div class="pr-league" hidden></div>
            <p class="msg" aria-live="polite"></p>
            <div class="pr-fail" role="alert" hidden></div>
            <div class="pr-judge" hidden></div>
            <div class="pr-tabs" role="tablist" aria-label="대국실 탭">
              <button class="chip" type="button" role="tab" data-tab="play">대국</button>
              <button class="chip" type="button" role="tab" data-tab="advice">AI 조언</button>
              <button class="chip" type="button" role="tab" data-tab="games">내 기보</button>
            </div>
            <div class="pr-advice" data-pane="advice" role="tabpanel" hidden></div>
            <div class="pr-gamesbox" data-pane="games" role="tabpanel" hidden></div>
            <div data-pane="play" role="tabpanel">
            <div class="pr-end" hidden></div>
            <div class="pr-lesson-slot" data-sb-slot></div>
            <div class="row pr-confirm" hidden><button class="btn pr-place" type="button" data-act="place">여기 착점</button><button class="btn" type="button" data-act="unghost">취소</button>
              <span class="pr-nudge" role="group" aria-label="고른 자리를 한 칸씩 옮기기"><button class="btn" type="button" data-nudge="-1,0" aria-label="왼쪽으로 한 칸">◀</button><button class="btn" type="button" data-nudge="0,-1" aria-label="위로 한 칸">▲</button><button class="btn" type="button" data-nudge="0,1" aria-label="아래로 한 칸">▼</button><button class="btn" type="button" data-nudge="1,0" aria-label="오른쪽으로 한 칸">▶</button></span></div>
            <div class="pr-scorebox" hidden></div>
            <div class="row pr-scoreacts" hidden><button class="btn pr-place" type="button" data-act="scoreok">계가 확정</button><button class="btn" type="button" data-act="scoreno">이어 두기</button></div>
            <div class="row pr-acts">
              <button class="btn" type="button" data-act="pass">쉼</button>
              <button class="btn" type="button" data-act="undo">무르기</button>
              <button class="btn" type="button" data-act="score">계가 신청</button>
              <button class="btn" type="button" data-act="resign">기권</button>
              <button class="btn" type="button" data-act="judge">형세판단</button>
              <button class="btn" type="button" data-act="retry" hidden>AI 다시 두기</button>
            </div>
            <div class="row pr-files">
              <button class="btn" type="button" data-act="save">SGF 저장</button>
              <label class="btn">SGF 불러오기<input type="file" accept=".sgf,application/x-go-sgf,text/plain" hidden></label>
              <button class="btn" type="button" data-act="review" hidden>복기</button>
              <button class="btn" type="button" data-act="new">설정 바꿔 새 판</button>
            </div>
            <details class="pr-paste"><summary>SGF 붙여넣기</summary>
              <textarea rows="4" spellcheck="false" aria-label="SGF 기보 글" placeholder="(;GM[1]SZ[19]KM[6.5];B[pd];W[dp]…)"></textarea>
              <div class="row"><button class="btn" type="button" data-act="paste">붙여 넣은 기보 불러오기</button></div></details>
            <div class="pr-review" hidden></div>
            </div>
          </div>
        </div>
      </div>`;
    const q = s => root.querySelector(s);
    ui.engine = q(".pr-engine"); ui.setup = q(".pr-setup"); ui.game = q(".pr-game"); ui.info = q(".pr-info");
    ui.players = q(".pr-players"); ui.confirm = q(".pr-confirm"); ui.scoreBox = q(".pr-scorebox"); ui.scoreActs = q(".pr-scoreacts"); ui.review = q(".pr-review"); ui.endCard = q(".pr-end"); ui.match = q(".pr-match");
    ui.settings = q(".pr-settings"); ui.judgeBox = q(".pr-judge"); ui.advice = q(".pr-advice"); ui.gamesBox = q(".pr-gamesbox");
    msgEl = q(".msg"); ui.fail = q(".pr-fail");
    ui.fail.addEventListener("click", e => {
      const b = e.target.closest("[data-fail]"); if (!b) return;
      const k = b.dataset.fail;
      if (k === "restart") kgRestart(); else if (k === "web") toWeb(); else if (k === "retry") { failInfo = null; aiMove(); }
    });
    const act = k => q(`[data-act=${k}]`);
    ui.acts = { pass: act("pass"), undo: act("undo"), score: act("score"), resign: act("resign"), retry: act("retry"), review: act("review"), judge: act("judge"), pause: act("pause"), finish: act("finish") };
    ui.mvno = q(".pr-mvno"); ui.game.classList.add("bk-u4");
    ui.speed = q(".pr-speed"); ui.eval = q(".pr-eval"); ui.wr = q(".pr-wr"); ui.league = q(".pr-league"); ui.live = q(".pr-livechip");
    ui.wr.addEventListener("click", e => { // 그래프 누르면 그 수로 · [?] 승부처 풀이
      if (e.target.closest("[data-wrhelp]")) { ui.wr.dataset.help = ui.wr.dataset.help === "1" ? "" : "1"; renderWr(); return; }
      const sv = e.target.closest("svg"); if (!sv || !g) return;
      const r = sv.getBoundingClientRect(), W = +sv.dataset.w, n = +sv.dataset.n, t = Math.round(((e.clientX - r.left) / r.width * W - 6) / (W - 12) * n);
      go(Math.max(0, Math.min(g.moves.length, t)));
    });
    ui.live.addEventListener("click", () => g && go(g.moves.length));
    root.addEventListener("click", e => { // 판 위 표시 켜고 끄기(형세 · 조언 칸의 칩)
      const b = e.target.closest("[data-layer]"); if (!b || !g) return;
      const L = layers(), k = b.dataset.layer; L[k] = !L[k]; S.layers = L; store.set("bj.play.settings", S);
      drawBoard(); renderJudge(); if (tab === "advice") renderAdvice();
    });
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
    // 키보드 자리 표시가 있을 때만 다시 그림 — 누르는 도중(포커스)에 판을 갈아 끼우면 첫 누름이 사라진다
    svg.addEventListener("focus", () => g && cursor >= 0 && drawBoard()); svg.addEventListener("blur", () => g && cursor >= 0 && drawBoard());
    act("place").addEventListener("click", () => { if (ghost >= 0) commit(ghost); });
    act("unghost").addEventListener("click", () => { ghost = -1; drawBoard(); renderConfirm(); say("취소"); });
    // 휴대폰 19줄은 한 칸이 손가락보다 작다 — 빗나간 자리를 다시 누르지 않고 한 칸씩 옮긴다(둘 수 없는 자리는 건너뜀, 2026-12-02)
    ui.confirm.querySelector(".pr-nudge").addEventListener("click", e => {
      const b = e.target.closest("[data-nudge]"); if (!b || ghost < 0 || !g) return;
      const [dx, dy] = b.dataset.nudge.split(",").map(Number), N = g.N;
      let x = ghost % N, y = (ghost / N) | 0;
      for (;;) {
        x += dx; y += dy;
        if (x < 0 || y < 0 || x >= N || y >= N) { say("판 끝 — 더 못 옮김"); return; }
        const i = y * N + x;
        if (!g.tryPlay(i, g.toPlay).err) { ghost = i; break; }
      }
      clack(true); drawBoard(); renderConfirm(); say(`${GB.label(ghost, N)} 에 둘까요? [여기 착점]`);
    });
    act("pass").addEventListener("click", doPass);
    act("undo").addEventListener("click", undo);
    act("score").addEventListener("click", () => { if (!g.over && !busy) { stopClock(); enterScoring(); } });
    act("resign").addEventListener("click", resign);
    act("retry").addEventListener("click", aiMove);
    act("pause").addEventListener("click", () => {   // AI 대 AI 멈춤 · 이어 보기
      paused = !paused; say(paused ? "멈췄어요. ▶ 이어 보기로 다시." : "이어 봅니다.");
      renderAll(); if (!paused && isAiTurn() && !busy && view === null) aiMove();
    });
    act("scoreok").addEventListener("click", confirmScore);
    act("scoreno").addEventListener("click", cancelScore);
    act("save").addEventListener("click", saveSGF);
    act("review").addEventListener("click", startReview);
    act("new").addEventListener("click", () => showSetup(true));
    act("judge").addEventListener("click", toggleJudge);
    act("settings").addEventListener("click", () => { if (ui.settings.hidden) openSettings(); else ui.settings.hidden = true; });
    act("exit").addEventListener("click", exitRoom);
    root.querySelectorAll("[data-tab]").forEach(b => b.addEventListener("click", () => { tab = b.dataset.tab; renderTabs(); }));
    q(".pr-files input").addEventListener("change", onSgfFile);
    act("paste").addEventListener("click", () => { const dt = act("paste").closest(".pr-paste"), ta = dt.querySelector("textarea"); if (loadSGFText(ta.value.trim(), "")) { ta.value = ""; dt.open = false; } }); // 파일 열기 창 없이(12-06 QA B-1 — 자동 시험)
    const nav = k => { if (!g) return; const n = g.moves.length, cur = view === null ? n : view; go({ first: 0, prev: cur - 1, next: cur + 1, last: n }[k]); };
    root.querySelectorAll("[data-nav]").forEach(b => b.addEventListener("click", () => nav(b.dataset.nav)));
    ui.speed.addEventListener("click", e => { // 관전 빠르기 — 대국 중에도 바꿈(로비 설정과 같은 값)
      const b = e.target.closest("[data-speed]"); if (!b) return;
      S.speed = SPD(+b.dataset.speed); store.set("bj.play.settings", S); renderAll(); say(`빠르기: ${b.textContent}`);
    });
    act("finish").addEventListener("click", () => { // 결과가 기운 관전 판: 열세 쪽이 돌을 던짐
      if (!g || g.over || scoring || !ava() || !avaEv.lose) return;
      const c = avaEv.lose, why = `관전자가 끝냄 · ${CNAME(3 - c)} 승률 ${pct(c === 1 ? 1 - avaEv.winB : avaEv.winB)}`; g.resign(c); endGame(); say(`${g.over.text} · ${why}`, "ok");
    });
    // 단축키(12-05 관전 2단계): Space 멈춤 · ← → 한 수 · Home/End 처음 · 끝 — 판(화살표로 자리 고르기) · 입력 칸에 있을 때는 그대로
    document.addEventListener("keydown", e => {
      if (!g || ui.game.hidden || e.altKey || e.ctrlKey || e.metaKey || e.target === svg || e.target.closest("input, textarea, select, [contenteditable]")) return;
      const k = { ArrowLeft: "prev", ArrowRight: "next", Home: "first", End: "last" }[e.key];
      if (k) { e.preventDefault(); nav(k); }
      else if (e.key === " " && ava() && !g.over && !e.target.closest("button")) { e.preventDefault(); ui.acts.pause.click(); }
    });
  }

  window.Playroom = {
    mount(r) {
      root = r; build(); renderEngine();
      pendingCur = store.get("bj.play.cur", null);
      { const sn = store.get("bj.play.swapnote", null); if (sn && sn.text) swapNote = { gid: -1, rec: sn.rec, opp: sn.opp || null, text: sn.text }; }
      showSetup(true);
      window.addEventListener("pagehide", () => { if (g && !g.over && g.moves.length) { saveRec(); persist(); } });
      if (window.speechSynthesis) speechSynthesis.addEventListener("voiceschanged", () => { if (!ui.settings.hidden) renderSettings(); });
      const want = qs.get("review"); // 첫 화면 「복기하기」: ?review=1 지난 대국 복기 · ?review=quiz 남은 복기 문제
      probe().then(() => {
        if (want === "quiz" && rvOpen().length) openProblem(rvOpen()[0]);
        else if (want && !reviewLast()) renderSetup();
      });
      // 로비에 있으면 4초마다(다리가 꺼지면 5초 안에 「꺼짐」), 대국 중엔 15초마다 · 준비 안 됐으면 4초마다 다리를 다시 봄
      let tick = 0;
      setInterval(() => { tick++; if (engine.state !== "ready" || !ui.setup.hidden || tick % 4 === 0) probe(); }, 4000);
    },
    // 시험용
    _state: () => ({ g, S, me, view, scoring, busy, engine, bridge, judge: judgeOn ? judge || { n: -1 } : null, advice, advAuto: advAutoOn(), anaRun, reviewData, recId, tab, wr, avaEv, gameId }), // wr · avaEv · gameId: 진단(diag.js)이 승률 계열 출처 · 기권 카운터를 봄
    // 내기 판(naegi.js)이 시작될 때: 수마다 조언을 끔(켜 둔 채 내기를 두면 공짜 훈수)
    advOff() { if (!S.advAuto && !S.advAutoMe) return false; S.advAuto = S.advAutoMe = false; store.set("bj.play.settings", S); advAsk = false; if (tab === "advice") renderAdvice(); return true; },
    _load: loadSGFText
  };

  // 시험용 진입점(QA v0.4.15 요청 — qa-auto 가 CDP 로 대국실 iframe 안에서 부름). 화면 조작 없이 상태 읽기 · 판 시작 · SGF 넣고 빼기.
  //   state()      판 · 설정 · 엔진 · 결과를 JSON 으로 옮길 수 있는 꼴로(app = 지금 판 버전 문자열 또는 null — ver 3)
  //   startGame(o) 설정(S)에 o 를 덮어 쓰고 새 판(예: {size:9, opp:"aivai", aiB:"web:9k", aiW:"ai:1d", speed:"200"}) — 고른 값은 저장됨
  //   loadSgf(t)   SGF 글을 불러옴(붙여넣기 칸과 같음) → true/false
  //   sgf()        지금 판 SGF · snapshot() = state + sgf + 화면 안내 줄
  //   noDelay(on)  KataGo 의 수마다 뜸(delayMoveScale)을 끔/켬 — 저장됨(localStorage bj.qa.noDelay). 세기에는 영향 없음
  // 흑 · 백 AI 값 이름(web:… · ai:…)을 바꾸게 되면 QA 에 알릴 것.
  const pick = (o, ks) => ks.reduce((a, k) => (o && o[k] !== undefined && (a[k] = o[k]), a), {});
  // 지금 도는 판의 버전(QA #20): 앱이면 app_bridge.js 가 넣는 BJ_APP_VERSION(이 창 → 바깥 틀), 웹이면 versions.js 맨 앞 칸(한 번 읽어 둠), 모르면 null
  let webVer = null;
  const appVer = () => {
    for (const w of [window, window.parent, window.top]) { try { if (w && w.BJ_APP_VERSION) return String(w.BJ_APP_VERSION); } catch (e) {} }
    return webVer;
  };
  if (!appVer()) fetch("versions.js", { cache: "no-cache" }).then(r => r.ok ? r.text() : "").then(t => { const m = /\bv:"([\d.]+)"/.exec(t); if (m) webVer = m[1]; }).catch(() => {});
  window.__bjTest = {
    ver: 4,   // 4(v0.4.18): 13줄 5 · 4단 브라우저 AI 세기(LEVELS_N) 조정 / 2(v0.4.17): KataGo 작은 판(9 · 13줄) 세기 보정 · noDelay / 3: state().app = 지금 판 버전(앱 · 웹, 모르면 null)
    noDelay(on) { store.set("bj.qa.noDelay", on ? 1 : 0); return !!on; },
    state() {
      const ov = g && g.over;
      return {
        app: appVer(),
        gameId, me, view, tab, busy: !!busy, scoring: !!scoring, paused: !!paused,
        settings: JSON.parse(JSON.stringify(S)),
        engine: pick(engine, ["state", "message", "version"]), bridge: !!bridge,
        game: g ? { size: g.N, komi: g.komi, handicap: g.handicap, moves: g.moves.length, toPlay: g.toPlay, caps: [g.caps[1], g.caps[2]], meta: Object.assign({}, g.meta),
          over: ov ? { how: ov.how, winner: ov.winner, text: ov.text, score: ov.score ? pick(ov.score, ["terrB", "terrW", "capB", "capW", "deadB", "deadW", "komi", "black", "white", "diff", "winner"]) : null } : null } : null,
        winrate: wr.gid === gameId && wr.pts ? { src: wrSrc(), pts: wrKeys().map(n => [n, wr.pts.get(n).w, wr.pts.get(n).src]), swings: wr.swings.map(x => pick(x, ["n", "c", "i", "d"])) } : null,
        resign: avaEv.gid === gameId ? pick(avaEv, ["n", "winB", "src", "low", "run", "lose", "due"]) : null
      };
    },
    startGame(o) { Object.assign(S, o || {}); store.set("bj.play.settings", S); newGame(); return this.state(); },
    loadSgf: (text, name) => loadSGFText(text, name || "test.sgf"),
    sgf: () => g ? g.toSGF() : "",
    snapshot() { return Object.assign(this.state(), { sgf: this.sgf(), info: ui.info ? ui.info.textContent : "", at: new Date().toISOString() }); }
  };
})();
