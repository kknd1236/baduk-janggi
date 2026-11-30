/* 사활 판 — 급별 문제(tsumego_data.js 의 풀이 나무)를 직접 두어 푼다.
   규칙(따냄 · 자충 · 패)은 lifedeath.js, 정답과 상대 응수는 미리 끝까지 읽어 둔 나무에서. */
(function () {
  "use strict";
  const LD = window.LifeDeath, ALL = window.TSUMEGO || [];
  const N = LD.N, NS = "http://www.w3.org/2000/svg", CELL = 46, PAD = 28;
  const LEVELS = [
    { k: "입문", note: "18~10급" }, { k: "초급", note: "9~6급" },
    { k: "중급", note: "5~1급" }, { k: "유단", note: "초단~3단" }, { k: "패", note: "패로 만들기 · 버티기" },
    { k: "고전", note: "현현기경 · 기경중묘" },
    { k: "서랍", note: "틀린 문제 다시" }
  ];
  // 고전은 패 문제도 고전 묶음에만 둔다
  const inLevel = (p, k) => k === "서랍" ? !!(rec.p[p.id] && rec.p[p.id].due) : k === "고전" ? p.level === "고전" : k === "패" ? !!p.ko && p.level !== "고전" : p.level === k && !p.ko;

  /* 공부 기록(이 브라우저에만): 문제마다 시도 · 맞힘 · 첫 시도 결과 · 오답 서랍(다시 볼 날), 날마다 푼 수.
     오답 서랍: 틀리거나 정답을 보면 내일 다시. 서랍에서 맞히면 3일 뒤 → 7일 뒤 → 졸업. */
  const LOG_KEY = "bj.tsumego.log.v1", GAPS = [1, 3, 7];
  const ymd = d => d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
  const addDays = n => { const d = new Date(); d.setDate(d.getDate() + n); return ymd(d); };
  let rec; try { rec = JSON.parse(localStorage.getItem(LOG_KEY) || "null"); } catch (e) { rec = null; }
  if (!rec || !rec.p) rec = { p: {}, days: {} };
  const saveRec = () => { try { localStorage.setItem(LOG_KEY, JSON.stringify(rec)); } catch (e) {} };
  const dueToday = () => ALL.filter(p => rec.p[p.id] && rec.p[p.id].due && rec.p[p.id].due <= ymd(new Date()));
  function record(id, ok) {
    const r = rec.p[id] || (rec.p[id] = { a: 0, ok: 0 });
    if (r.first == null) r.first = ok ? 1 : 0;
    r.a++; if (ok) r.ok++;
    if (!ok) { r.box = 0; r.due = addDays(GAPS[0]); }
    else if (r.due && r.due <= ymd(new Date())) { r.box = (r.box || 0) + 1; r.due = r.box >= GAPS.length ? null : addDays(GAPS[r.box]); }
    const t = ymd(new Date()), d = rec.days[t] || (rec.days[t] = { s: 0, t: 0 });
    d.t++; if (ok) d.s++;
    saveRec();
    window.dispatchEvent(new CustomEvent("tsumego:record"));
  }
  const SOLVED_KEY = "bj.tsumego.solved.v1";
  const loadSolved = () => { try { return new Set(JSON.parse(localStorage.getItem(SOLVED_KEY) || "[]")); } catch (e) { return new Set(); } };
  const saveSolved = s => { try { localStorage.setItem(SOLVED_KEY, JSON.stringify([...s])); } catch (e) {} };
  /* 2026-11-27: 쉬운 문제(tsumego_easy.js) id 를 e1… → ez1… 로 바꿈(손 문제 e2 · e3 · e6 · e7 · e8 과 겹쳤음).
     예전 기록 가운데 손 문제와 겹치지 않던 eN 은 ezN 으로 한 번 옮긴다(겹치던 것은 손 문제 기록으로 둔다). */
  (function moveEasyIds() {
    const FLAG = "bj.tsumego.idfix.v1";
    try { if (localStorage.getItem(FLAG)) return; } catch (e) { return; }
    const ids = new Set(ALL.map(p => p.id)), s = loadSolved();
    if (!ids.has("ez1")) return; // 옛 자료(바꾸기 전)면 아직 하지 않음
    let moved = 0;
    for (let n = 1; n < 100; n++) {
      const o = "e" + n, z = "ez" + n;
      if (ids.has(o) || !ids.has(z)) continue;
      if (rec.p[o] && !rec.p[z]) { rec.p[z] = rec.p[o]; delete rec.p[o]; moved++; }
      if (s.has(o)) { s.delete(o); s.add(z); moved++; }
    }
    if (moved) { saveRec(); saveSolved(s); }
    try { localStorage.setItem(FLAG, "1"); } catch (e) {}
  })();

  // 2026-11-28: 찾은 f33 이 손 문제 m14 와 같은 모양이라 빠짐 — f33 기록은 m14 로 옮긴다(m14 기록이 없을 때만)
  (function moveSameShape() {
    const FLAG = "bj.tsumego.idfix.v2", MAP = { f33: "m14" };
    try { if (localStorage.getItem(FLAG)) return; } catch (e) { return; }
    const ids = new Set(ALL.map(p => p.id)), s = loadSolved();
    if (ids.has("f33")) return; // 옛 자료면 아직 하지 않음
    let moved = 0;
    for (const o in MAP) {
      const z = MAP[o];
      if (rec.p[o]) { if (!rec.p[z]) rec.p[z] = rec.p[o]; delete rec.p[o]; moved++; }
      if (s.has(o)) { s.delete(o); s.add(z); moved++; }
    }
    if (moved) { saveRec(); saveSolved(s); }
    try { localStorage.setItem(FLAG, "1"); } catch (e) {}
  })();

  let root, svg, msgEl, titleEl, levelBar, solved = loadSolved(), frame = new Set();
  let level = "중급", list = [], idx = 0, prob, board, ko, node, done, busy, last, moveNo, audio, timers = [], hintStep = 0, counted = false;

  const el = (name, attrs) => { const e = document.createElementNS(NS, name); for (const k in attrs) e.setAttribute(k, attrs[k]); return e; };
  const later = (fn, ms) => timers.push(setTimeout(fn, ms));
  const clearTimers = () => { timers.forEach(clearTimeout); timers = []; };

  function sound() {
    if (window.Sfx && Sfx.play("stone")) return; // 녹음(sfx.js), 못 쓰면 아래 합성음
    try {
      audio = audio || new (window.AudioContext || window.webkitAudioContext)();
      const t = audio.currentTime, o = audio.createOscillator(), g = audio.createGain();
      o.type = "triangle"; o.frequency.setValueAtTime(1500, t); o.frequency.exponentialRampToValueAtTime(380, t + .05);
      g.gain.setValueAtTime(.3, t); g.gain.exponentialRampToValueAtTime(.001, t + .09);
      o.connect(g).connect(audio.destination); o.start(t); o.stop(t + .1);
    } catch (e) { /* 소리 없음 */ }
  }

  let fresh = false; // 방금 둔 돌이면 떨어지는 연출
  function draw(marks) {
    const cols = prob.rows[0].length, rows = prob.rows.length;
    const W = PAD + CELL * (cols - 1) + 20, H = PAD + CELL * (rows - 1) + 20;
    svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
    svg.textContent = "";
    const defs = el("defs", {});
    defs.innerHTML =
      '<linearGradient id="tgKaya" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#e6c483"/><stop offset="1" stop-color="#cf9f57"/></linearGradient>' +
      '<radialGradient id="tgB" cx=".35" cy=".3" r=".75"><stop offset="0" stop-color="#5a5a5a"/><stop offset="1" stop-color="#0d0d0d"/></radialGradient>' +
      '<radialGradient id="tgW" cx=".35" cy=".3" r=".8"><stop offset="0" stop-color="#fff"/><stop offset=".7" stop-color="#ece8df"/><stop offset="1" stop-color="#c9c3b6"/></radialGradient>' +
      '<pattern id="tgGrain" width="40" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(8)"><path d="M0 4 Q10 2 20 4 T40 4" fill="none" stroke="rgba(120,80,30,.12)" stroke-width="1.2"/></pattern>';
    svg.appendChild(defs);
    svg.appendChild(el("rect", { width: W, height: H, rx: 6, fill: "url(#tgKaya)" }));
    svg.appendChild(el("rect", { width: W, height: H, rx: 6, fill: "url(#tgGrain)" }));
    for (let i = 0; i < cols; i++) svg.appendChild(el("line", { x1: PAD + i * CELL, y1: PAD, x2: PAD + i * CELL, y2: H, stroke: "#3b2a14", "stroke-width": i ? 1.1 : 2.4 }));
    for (let j = 0; j < rows; j++) svg.appendChild(el("line", { x1: PAD, y1: PAD + j * CELL, x2: W, y2: PAD + j * CELL, stroke: "#3b2a14", "stroke-width": j ? 1.1 : 2.4 }));
    if (cols > 3 && rows > 3) svg.appendChild(el("circle", { cx: PAD + 3 * CELL, cy: PAD + 3 * CELL, r: 4, fill: "#3b2a14" }));
    for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
      const c = board[y * N + x]; if (!c) continue;
      const cx = PAD + x * CELL, cy = PAD + y * CELL;
      // 고전 문제의 테(#): 공격 쪽 바깥 세력 — 돌 대신 옅은 띠
      if (frame.has(y * N + x)) { svg.appendChild(el("rect", { x: cx - CELL / 2, y: cy - CELL / 2, width: CELL, height: CELL, fill: c === 1 ? "rgba(25,20,15,.30)" : "rgba(255,252,245,.55)" })); continue; }
      const A = mot && window.BJMotion.live(mot.r) && last === mot.i && mot.i === y * N + x && c === mot.c ? mot.r : null, stone = el("g", {});
      stone.appendChild(el("circle", { cx: cx + 1.5, cy: cy + 2.5, r: CELL * .46, fill: "rgba(0,0,0,.25)" }));
      stone.appendChild(el("circle", { cx, cy, r: CELL * .46, fill: c === 1 ? "url(#tgB)" : "url(#tgW)" }));
      svg.appendChild(stone); if (A) BJMotion.drop(stone, A);
      if (last === y * N + x) { const mk = el("circle", { cx, cy, r: 7, fill: "none", stroke: c === 1 ? "#fff" : "#000", "stroke-width": 2 }); svg.appendChild(mk); if (A) BJMotion.after(mk, A); }
    }
    if (mot && window.BJMotion.live(mot.r) && last === mot.i) mot.cap.forEach((i, k) => { // 따낸 돌
      const gone = el("circle", { cx: PAD + (i % N) * CELL, cy: PAD + ((i / N) | 0) * CELL, r: CELL * .46, fill: mot.c === 2 ? "url(#tgB)" : "url(#tgW)", "pointer-events": "none" });
      svg.appendChild(gone); BJMotion.lift(gone, k, mot.r);
    });
    (marks || []).forEach(i => {
      const cx = PAD + (i % N) * CELL, cy = PAD + ((i / N) | 0) * CELL;
      svg.appendChild(el("circle", { cx, cy, r: 13, fill: "none", stroke: "#b8322a", "stroke-width": 3, "stroke-dasharray": "4 3" }));
    });
    if (done) return;
    for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
      const i = y * N + x; if (board[i]) continue;
      const hit = el("rect", { x: PAD + x * CELL - CELL / 2, y: PAD + y * CELL - CELL / 2, width: CELL, height: CELL,
        fill: "transparent", class: "pt", tabindex: 0, "data-i": i, "aria-label": `가로 ${x + 1}, 세로 ${y + 1}에 두기` });
      hit.addEventListener("click", () => onPlay(i));
      hit.addEventListener("keydown", e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onPlay(i); } });
      svg.appendChild(hit);
    }
  }

  function say(t, cls) { msgEl.textContent = t; msgEl.className = "msg " + (cls || ""); }

  let mot = null; // 착점 움직임(motion.js)
  function place(i, c) {
    const r = LD.play(board, i, c, ko);
    if (!r) return false;
    const before = board; board = r.board; ko = r.ko; last = i; fresh = true;
    const BM = window.BJMotion; // 「딱」은 닿는 순간에
    if (BM) { mot = { r: BM.start(BM.STONE.land, BM.STONE.total), i, c, cap: Array.from(before, (v, k) => v && !r.board[k] ? k : -1).filter(k => k >= 0) }; BM.sound(sound, BM.STONE.land); }
    else sound();
    const taken = before.reduce((a, v, k) => a + (v && !r.board[k] ? 1 : 0), 0);
    if (taken && window.Sfx) Sfx.play(taken > 1 ? "capture-many" : "capture-one", { delay: .3 });
    setTimeout(() => { fresh = false; }, 50);
    return true;
  }

  function onPlay(i) {
    if (done || busy) return;
    const okE = node.ok[i], noR = node.no[i];
    if (okE === undefined && noR === undefined) { say("그 자리는 둘 수 없습니다(스스로 죽는 수나 패 되따내기).", "no"); return; }
    if (!place(i, 1)) return;
    moveNo++;
    if (okE !== undefined) {
      if (okE.end && okE.r == null) return finish(true, okE.ko);
      if (okE.end) { busy = true; draw(); later(() => { place(okE.r, 2); finish(true, okE.ko); }, 480); return; }
      busy = true; draw(); say(`좋습니다(${moveNo}수째). 백이 버팁니다…`);
      later(() => {
        if (okE.r == null) say("백이 손을 뺐습니다. 마무리해 보세요.");
        else { place(okE.r, 2); say(`백이 받았습니다. 흑 ${moveNo + 1}수째를 두세요.`); }
        node = okE.next; busy = false; draw();
      }, 480);
    } else {
      busy = true; draw();
      const koNo = !!(node.nk && node.nk[i]);
      later(() => { if (noR != null) place(noR, 2); finish(false, false, koNo); }, 480);
    }
  }

  /* 자동 다음 문제(2026-11-28): 맞히면 도장 · 정답 글을 잠깐 보여 준 뒤 같은 급의 다음 문제를 연다.
     틀렸을 때와 「정답 보기」 재생 뒤에는 넘기지 않는다. 스위치는 사활 · 끝내기 · 장기 박보 · 말 맛보기가 함께 쓴다
     (localStorage "bj.autoNext" = JSON true/false, 없으면 켬 · document 의 "bj:autonext" 이벤트로 한 페이지 스위치끼리 함께 움직임). */
  const AUTO_KEY = "bj.autoNext", AUTO_MS = 800; // 사용자: 「풀었으면 바로 다른 문제」(장기 박보와 같은 0.8초)
  /* 이어 풀기(사용자: 「나갔다 다음에 왔을 때는 다음 문제부터」) — 장기 박보와 같은 키 · 모양:
     bj.resume.v1 = { 영역: { level: 마지막으로 보던 급, at: { 급: { id: 마지막 문제, ok: 맞혔나 } } } }, 이 영역은 "tsumego".
     문제를 열면 ok:false(풀다 나가면 그 문제부터), 끝나면 맞힘 여부. 「정답 보기」는 틀림. */
  const RES_KEY = "bj.resume.v1", RES_AREA = "tsumego";
  const resGet = () => { try { const o = JSON.parse(localStorage.getItem(RES_KEY) || "null"); return o && typeof o === "object" ? o : {}; } catch (e) { return {}; } };
  function resPut(id, ok) {
    try {
      const o = resGet(), a = o[RES_AREA] && typeof o[RES_AREA] === "object" ? o[RES_AREA] : (o[RES_AREA] = {});
      a.level = level; if (!a.at || typeof a.at !== "object") a.at = {};
      a.at[level] = { id, ok: !!ok };
      localStorage.setItem(RES_KEY, JSON.stringify(o));
    } catch (e) {}
  }
  // 이 급에서 열 자리: 맞혔으면 그다음 안 푼 문제(다 풀었으면 바로 다음), 아니면 그 문제. 기록이 없거나 문제가 사라졌으면 -1
  function resumeAt() {
    const a = resGet()[RES_AREA], at = a && a.at && a.at[level]; if (!at) return -1;
    const k = list.findIndex(p => p.id === at.id); if (k < 0) return -1;
    if (!at.ok) return k;
    for (let s = 1; s < list.length; s++) { const j = (k + s) % list.length; if (!solved.has(list[j].id)) return j; }
    return (k + 1) % list.length;
  }
  let autoTimer = null;
  const autoOn = () => { try { const v = localStorage.getItem(AUTO_KEY); return v == null ? true : JSON.parse(v) !== false; } catch (e) { return true; } };
  const clearAuto = () => { if (autoTimer) { clearTimeout(autoTimer); autoTimer = null; } };
  function autoSwitch() {
    const lab = document.createElement("label");
    lab.className = "autonext";
    lab.style.cssText = "display:inline-flex;align-items:center;gap:5px;font-size:13px;color:var(--ink-soft);cursor:pointer;margin:2px 4px;white-space:nowrap";
    const cb = document.createElement("input"); cb.type = "checkbox"; cb.checked = autoOn();
    cb.addEventListener("change", () => {
      try { localStorage.setItem(AUTO_KEY, JSON.stringify(cb.checked)); } catch (e) {}
      if (!cb.checked) clearAuto();
      document.dispatchEvent(new CustomEvent("bj:autonext", { detail: cb.checked }));
    });
    document.addEventListener("bj:autonext", e => { cb.checked = !!e.detail; if (!cb.checked) clearAuto(); });
    lab.append(cb, document.createTextNode("맞히면 저절로 다음"));
    return lab;
  }

  function finish(ok, ko, koNo) {
    done = true; busy = false;
    if (!counted) { counted = true; record(prob.id, ok); }
    resPut(prob.id, ok);
    if (ok) {
      const tail = ` (흑 ${moveNo}수${hintStep ? " · 힌트 봄" : ""})`;
      const koText = prob.attacker === "b" ? "정답! 패가 났습니다. 백을 단번에 잡을 수는 없지만 패를 이기면 잡습니다 — 이제 팻감 싸움." : "정답! 패가 났습니다. 단번에 살 수는 없지만 패를 이기면 삽니다 — 이제 팻감 싸움.";
      // 패 문제인데 패가 판에 남지 않고 끝난 수순(팻감이 넉넉한 쪽이 이겨 끝까지 감)은 그 말을 따로
      const koWon = prob.attacker === "b" ? "정답! 패를 이겨 백을 잡았습니다(팻감이 넉넉할 때)." : "정답! 패를 이겨 살았습니다(팻감이 넉넉할 때).";
      say((ko ? koText + (prob.ok ? " " + prob.ok : "") : prob.ok || (prob.ko ? koWon : "정답!")) + tail, "ok");
      if (!solved.has(prob.id)) { solved.add(prob.id); saveSolved(solved); }
      window.dispatchEvent(new CustomEvent("tsumego:solved", { detail: prob.id }));
      window.dispatchEvent(new CustomEvent("bj:stamp", { detail: { box: root, text: "正" } }));
      if (autoOn()) { msgEl.textContent += " · 곧 다음 문제"; clearAuto(); autoTimer = setTimeout(() => { autoTimer = null; load(idx + 1); }, AUTO_MS); }
      renderLevels();
    } else {
      // 틀린 수가 패로 끝나는 경우(풀이 나무의 nk) — 「두 눈 · 살았다」가 아니라 패라고 말한다
      const why = koNo ? (prob.attacker === "b" ? "패가 났습니다 — 패 없이 무조건 잡는 수가 따로 있어요." : "패가 났습니다 — 패 없이 무조건 사는 수가 따로 있어요.") : prob.no;
      say("실패 — " + why + " 이 문제는 오답 서랍에 넣어 두었어요(내일 다시).", "no"); window.dispatchEvent(new CustomEvent("bj:shake", { detail: { box: root } })); renderLevels(); }
    draw();
  }

  function load(i) {
    clearTimers(); clearAuto();
    const ni = (i + list.length) % list.length;
    if (!prob || list[ni] !== prob) counted = false; // 다른 문제로 가면 새 시도
    idx = ni; prob = list[idx];
    resPut(prob.id, false);
    const P = LD.parse(prob);
    board = P.board; frame = P.frame || new Set(); ko = -1; node = prob.tree; done = false; busy = false; last = -1; moveNo = 0; hintStep = 0;
    const kind = prob.ko ? (prob.attacker === "b" ? "흑 차례 — 무조건 잡을 수는 없어요. 패로 만들어 보세요." : "흑 차례 — 무조건 살 수는 없어요. 패로 버텨 보세요.")
      : prob.attacker === "b" ? "흑 차례 — 백을 잡으세요." : "흑 차례 — 흑이 살아 보세요.";
    const r = rec.p[prob.id];
    titleEl.textContent = `${level === "서랍" ? "오답 서랍" : level} ${idx + 1}/${list.length}${level === "서랍" ? " · " + (prob.ko ? "패 · " : "") + prob.level : prob.ko ? (level === prob.level ? " · 패" : " · 패 · " + prob.level) : ""} · ${prob.title}${solved.has(prob.id) ? " ✓" : ""}${r && r.due && level !== "서랍" ? " · 서랍에 있음" : ""}`;
    say(kind + (prob.src ? ` · 출처 ${prob.src}` : "") + (frame.size ? ` · 옅은 띠는 ${prob.attacker === "b" ? "흑" : "백"} 바깥 세력(막힌 쪽)` : ""));
    draw();
  }

  // 정답 보기: 처음부터 맞는 수와 응수를 차례로 둔다
  function showAnswer() {
    const wasDone = done;
    load(idx); busy = true;
    if (!wasDone && !counted) { counted = true; record(prob.id, false); renderLevels(); } // 정답을 보면 오답 서랍으로
    let n = node, step = 0;
    const tick = () => {
      const k = Object.keys(n.ok)[0]; if (k == null) { busy = false; return; }
      const e = n.ok[k]; place(+k, 1); draw();
      if (e.end) {
        // 패 문제인데 패가 판에 남지 않고 끝나면 prob.ok 가 비어 글이 없었다(2026-11-28) — finish 의 「패를 이겨 …」 글로
        const won = prob.ko && !e.ko && !prob.ok ? (prob.attacker === "b" ? "패를 이겨 백을 잡습니다(팻감이 넉넉할 때)." : "패를 이겨 삽니다(팻감이 넉넉할 때).") : "";
        const fin = () => { done = true; busy = false; say("정답 수순 — " + (e.ko ? "패가 납니다. " : "") + (prob.ok || won), "ok"); draw(); };
        if (e.r != null) later(() => { place(e.r, 2); fin(); }, 650); else fin();
        return;
      }
      later(() => {
        if (e.r != null) place(e.r, 2);
        n = e.next; draw(); later(tick, 650);
      }, 650);
    };
    say("정답 수순을 보여 드립니다…");
    later(tick, 350);
  }
  // 힌트 두 단계: ① 몇 선인지 ② 자리 표시
  function hint() {
    if (done || busy) return;
    const k = +Object.keys(node.ok)[0], x = k % N, y = (k / N) | 0, line = Math.min(x, y) + 1;
    hintStep++;
    if (hintStep === 1) { say(`힌트 ① 정답은 ${line === 1 ? "1선(판 가장자리 줄)" : line + "선(가장자리에서 " + line + "번째 줄)"}에 있어요. 한 번 더 누르면 자리를 보여 줘요.`); return; }
    draw([k]);
    say("힌트 ② 빨간 점선 자리를 생각해 보세요.");
  }

  function renderLevels() {
    levelBar.textContent = "";
    LEVELS.forEach(L => {
      const ps = ALL.filter(p => inLevel(p, L.k)); if (!ps.length) return;
      const b = document.createElement("button");
      b.className = "chip" + (L.k === level ? " on" : "");
      b.setAttribute("aria-pressed", L.k === level);
      const n = ps.filter(p => solved.has(p.id)).length;
      if (L.k === "서랍") { b.className += " drawer"; b.innerHTML = `오답 서랍 <small>오늘 ${dueToday().length} · 모두 ${ps.length}</small>`; }
      else b.innerHTML = `${L.k} <small>${L.note} · ${n}/${ps.length}</small>`;
      b.addEventListener("click", () => { level = L.k; setList(); });
      levelBar.appendChild(b);
    });
  }
  function setList(start) {
    list = ALL.filter(p => inLevel(p, level));
    if (level === "서랍") list.sort((a, b) => (rec.p[a.id].due < rec.p[b.id].due ? -1 : 1));
    if (!list.length) { level = "중급"; list = ALL.filter(p => inLevel(p, level)); }
    renderLevels();
    const at = start == null ? resumeAt() : -1;
    load(start != null ? start : at >= 0 ? at : Math.max(0, list.findIndex(p => !solved.has(p.id))));
  }

  // 공부 기록 칸 그리기
  function renderStats(box) {
    const rows = LEVELS.filter(L => L.k !== "서랍").map(L => {
      const ps = ALL.filter(p => inLevel(p, L.k)), tried = ps.filter(p => rec.p[p.id]);
      const firstOk = tried.filter(p => rec.p[p.id].first === 1).length, n = ps.filter(p => solved.has(p.id)).length;
      const pct = tried.length ? Math.round(firstOk / tried.length * 100) : null;
      return `<div class="srow"><b>${L.k}</b><span class="sbar"><i style="width:${ps.length ? n / ps.length * 100 : 0}%"></i></span>` +
        `<small>${n}/${ps.length} 풂${pct == null ? "" : ` · 첫 시도 ${pct}%`}</small></div>`;
    }).join("");
    const days = [];
    for (let i = 6; i >= 0; i--) { const d = new Date(); d.setDate(d.getDate() - i); days.push([d, rec.days[ymd(d)] || { s: 0, t: 0 }]); }
    const max = Math.max(1, ...days.map(([, v]) => v.t));
    const week = days.map(([d, v]) => `<div class="dcol" title="${d.getMonth() + 1}/${d.getDate()} 맞힘 ${v.s} · 시도 ${v.t}"><span style="height:${v.t / max * 100}%"><i style="height:${v.t ? v.s / v.t * 100 : 0}%"></i></span><small>${"일월화수목금토"[d.getDay()]}</small></div>`).join("");
    const due = dueToday().length, all = ALL.filter(p => rec.p[p.id] && rec.p[p.id].due).length;
    box.innerHTML = rows + `<div class="sweek" role="img" aria-label="최근 7일 시도와 맞힘">${week}</div>` +
      `<p class="sdrawer">오답 서랍: 오늘 다시 볼 문제 <b>${due}</b> · 서랍 전체 ${all}` +
      (all ? ` <button class="btn" type="button" data-open-drawer>서랍 열기</button>` : "") + `</p>`;
    const b = box.querySelector("[data-open-drawer]");
    if (b) b.addEventListener("click", () => { level = "서랍"; setList(0); root.scrollIntoView({ behavior: "smooth", block: "start" }); });
  }

  window.Tsumego = {
    renderStats,
    mount(r, opts) {
      root = r;
      svg = el("svg", { role: "img", "aria-label": "사활 문제 판" });
      root.querySelector(".board-wrap").appendChild(svg);
      msgEl = root.querySelector(".msg"); titleEl = root.querySelector(".ptitle"); levelBar = root.querySelector(".levels");
      root.querySelector("[data-act=retry]").addEventListener("click", () => load(idx));
      root.querySelector("[data-act=next]").addEventListener("click", () => load(idx + 1));
      root.querySelector("[data-act=hint]").addEventListener("click", hint);
      root.querySelector("[data-act=answer]").addEventListener("click", showAnswer);
      root.querySelector("[data-act=next]").parentNode.appendChild(autoSwitch());
      if (!ALL.length) { say("문제 자료(tsumego_data.js)가 없습니다.", "no"); return; }
      // 다시 왔으면 마지막으로 보던 급의 이어 풀 자리부터
      const sv = resGet()[RES_AREA];
      if (sv && sv.level && LEVELS.some(L => L.k === sv.level) && ALL.some(p => inLevel(p, sv.level))) { level = sv.level; setList(); return; }
      level = (opts && opts.level) || "중급";
      // 처음이면 오늘의 문제: 날짜마다 그 급의 문제 하나
      const d = new Date(), day = Math.floor((d - new Date(d.getFullYear(), 0, 0)) / 864e5);
      setList(day % ALL.filter(p => inLevel(p, level)).length);
    }
  };
})();
