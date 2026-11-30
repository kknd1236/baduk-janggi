/* 끝내기 판 — 급별 끝내기 문제(yose_data.js 의 풀이 나무)를 직접 두어 푼다.
   작은 판(네 변 모두 판 끝). 작은 네모가 그려진 빈 점은 「이미 정해진 집」(아무도 두지 않음, 그 색의 집).
   정답과 백의 응수 · 틀린 수의 손해 집 수는 docs/baduk/tools/build_yose.js 가 끝까지 읽어(집 계산 minimax) 미리 정했다. */
(function () {
  "use strict";
  const ALL = window.YOSE || [];
  const NS = "http://www.w3.org/2000/svg", CELL = 46, PAD = 26;
  const LEVELS = [
    { k: "입문", note: "18~10급" }, { k: "초급", note: "9~6급" },
    { k: "중급", note: "5~1급" }, { k: "유단", note: "초단~3단" },
    { k: "서랍", note: "틀린 문제 다시" }
  ];

  /* 규칙: 따냄 · 자충 금지 · 단순 패. 정해진 집(,)에는 둘 수 없고, 그 임자 돌에게만 활로다(풀이기와 같은 규칙). */
  function parse(rows) {
    const H = rows.length, W = rows[0].length, b = new Int8Array(W * H), fixed = new Int8Array(W * H).fill(-1);
    rows.forEach((row, y) => [...row].forEach((ch, x) => {
      const i = y * W + x; b[i] = ch === "X" ? 1 : ch === "O" ? 2 : 0; if (ch === ",") fixed[i] = 0;
    }));
    const NB = [];
    for (let i = 0; i < W * H; i++) {
      const x = i % W, y = (i / W) | 0, r = [];
      if (x > 0) r.push(i - 1); if (x < W - 1) r.push(i + 1); if (y > 0) r.push(i - W); if (y < H - 1) r.push(i + W);
      NB.push(r);
    }
    const seen = new Uint8Array(W * H);
    for (let i = 0; i < W * H; i++) {
      if (fixed[i] !== 0 || seen[i]) continue;
      const st = [i], grp = [i]; seen[i] = 1; let mask = 0;
      while (st.length) { const p = st.pop(); for (const j of NB[p]) { if (b[j]) mask |= b[j]; else if (fixed[j] === 0 && !seen[j]) { seen[j] = 1; st.push(j); grp.push(j); } } }
      grp.forEach(p => { fixed[p] = mask; });
    }
    return { W, H, board: b, fixed, NB };
  }
  function groupOf(G, b, i) {
    const c = b[i], stones = [i], seen = new Set([i]), libs = new Set();
    for (let k = 0; k < stones.length; k++) for (const j of G.NB[stones[k]]) {
      if (b[j] === 0) { if (G.fixed[j] < 0 || G.fixed[j] === c) libs.add(j); }
      else if (b[j] === c && !seen.has(j)) { seen.add(j); stones.push(j); }
    }
    return { stones, libs };
  }
  function play(G, b, i, c, ko) {
    if (b[i] !== 0 || G.fixed[i] >= 0 || i === ko) return null;
    const nb = b.slice(); nb[i] = c; let caps = 0, last = -1;
    for (const j of G.NB[i]) if (nb[j] === 3 - c) {
      const g = groupOf(G, nb, j);
      if (g.libs.size === 0) { g.stones.forEach(s => { nb[s] = 0; }); caps += g.stones.length; last = g.stones[0]; }
    }
    const own = groupOf(G, nb, i);
    if (own.libs.size === 0) return null;
    return { board: nb, ko: caps === 1 && own.stones.length === 1 && own.libs.size === 1 ? last : -1, caps };
  }

  /* 공부 기록(이 브라우저에만) — 사활과 같은 방식: 시도 · 맞힘 · 첫 시도, 오답 서랍(1 → 3 → 7일), 날마다 푼 수 */
  const LOG_KEY = "bj.yose.log.v1", SOLVED_KEY = "bj.yose.solved.v1", GAPS = [1, 3, 7];
  const ymd = d => d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
  const addDays = n => { const d = new Date(); d.setDate(d.getDate() + n); return ymd(d); };
  let rec; try { rec = JSON.parse(localStorage.getItem(LOG_KEY) || "null"); } catch (e) { rec = null; }
  if (!rec || !rec.p) rec = { p: {}, days: {} };
  const saveRec = () => { try { localStorage.setItem(LOG_KEY, JSON.stringify(rec)); } catch (e) {} };
  const loadSolved = () => { try { return new Set(JSON.parse(localStorage.getItem(SOLVED_KEY) || "[]")); } catch (e) { return new Set(); } };
  const saveSolved = s => { try { localStorage.setItem(SOLVED_KEY, JSON.stringify([...s])); } catch (e) {} };
  const inLevel = (p, k) => k === "서랍" ? !!(rec.p[p.id] && rec.p[p.id].due) : p.level === k;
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
    window.dispatchEvent(new CustomEvent("yose:record"));
  }

  let root, svg, msgEl, titleEl, levelBar, solved = loadSolved();
  let level = "초급", list = [], idx = 0, prob, G, board, ko, node, done, busy, last, moveNo, caps, audio, timers = [], hintStep = 0, counted = false, fresh = false;
  const el = (name, attrs) => { const e = document.createElementNS(NS, name); for (const k in attrs) e.setAttribute(k, attrs[k]); return e; };
  const later = (fn, ms) => timers.push(setTimeout(fn, ms));
  const clearTimers = () => { timers.forEach(clearTimeout); timers = []; };
  const say = (t, cls) => { msgEl.textContent = t; msgEl.className = "msg " + (cls || ""); };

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

  function draw(marks) {
    const cols = G.W, rows = G.H, W = PAD * 2 + CELL * (cols - 1), H = PAD * 2 + CELL * (rows - 1);
    svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
    svg.textContent = "";
    const defs = el("defs", {});
    defs.innerHTML =
      '<linearGradient id="ygKaya" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#e6c483"/><stop offset="1" stop-color="#cf9f57"/></linearGradient>' +
      '<radialGradient id="ygB" cx=".35" cy=".3" r=".75"><stop offset="0" stop-color="#5a5a5a"/><stop offset="1" stop-color="#0d0d0d"/></radialGradient>' +
      '<radialGradient id="ygW" cx=".35" cy=".3" r=".8"><stop offset="0" stop-color="#fff"/><stop offset=".7" stop-color="#ece8df"/><stop offset="1" stop-color="#c9c3b6"/></radialGradient>' +
      '<pattern id="ygGrain" width="40" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(8)"><path d="M0 4 Q10 2 20 4 T40 4" fill="none" stroke="rgba(120,80,30,.12)" stroke-width="1.2"/></pattern>';
    svg.appendChild(defs);
    svg.appendChild(el("rect", { width: W, height: H, rx: 6, fill: "url(#ygKaya)" }));
    svg.appendChild(el("rect", { width: W, height: H, rx: 6, fill: "url(#ygGrain)" }));
    const X = x => PAD + x * CELL, Y = y => PAD + y * CELL;
    for (let i = 0; i < cols; i++) svg.appendChild(el("line", { x1: X(i), y1: Y(0), x2: X(i), y2: Y(rows - 1), stroke: "#3b2a14", "stroke-width": i === 0 || i === cols - 1 ? 2.4 : 1.1 }));
    for (let j = 0; j < rows; j++) svg.appendChild(el("line", { x1: X(0), y1: Y(j), x2: X(cols - 1), y2: Y(j), stroke: "#3b2a14", "stroke-width": j === 0 || j === rows - 1 ? 2.4 : 1.1 }));
    for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
      const i = y * cols + x, c = board[i], cx = X(x), cy = Y(y);
      if (!c) {
        if (G.fixed[i] > 0) svg.appendChild(el("rect", { x: cx - 6, y: cy - 6, width: 12, height: 12, rx: 1.5, fill: G.fixed[i] === 1 ? "rgba(20,20,20,.55)" : "rgba(255,255,255,.85)", stroke: G.fixed[i] === 1 ? "none" : "rgba(60,40,20,.45)" }));
        continue;
      }
      const A = mot && window.BJMotion.live(mot.r) && last === mot.i && mot.i === i && c === mot.c ? mot.r : null, stone = el("g", {});
      stone.appendChild(el("circle", { cx: cx + 1.5, cy: cy + 2.5, r: CELL * .46, fill: "rgba(0,0,0,.25)" }));
      stone.appendChild(el("circle", { cx, cy, r: CELL * .46, fill: c === 1 ? "url(#ygB)" : "url(#ygW)" }));
      svg.appendChild(stone); if (A) BJMotion.drop(stone, A);
      if (last === i) { const mk = el("circle", { cx, cy, r: 7, fill: "none", stroke: c === 1 ? "#fff" : "#000", "stroke-width": 2 }); svg.appendChild(mk); if (A) BJMotion.after(mk, A); }
    }
    if (mot && window.BJMotion.live(mot.r) && last === mot.i) mot.cap.forEach((i, k) => { // 따낸 돌
      const gone = el("circle", { cx: PAD + (i % cols) * CELL, cy: PAD + ((i / cols) | 0) * CELL, r: CELL * .46, fill: mot.c === 2 ? "url(#ygB)" : "url(#ygW)", "pointer-events": "none" });
      svg.appendChild(gone); BJMotion.lift(gone, k, mot.r);
    });
    (marks || []).forEach(i => svg.appendChild(el("circle", { cx: X(i % cols), cy: Y((i / cols) | 0), r: 13, fill: "none", stroke: "#b8322a", "stroke-width": 3, "stroke-dasharray": "4 3" })));
    if (done) return;
    for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
      const i = y * cols + x; if (board[i]) continue;
      const hit = el("rect", { x: X(x) - CELL / 2, y: Y(y) - CELL / 2, width: CELL, height: CELL, fill: "transparent", class: "pt", tabindex: 0, "data-i": i,
        "aria-label": `가로 ${x + 1}, 세로 ${y + 1}${G.fixed[i] > 0 ? (G.fixed[i] === 1 ? " (흑의 정해진 집)" : " (백의 정해진 집)") : "에 두기"}` });
      hit.addEventListener("click", () => onPlay(i));
      hit.addEventListener("keydown", e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onPlay(i); } });
      svg.appendChild(hit);
    }
  }

  let mot = null; // 착점 움직임(motion.js)
  function place(i, c) {
    const r = play(G, board, i, c, ko);
    if (!r) return false;
    const before = board; board = r.board; ko = r.ko; last = i; caps[c] += r.caps; fresh = true;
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
    if (G.fixed[i] > 0) { say(`그 자리는 이미 ${G.fixed[i] === 1 ? "흑" : "백"}의 정해진 집입니다. 경계가 열린 곳을 찾아보세요.`, "no"); return; }
    const okE = node.ok[i], noE = node.no[i];
    if (okE === undefined && noE === undefined) { say("그 자리는 둘 수 없습니다(스스로 죽는 수나 패 되따내기).", "no"); return; }
    if (!place(i, 1)) return;
    moveNo++;
    if (okE !== undefined) {
      if (okE.end && okE.r == null) return finish(true);
      busy = true; draw();
      if (okE.end) { later(() => { place(okE.r, 2); finish(true); }, 480); return; }
      say(`좋습니다(${moveNo}수째). 백의 차례…`);
      later(() => {
        if (okE.r == null) say(`백이 손을 뺐습니다. 흑 ${moveNo + 1}수째 — 남은 끝내기를 마무리하세요.`);
        else { place(okE.r, 2); say(`백이 받았습니다. 흑 ${moveNo + 1}수째를 두세요.`); }
        node = okE.next; busy = false; draw();
      }, 480);
    } else {
      busy = true; draw();
      later(() => { if (noE.r != null) place(noE.r, 2); finish(false, noE); }, 480);
    }
  }

  /* 자동 다음 문제(2026-11-28): 맞히면 도장 · 정답 글을 잠깐 보여 준 뒤 같은 급의 다음 문제를 연다.
     틀렸을 때와 「정답 보기」 재생 뒤에는 넘기지 않는다. 스위치는 사활 · 끝내기 · 장기 박보 · 말 맛보기가 함께 쓴다
     (localStorage "bj.autoNext" = JSON true/false, 없으면 켬 · document 의 "bj:autonext" 이벤트로 한 페이지 스위치끼리 함께 움직임). */
  const AUTO_KEY = "bj.autoNext", AUTO_MS = 800; // 사용자: 「풀었으면 바로 다른 문제」(장기 박보와 같은 0.8초)
  /* 이어 풀기(사용자: 「나갔다 다음에 왔을 때는 다음 문제부터」) — 장기 박보와 같은 키 · 모양:
     bj.resume.v1 = { 영역: { level: 마지막으로 보던 급, at: { 급: { id: 마지막 문제, ok: 맞혔나 } } } }, 이 영역은 "yose".
     문제를 열면 ok:false(풀다 나가면 그 문제부터), 끝나면 맞힘 여부. 「정답 보기」는 틀림. */
  const RES_KEY = "bj.resume.v1", RES_AREA = "yose";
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

  function finish(ok, noE) {
    done = true; busy = false;
    if (!counted) { counted = true; record(prob.id, ok); }
    resPut(prob.id, ok);
    if (ok) {
      say(prob.ok + ` (흑 ${moveNo}수${hintStep ? " · 힌트 봄" : ""})`, "ok");
      if (!solved.has(prob.id)) { solved.add(prob.id); saveSolved(solved); window.dispatchEvent(new CustomEvent("yose:record")); }
      window.dispatchEvent(new CustomEvent("yose:solved", { detail: prob.id }));
      window.dispatchEvent(new CustomEvent("bj:stamp", { detail: { box: root, text: "正" } }));
      if (autoOn()) { msgEl.textContent += " · 곧 다음 문제"; clearAuto(); autoTimer = setTimeout(() => { autoTimer = null; load(idx + 1); }, AUTO_MS); }
    } else {
      const loss = noE && !noE.a ? `이 수는 최선보다 ${noE.d}집 손해입니다.` : "이 수는 손해입니다.";
      say(`실패 — ${loss} ${prob.no} 오답 서랍에 넣어 두었어요(내일 다시).`, "no");
      window.dispatchEvent(new CustomEvent("bj:shake", { detail: { box: root } }));
    }
    renderLevels();
    draw();
  }

  function load(i) {
    clearTimers(); clearAuto();
    const ni = (i + list.length) % list.length;
    if (!prob || list[ni] !== prob) counted = false;
    idx = ni; prob = list[idx];
    resPut(prob.id, false);
    G = parse(prob.rows);
    board = G.board; ko = -1; node = prob.tree; done = false; busy = false; last = -1; moveNo = 0; hintStep = 0; caps = [0, 0, 0];
    const r = rec.p[prob.id];
    titleEl.textContent = `${level === "서랍" ? "오답 서랍" : level} ${idx + 1}/${list.length}${level === "서랍" ? " · " + prob.level : ""} · ${prob.title}${solved.has(prob.id) ? " ✓" : ""}${r && r.due && level !== "서랍" ? " · 서랍에 있음" : ""}`;
    say(prob.U > 1 ? `흑 차례 — 끝내기 수순을 끝까지 두어 보세요(흑 ${prob.U}수). 작은 네모는 정해진 집.` : "흑 차례 — 가장 큰 끝내기 자리는? 작은 네모는 정해진 집.");
    draw();
  }

  function showAnswer() {
    const wasDone = done;
    load(idx); busy = true;
    if (!wasDone && !counted) { counted = true; record(prob.id, false); renderLevels(); }
    let n = node;
    const tick = () => {
      const k = Object.keys(n.ok)[0]; if (k == null) { busy = false; return; }
      const e = n.ok[k]; place(+k, 1); draw();
      if (e.end) {
        const fin = () => { done = true; busy = false; say("정답 수순 — " + prob.ok, "ok"); draw(); };
        if (e.r != null) later(() => { place(e.r, 2); fin(); }, 650); else fin();
        return;
      }
      later(() => { if (e.r != null) place(e.r, 2); n = e.next; draw(); later(tick, 650); }, 650);
    };
    say("정답 수순을 보여 드립니다…");
    later(tick, 350);
  }
  // 힌트 두 단계: ① 판의 어느 쪽 · 몇 선 ② 자리 표시
  function hint() {
    if (done || busy) return;
    const k = +Object.keys(node.ok)[0], x = k % G.W, y = (k / G.W) | 0;
    const line = Math.min(x, y, G.W - 1 - x, G.H - 1 - y) + 1;
    const side = [[y, "위"], [G.H - 1 - y, "아래"], [x, "왼"], [G.W - 1 - x, "오른"]].sort((a, z) => a[0] - z[0])[0][1];
    hintStep++;
    if (hintStep === 1) { say(`힌트 ① 정답은 판 ${side}쪽 ${line === 1 ? "1선(가장자리 줄)" : line + "선"}에 있어요. 흑이 먼저 두는 것과 백이 먼저 두는 것의 차이가 가장 큰 곳. 한 번 더 누르면 자리를 보여 줘요.`); return; }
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
    if (!list.length) { level = "초급"; list = ALL.filter(p => inLevel(p, level)); }
    renderLevels();
    const at = start == null ? resumeAt() : -1;
    load(start != null ? start : at >= 0 ? at : Math.max(0, list.findIndex(p => !solved.has(p.id))));
  }

  // 공부 기록 칸(대청 「공부 기록」의 끝내기 줄): 급마다 푼 수 · 첫 시도 정답률, 오답 서랍
  function renderStats(box) {
    if (!box) return;
    const rows = LEVELS.filter(L => L.k !== "서랍").map(L => {
      const ps = ALL.filter(p => inLevel(p, L.k)), tried = ps.filter(p => rec.p[p.id]);
      const firstOk = tried.filter(p => rec.p[p.id].first === 1).length, n = ps.filter(p => solved.has(p.id)).length;
      const pct = tried.length ? Math.round(firstOk / tried.length * 100) : null;
      return `<div class="srow"><b>${L.k}</b><span class="sbar"><i style="width:${ps.length ? n / ps.length * 100 : 0}%"></i></span>` +
        `<small>${n}/${ps.length} 풂${pct == null ? "" : ` · 첫 시도 ${pct}%`}</small></div>`;
    }).join("");
    const due = dueToday().length, all = ALL.filter(p => rec.p[p.id] && rec.p[p.id].due).length;
    box.innerHTML = rows + `<p class="sdrawer">끝내기 오답 서랍: 오늘 다시 볼 문제 <b>${due}</b> · 서랍 전체 ${all}` +
      (all ? ` <button class="btn" type="button" data-open-drawer>서랍 열기</button>` : "") + `</p>`;
    const b = box.querySelector("[data-open-drawer]");
    if (b) b.addEventListener("click", () => { level = "서랍"; setList(0); root.scrollIntoView({ behavior: "smooth", block: "start" }); });
  }

  window.Yose = {
    renderStats,
    // 시험용: 지금 문제의 나무 · 판 규칙
    get current() { return { prob, idx, list, level }; },
    _rules: { parse, play },
    mount(r, opts) {
      root = r;
      svg = el("svg", { role: "img", "aria-label": "끝내기 문제 판" });
      root.querySelector(".board-wrap").appendChild(svg);
      msgEl = root.querySelector(".msg"); titleEl = root.querySelector(".ptitle"); levelBar = root.querySelector(".levels");
      root.querySelector("[data-act=retry]").addEventListener("click", () => load(idx));
      root.querySelector("[data-act=next]").addEventListener("click", () => load(idx + 1));
      root.querySelector("[data-act=hint]").addEventListener("click", hint);
      root.querySelector("[data-act=answer]").addEventListener("click", showAnswer);
      root.querySelector("[data-act=next]").parentNode.appendChild(autoSwitch());
      if (!ALL.length) { say("문제 자료(yose_data.js)가 없습니다.", "no"); return; }
      // 다시 왔으면 마지막으로 보던 급의 이어 풀 자리부터
      const sv = resGet()[RES_AREA];
      if (sv && sv.level && LEVELS.some(L => L.k === sv.level) && ALL.some(p => inLevel(p, sv.level))) { level = sv.level; setList(); return; }
      level = (opts && opts.level) || "초급";
      const d = new Date(), day = Math.floor((d - new Date(d.getFullYear(), 0, 0)) / 864e5);
      setList(day % ALL.filter(p => inLevel(p, level)).length);
    },
    select(lv, i) { level = lv; setList(i || 0); }
  };
})();
