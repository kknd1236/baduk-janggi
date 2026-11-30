/* 오목 묘수풀이 「다섯 만들기」 — 문제 omok_puzzle_data.js(탐색기로 만들고 검산), 판정 omok_rules.js. 자유룰 · 흑 차례.
   기록 방식은 사활 방(tsumego.js)과 같다:
     bj.omok.puzzle.log.v1    { p: { 번호: { a, ok, first, box, due } }, days }  — 틀리면 오답 서랍(내일 → 3일 → 7일 → 졸업)
     bj.omok.puzzle.solved.v1 [번호]
     bj.resume.v1             의 omok 칸(이어 풀기) · bj.autoNext(맞히면 저절로 다음)
   첫 수 정답은 하나. 사 연속 문제의 뒤 수는 이기는 길이 남아 있으면 다 맞게 친다. */
(function () {
  "use strict";
  const R = window.OmokRules, ALL = window.OMOK_PUZZLES || [], NS = "http://www.w3.org/2000/svg";
  const N = R.N, CELL = 30, PAD = 32, RULE = "free";
  const LEVELS = [["입문", "다섯 만들기 · 막기"], ["초급", "사삼 만들기 · 막기"], ["중급", "사 연속 5~7수"], ["서랍", ""]];
  const LOG_KEY = "bj.omok.puzzle.log.v1", SOLVED_KEY = "bj.omok.puzzle.solved.v1", RES_KEY = "bj.resume.v1", AUTO_KEY = "bj.autoNext", GAPS = [1, 3, 7];
  const store = {
    get(k, d) { try { const v = JSON.parse(localStorage.getItem(k)); return v == null ? d : v; } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
  };
  const ymd = d => d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
  const addDays = n => { const d = new Date(); d.setDate(d.getDate() + n); return ymd(d); };
  let rec = store.get(LOG_KEY, null); if (!rec || !rec.p) rec = { p: {}, days: {} };
  const solved = new Set(store.get(SOLVED_KEY, []));
  const due = p => rec.p[p.id] && rec.p[p.id].due;
  function record(id, ok) {
    const r = rec.p[id] || (rec.p[id] = { a: 0, ok: 0 });
    if (r.first == null) r.first = ok ? 1 : 0;
    r.a++; if (ok) r.ok++;
    if (!ok) { r.box = 0; r.due = addDays(GAPS[0]); }
    else if (r.due && r.due <= ymd(new Date())) { r.box = (r.box || 0) + 1; r.due = r.box >= GAPS.length ? null : addDays(GAPS[r.box]); }
    const t = ymd(new Date()), d = rec.days[t] || (rec.days[t] = { s: 0, t: 0 });
    d.t++; if (ok) d.s++;
    store.set(LOG_KEY, rec);
  }
  const autoOn = () => store.get(AUTO_KEY, true) !== false;
  const goal = p => p.type === "one" ? "흑 차례 — 한 수로 이기세요." : p.type === "stop" ? "흑 차례 — 백이 바로 이기려 해요. 막으세요."
    : p.type === "guard" ? "흑 차례 — 백이 다음에 몰아붙이려 해요. 딱 한 곳을 막으세요."
    : p.type === "st" ? "흑 차례 — 「사삼」을 만들어 이기세요(흑 3수)." : `흑 차례 — 「사」를 이어 불러 이기세요(흑이 ${p.n + 1}번 두는 안에).`;
  const KIND = { one: "한 수 승", stop: "막기", guard: "위협 막기", st: "사삼 만들기", vcf: "사 연속" };

  let root, svg, msgEl, titleEl, levelBar, listEl;
  let level = "입문", list = [], idx = 0, prob = null, b = null, done = false, busy = false, counted = false, last = -1, winline = null, hintAt = -1, left = 0, hintStep = 0, mot = null;
  const timers = [];
  const later = (f, ms) => timers.push(setTimeout(f, ms));
  const clearTimers = () => { timers.splice(0).forEach(clearTimeout); };
  const el = (n, a, parent) => { const e = document.createElementNS(NS, n); for (const k in a) e.setAttribute(k, a[k]); if (parent) parent.appendChild(e); return e; };
  function say(t, cls) { msgEl.textContent = t; msgEl.className = "msg " + (cls || ""); }

  function sound() {
    if (window.Sfx && Sfx.play("stone")) return;
    try {
      const ac = sound.ac || (sound.ac = new (window.AudioContext || window.webkitAudioContext)());
      const t = ac.currentTime, o = ac.createOscillator(), g = ac.createGain();
      o.type = "triangle"; o.frequency.setValueAtTime(1500, t); o.frequency.exponentialRampToValueAtTime(380, t + .05);
      g.gain.setValueAtTime(.3, t); g.gain.exponentialRampToValueAtTime(.001, t + .09);
      o.connect(g).connect(ac.destination); o.start(t); o.stop(t + .1);
    } catch (e) {}
  }
  function place(i, c) {
    const line = R.winLine(b, i, c, RULE);
    b[i] = c; last = i; if (line) winline = line;
    const BM = window.BJMotion;
    if (BM) { mot = { r: BM.start(BM.STONE.land, BM.STONE.total), i }; BM.sound(sound, BM.STONE.land); } else sound();
    return !!line;
  }

  function draw() {
    const W = PAD * 2 + CELL * (N - 1), end = PAD + CELL * (N - 1), X = i => PAD + (i % N) * CELL, Y = i => PAD + ((i / N) | 0) * CELL;
    const V3 = !!(window.Board25D && Board25D.on()), color = ((store.get("bj.boardStyle", {}) || {}).omok || {}).color || "kaya";
    const C = { kaya: ["#e6c483", "#cf9f57", "#3b2a14", "#9c6b2e"], light: ["#f4e4ba", "#e3c78c", "#4a3518", "#b98a45"], walnut: ["#be8b57", "#93623a", "#1e1309", "#5a381b"],
      slate: ["#dcd7ca", "#bcb5a4", "#262626", "#857f70"], moss: ["#a8c196", "#84a371", "#1b2714", "#4d683d"] }[color] || ["#e6c483", "#cf9f57", "#3b2a14", "#9c6b2e"];
    svg.setAttribute("viewBox", `0 0 ${W} ${W}`);
    svg.textContent = "";
    svg.style.setProperty("--b25-edge", C[3]);
    const defs = el("defs", {}, svg);
    defs.innerHTML = `<linearGradient id="opKaya" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${C[0]}"/><stop offset="1" stop-color="${C[1]}"/></linearGradient>` +
      '<radialGradient id="opB" cx=".35" cy=".3" r=".75"><stop offset="0" stop-color="#5a5a5a"/><stop offset="1" stop-color="#0d0d0d"/></radialGradient>' +
      '<radialGradient id="opW" cx=".35" cy=".3" r=".8"><stop offset="0" stop-color="#fff"/><stop offset=".7" stop-color="#ece8df"/><stop offset="1" stop-color="#c9c3b6"/></radialGradient>';
    el("rect", { width: W, height: W, rx: 6, fill: "url(#opKaya)" }, svg);
    for (let k = 0; k < N; k++) {
      const p = PAD + k * CELL, edge = k === 0 || k === N - 1;
      el("line", { x1: p, y1: PAD, x2: p, y2: end, stroke: C[2], "stroke-width": edge ? 2 : 1 }, svg);
      el("line", { x1: PAD, y1: p, x2: end, y2: p, stroke: C[2], "stroke-width": edge ? 2 : 1 }, svg);
      const lab = { fill: C[2], "font-size": 12, "text-anchor": "middle", "font-family": "Gowun Batang, serif" };
      el("text", Object.assign({ x: p, y: 14 }, lab), svg).textContent = R.COLS[k];
      el("text", Object.assign({ x: 12, y: p + 4 }, lab), svg).textContent = N - k;
    }
    R.STARS.forEach(i => el("circle", { cx: X(i), cy: Y(i), r: 3.4, fill: C[2] }, svg));
    const BM = window.BJMotion, A = mot && BM && BM.live(mot.r) && mot.i === last ? mot.r : null, RAD = CELL * .46;
    for (let i = 0; i < N * N; i++) {
      const c = b[i]; if (!c) continue;
      const cx = X(i), cy = Y(i), g = el("g", { "data-stone": R.label(i) + ":" + c }, svg);
      el("circle", { cx: cx + (V3 ? 2.4 : 1.2), cy: cy + (V3 ? 4.6 : 2), r: RAD, fill: V3 ? "rgba(0,0,0,.36)" : "rgba(0,0,0,.25)" }, g);
      if (V3) el("circle", { cx, cy: cy + 2.8, r: RAD, fill: c === 1 ? "#000" : "#a59d8e" }, g);
      el("circle", { cx, cy, r: RAD, fill: c === 1 ? "url(#opB)" : "url(#opW)" }, g);
      if (A && i === last) BM.drop(g, A);
      if (i === last && !winline) { const mk = el("circle", { cx, cy, r: 5, fill: "none", stroke: c === 1 ? "#fff" : "#000", "stroke-width": 1.8 }, svg); if (A) BM.after(mk, A); }
    }
    if (winline) winline.forEach(i => el("circle", { cx: X(i), cy: Y(i), r: RAD + 1, fill: "none", stroke: "#d23b2a", "stroke-width": 2.6, "pointer-events": "none" }, svg));
    if (hintAt >= 0) el("circle", { cx: X(hintAt), cy: Y(hintAt), r: 12, fill: "none", stroke: "#1f7a4a", "stroke-width": 3, "stroke-dasharray": hintStep < 2 ? "4 3" : "", "pointer-events": "none" }, svg);
    if (window.Board25D) Board25D.hits(svg, N, PAD, CELL);
  }

  function onPoint(i) {
    if (!prob || done || busy || i < 0 || b[i]) return;
    hintAt = -1;
    if (prob.type === "one") { if (R.winLine(b, i, 1, RULE)) { place(i, 1); return finish(true); } return wrong(i, "다섯이 되지 않아요."); }
    if (prob.type === "stop" || prob.type === "guard") {
      if (i === R.at(prob.sol)) { place(i, 1); return finish(true); }
      return wrong(i, null);
    }
    const res = R.vcfTry(b, 1, i, RULE, left);
    if (!res || (left === prob.n + 1 && i !== R.at(prob.sol))) {
      return wrong(i, R.fivePointsThrough(b, i, 1, RULE).length ? "사는 불렀지만 이기는 길이 이어지지 않아요." : "「사」가 아니어서 백에게 차례를 빼앗겨요.");
    }
    place(i, 1);
    if (res.win) return finish(true);
    left--;
    busy = true; draw();
    if (res.reply < 0) { say("백은 막을 수 없어요. 다섯을 완성하세요!", "ok"); busy = false; left = Math.max(left, 1); return; }
    say("좋아요! 백이 막습니다…");
    later(() => {
      place(res.reply, 2); busy = false; draw();
      say(R.winPoints(b, 1, RULE).length ? "다섯을 만들 수 있어요!" : "이어서 「사」를 부르세요.");
    }, 480);
  }
  // 틀린 수: 백이 어떻게 받는지 보여 준다
  function wrong(i, why) {
    place(i, 1); busy = true; done = true; draw();
    let reply = R.winPoints(b, 2, RULE)[0], text = why;
    if (reply == null) {
      const v = R.vcfShortest(b, 2, RULE, 6);
      if (v) { reply = v.line[0]; text = text || "백이 " + R.label(reply) + " 부터 몰아쳐요."; }
      else { const five = R.fivePointsThrough(b, i, 1, RULE); reply = five.length ? five[0] : null; }
    } else text = text || "백이 " + R.label(reply) + " 에 두어 다섯이 돼요.";
    if (reply != null) later(() => { place(reply, 2); draw(); }, 480);
    finish(false, text || "더 좋은 자리가 있어요.");
  }
  function finish(ok, why) {
    done = true; busy = false;
    if (!counted) { counted = true; record(prob.id, ok); }
    resPut(prob.id, ok);
    if (ok) {
      solved.add(prob.id); store.set(SOLVED_KEY, [...solved]);
      say(prob.type === "stop" || prob.type === "guard" ? "정답! 잘 막았어요." : "정답! 다섯 만들기 성공.", "ok");
      if (window.Sfx) Sfx.play("game-end", { delay: .25, volume: .7 });
      window.dispatchEvent(new CustomEvent("bj:stamp", { detail: { box: root, text: "正" } }));
      if (autoOn()) { msgEl.textContent += " · 곧 다음 문제"; later(() => load(idx + 1), 1100); }
    } else {
      say("아쉬워요 — " + why + " 이 문제는 오답 서랍에 넣어 두었어요(내일 다시). [다시]를 눌러 보세요.", "no");
      window.dispatchEvent(new CustomEvent("bj:shake", { detail: { box: root } }));
    }
    renderLevels(); renderList(); draw();
  }

  // 정답 보기: 처음부터 정답을 차례로
  function showAnswer() {
    const wasDone = done;
    load(idx); busy = true;
    if (!wasDone && !counted) { counted = true; record(prob.id, false); renderLevels(); renderList(); }
    const finishShow = () => { done = true; busy = false; say("정답 수순이에요. [다시]로 직접 풀어 보세요.", "ok"); draw(); };
    say("정답 수순을 보여 드립니다…");
    if (prob.type === "one" || prob.type === "stop" || prob.type === "guard") return later(() => { place(R.at(prob.sol), 1); finishShow(); }, 400);
    let n = prob.n + 1, first = R.at(prob.sol);
    const tick = () => {
      const wins = R.winPoints(b, 1, RULE);
      if (wins.length) { place(wins[0], 1); return finishShow(); }
      let m = first; first = -1;
      if (m < 0) { const v = R.vcfShortest(b, 1, RULE, n); m = v ? v.line[0] : -1; }
      const res = m >= 0 ? R.vcfTry(b, 1, m, RULE, n) : null;
      if (!res) return finishShow();
      place(m, 1); draw(); n--;
      if (res.win) return finishShow();
      later(() => { if (res.reply >= 0) place(res.reply, 2); draw(); later(tick, 650); }, 650);
    };
    later(tick, 400);
  }
  function hint() {
    if (done || busy) return;
    let m = left === prob.n + 1 ? R.at(prob.sol) : -1;
    if (m < 0) { const w = R.winPoints(b, 1, RULE); if (w.length) m = w[0]; else { const v = R.vcfShortest(b, 1, RULE, left); m = v ? v.line[0] : -1; } }
    if (m < 0) return;
    hintStep++; hintAt = m; draw();
    say(hintStep < 2 ? "점선 동그라미 자리를 살펴보세요." : "힌트: " + R.label(m), "ok");
  }

  // ── 이어 풀기
  function resPut(id, ok) {
    const o = store.get(RES_KEY, {}) || {}, a = o.omok && typeof o.omok === "object" ? o.omok : (o.omok = {});
    a.level = level; if (!a.at) a.at = {};
    a.at[level] = { id, ok: !!ok };
    store.set(RES_KEY, o);
  }
  function resumeAt() {
    const a = (store.get(RES_KEY, {}) || {}).omok, at = a && a.at && a.at[level]; if (!at) return -1;
    const k = list.findIndex(p => p.id === at.id); if (k < 0) return -1;
    if (!at.ok) return k;
    for (let s = 1; s < list.length; s++) { const j = (k + s) % list.length; if (!solved.has(list[j].id)) return j; }
    return (k + 1) % list.length;
  }

  const inLevel = (p, k) => k === "서랍" ? !!due(p) : p.level === k;
  function renderLevels() {
    levelBar.textContent = "";
    LEVELS.forEach(([k, note]) => {
      const ps = ALL.filter(p => inLevel(p, k)); if (!ps.length) return;
      const btn = document.createElement("button"); btn.type = "button";
      btn.className = "chip" + (k === level ? " on" : "") + (k === "서랍" ? " drawer" : "");
      btn.setAttribute("aria-pressed", k === level);
      btn.innerHTML = k === "서랍" ? `오답 서랍 <small>오늘 ${ps.filter(p => due(p) <= ymd(new Date())).length} · 모두 ${ps.length}</small>`
        : `${k} <small>${note} · ${ps.filter(p => solved.has(p.id)).length}/${ps.length}</small>`;
      btn.addEventListener("click", () => { level = k; setList(); });
      levelBar.appendChild(btn);
    });
  }
  function renderList() {
    listEl.textContent = "";
    list.forEach((p, k) => {
      const btn = document.createElement("button"); btn.type = "button";
      btn.className = "chip" + (solved.has(p.id) ? " done" : "") + (due(p) ? " due" : "") + (k === idx ? " on" : "");
      btn.textContent = k + 1;
      btn.setAttribute("aria-label", `${k + 1}번 ${KIND[p.type]}${solved.has(p.id) ? " 푼 문제" : ""}`);
      btn.addEventListener("click", () => load(k));
      listEl.appendChild(btn);
    });
  }
  function setList(start) {
    list = ALL.filter(p => inLevel(p, level));
    if (level === "서랍") list.sort((x, y) => (due(x) < due(y) ? -1 : 1));
    if (!list.length) { level = "입문"; list = ALL.filter(p => inLevel(p, level)); }
    renderLevels();
    const at = start == null ? resumeAt() : start;
    load(at >= 0 ? at : Math.max(0, list.findIndex(p => !solved.has(p.id))));
  }
  function load(i) {
    clearTimers();
    const ni = (i + list.length) % list.length;
    if (list[ni] !== prob) counted = false;
    idx = ni; prob = list[idx];
    resPut(prob.id, false);
    b = new Int8Array(R.N2);
    [[prob.b, 1], [prob.w, 2]].forEach(([s, c]) => s.split(" ").forEach(n => b[R.at(n)] = c));
    done = false; busy = false; last = -1; winline = null; hintAt = -1; hintStep = 0; mot = null; left = prob.n + 1;
    titleEl.textContent = `${level === "서랍" ? "오답 서랍" : level} ${idx + 1}/${list.length} · ${KIND[prob.type]}${prob.type === "vcf" ? " " + (prob.n * 2 - 1) + "수" : ""}${solved.has(prob.id) ? " ✓" : ""}`;
    say(goal(prob));
    renderList(); draw();
  }

  window.OmokPuzzle = {
    mount(r) {
      root = r;
      svg = el("svg", { role: "img", "aria-label": "오목 문제 판" });
      root.querySelector(".board-wrap").appendChild(svg);
      msgEl = root.querySelector(".msg"); titleEl = root.querySelector(".ptitle"); levelBar = root.querySelector(".levels"); listEl = root.querySelector(".om-plist");
      svg.addEventListener("click", e => {
        const hit = e.target.getAttribute && e.target.getAttribute("data-i"); if (hit != null) return onPoint(+hit);
        const pt = svg.createSVGPoint(); pt.x = e.clientX; pt.y = e.clientY;
        const p = pt.matrixTransform(svg.getScreenCTM().inverse());
        onPoint(R.idx(Math.round((p.x - PAD) / CELL), Math.round((p.y - PAD) / CELL)));
      });
      root.querySelector("[data-act=retry]").addEventListener("click", () => load(idx));
      root.querySelector("[data-act=next]").addEventListener("click", () => load(idx + 1));
      root.querySelector("[data-act=hint]").addEventListener("click", hint);
      root.querySelector("[data-act=answer]").addEventListener("click", showAnswer);
      const lab = document.createElement("label"), cb = document.createElement("input");
      cb.type = "checkbox"; cb.checked = autoOn(); cb.addEventListener("change", () => store.set(AUTO_KEY, cb.checked));
      lab.append(cb, " 맞히면 저절로 다음");
      root.querySelector("[data-auto]").appendChild(lab);
      const a = (store.get(RES_KEY, {}) || {}).omok;
      if (a && a.level && LEVELS.some(l => l[0] === a.level)) level = a.level;
      setList();
    },
    _state: () => ({ prob, idx, level, done, busy, left, board: b })
  };
})();
