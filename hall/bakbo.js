/* 박보 방 — 옛 장기 문제. 초(초록)가 먼저 두어 한(빨강) 궁을 외통으로.
   문제는 bakbo_data.js(find_bakbo.js 가 찾음): 급 입문 1수 · 초급 2수 · 중급 3수 · 유단 4수. 초의 수는 모두 장군(박보 약속).
   맞고 틀림은 규칙(janggi_moves.js)으로 그때그때 판정한다 — 한은 가장 끈질긴 수로 받고, 틀리면 빠져나가는 수를 보여 준다.
   바둑 사활(tsumego.js)과 같이: 공부 기록 · 오답 서랍(틀리거나 정답을 보면 내일, 서랍에서 맞히면 3일 → 7일 → 졸업) · 자동 넘김. */
(function (root) {
  "use strict";

  // ── 맞히면 저절로 다음(스위치는 localStorage "bj.autoNext", 없으면 켬 — 바둑 사활과 같은 키)
  const AUTO_KEY = "bj.autoNext", AUTO_MS = 800; // 맞히면 도장 · 「정답」만 보이고 바로 다음(2026-11-28 사용자 요청, 1.8초 → 0.8초)
  const autoOn = () => { try { const v = localStorage.getItem(AUTO_KEY); return v == null ? true : JSON.parse(v) !== false; } catch (e) { return true; } };
  function autoSwitch(box, onOff) {
    const next = box.querySelector("[data-act=next]"), lab = document.createElement("label");
    lab.className = "bj-auto"; lab.style.cssText = "display:inline-flex;align-items:center;gap:4px;font-size:13px;margin-left:6px;cursor:pointer;white-space:nowrap";
    lab.innerHTML = '<input type="checkbox"> 맞히면 저절로 다음';
    const cb = lab.querySelector("input"); cb.checked = autoOn();
    cb.addEventListener("change", () => {
      try { localStorage.setItem(AUTO_KEY, JSON.stringify(cb.checked)); } catch (e) {}
      document.dispatchEvent(new CustomEvent("bj:autonext", { detail: cb.checked }));
      onOff(cb.checked);
    });
    document.addEventListener("bj:autonext", e => { if (cb.checked !== e.detail) { cb.checked = e.detail; onOff(e.detail); } });
    next.parentNode.insertBefore(lab, next.nextSibling);
    return cb;
  }


  // ── 이어 풀기(2026-11-28 사용자: 「나갔다 다음에 왔을 때는 다음 문제부터」) — 바둑 사활 · 끝내기와 같은 키 · 모양
  //    localStorage "bj.resume.v1" = { 영역: { level: 마지막으로 보던 급(칩), at: { 급: { id: 마지막 문제 id, ok: 맞혔나 } } } }
  //    영역: "bakbo" · "taste"(장기), "tsumego" · "yose"(바둑). 다시 오면 그 급을 열고, ok 면 그다음 안 푼 문제, 아니면 그 문제부터.
  const RESUME_KEY = "bj.resume.v1";
  const resumeGet = area => { try { return (JSON.parse(localStorage.getItem(RESUME_KEY) || "{}") || {})[area] || null; } catch (e) { return null; } };
  function resumeSet(area, f) {
    try {
      const all = JSON.parse(localStorage.getItem(RESUME_KEY) || "{}") || {};
      const a = all[area] && all[area].at ? all[area] : (all[area] = { level: "", at: {} });
      f(a); localStorage.setItem(RESUME_KEY, JSON.stringify(all));
    } catch (e) {}
  }

  const LEVELS = [
    { k: "입문", note: "1수 외통" }, { k: "초급", note: "2수 외통" }, { k: "중급", note: "3수 외통" }, { k: "유단", note: "4수 외통" },
    { k: "서랍", note: "틀린 문제 다시" }
  ];
  const LV_OF = { 1: "입문", 2: "초급", 3: "중급", 4: "유단" };

  // ── 공부 기록(이 브라우저에만) — 바둑 사활과 같은 모양: { p: { id: { a, ok, first, box, due } }, days: { ymd: { s, t } } }
  const LOG_KEY = "bj.bakbo.log.v1", SOLVED_KEY = "bj.bakbo.v1", GAPS = [1, 3, 7];
  const ymd = d => d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
  const addDays = n => { const d = new Date(); d.setDate(d.getDate() + n); return ymd(d); };

  function mount(box) {
    const J = root.JanggiMoves, ALL = (root.BAKBO || []).map(p => Object.assign({ level: LV_OF[p.moves] }, p));
    const B = root.JBoard.create(box.querySelector(".jboard"));
    const msg = box.querySelector(".msg"), chips = box.querySelector(".levels"), info = box.querySelector(".binfo");
    let solved; try { solved = new Set(JSON.parse(localStorage.getItem(SOLVED_KEY) || "[]")); } catch (e) { solved = new Set(); }
    let rec; try { rec = JSON.parse(localStorage.getItem(LOG_KEY) || "null"); } catch (e) { rec = null; }
    if (!rec || !rec.p) rec = { p: {}, days: {} };
    const saveRec = () => { try { localStorage.setItem(LOG_KEY, JSON.stringify(rec)); } catch (e) {} };
    const saveSolved = () => { try { localStorage.setItem(SOLVED_KEY, JSON.stringify([...solved])); } catch (e) {} };
    const today = () => ymd(new Date());
    const inLevel = (p, k) => k === "서랍" ? !!(rec.p[p.id] && rec.p[p.id].due) : p.level === k;
    const dueToday = () => ALL.filter(p => rec.p[p.id] && rec.p[p.id].due && rec.p[p.id].due <= today());
    function record(id, ok) {
      const r = rec.p[id] || (rec.p[id] = { a: 0, ok: 0 });
      if (r.first == null) r.first = ok ? 1 : 0;
      r.a++; if (ok) r.ok++;
      if (!ok) { r.box = 0; r.due = addDays(GAPS[0]); }
      else if (r.due && r.due <= today()) { r.box = (r.box || 0) + 1; r.due = r.box >= GAPS.length ? null : addDays(GAPS[r.box]); }
      const d = rec.days[today()] || (rec.days[today()] = { s: 0, t: 0 });
      d.t++; if (ok) d.s++;
      saveRec(); renderStats();
    }

    let level = "입문", list = [], li = 0, prob, pos, sel, step, done, busy, hintOn, counted, autoT = null, timers = [];
    const later = (f, ms) => timers.push(setTimeout(f, ms));
    const stopAll = () => { timers.forEach(clearTimeout); timers = []; clearTimeout(autoT); autoT = null; };
    const auto = autoSwitch(box, on => { if (!on && autoT) { clearTimeout(autoT); autoT = null; say("정답! 「다음 문제」로 넘어가", "ok"); } });
    const say = (t, c) => { msg.textContent = t; msg.className = "msg " + (c || ""); };
    const toPos = pcs => new Map(pcs.map(([x, y, t, side]) => [x + "," + y, { t, side }]));

    // ── 풀이(박보 약속: 초는 장군만) — find_bakbo.js 와 같은 셈
    const keyOf = p => [...p].map(([k, q]) => k + q.t + q.side[0]).sort().join(";");
    const checks = p => J.legal(p, "cho").filter(([, , n]) => J.inCheck(n, "han"));
    let memo = new Map();
    function forced(p, n) {
      if (n < 1) return false;
      const k = n + "|" + keyOf(p);
      if (memo.has(k)) return memo.get(k);
      let ok = false;
      for (const [, , m] of checks(p)) {
        const rs = J.legal(m, "han");
        if (!rs.length) { ok = true; break; }
        if (n > 1 && rs.every(([, , r]) => forced(r, n - 1))) { ok = true; break; }
      }
      memo.set(k, ok);
      return ok;
    }
    const mateDist = (p, max) => { for (let k = 1; k <= max; k++) if (forced(p, k)) return k; return Infinity; };
    function goodMoves(p, n) { // n 수 안에 외통이 되는 초의 수
      return checks(p).filter(([, , m]) => { const rs = J.legal(m, "han"); return !rs.length || (n > 1 && rs.every(([, , r]) => forced(r, n - 1))); });
    }
    // 한의 받는 수: 맞은 길이면 외통까지 가장 오래 버티는 수, 틀린 길이면 빠져나가는 수
    function hanReply(p, left) {
      const rs = J.legal(p, "han");
      if (!rs.length) return null;
      const sc = rs.map(r => ({ r, d: mateDist(r[2], Math.max(0, left)), g: left > 0 ? goodMoves(r[2], left).length : 0 }));
      sc.sort((a, b) => b.d - a.d || a.g - b.g);
      return sc[0].r;
    }

    let onBoard = 0; // 판 위 말 수 — 줄었으면 잡는 소리
    function draw(moved, mark) {
      if (moved && window.Sfx) Sfx.play(pos.size < onBoard ? "piece-capture" : "piece", { delay: .2 });
      onBoard = pos.size;
      const pieces = [...pos].map(([k, p]) => { const [x, y] = k.split(",").map(Number); return { x, y, t: p.t, side: p.side, sel: k === sel, id: k }; });
      const dots = !sel || done || busy ? [] : J.legal(pos, "cho").filter(([f]) => f.join(",") === sel).map(([f, t]) => ({
        x: t[0], y: t[1], cap: pos.has(t.join(",")), label: `가로 ${t[0] + 1}, 세로 ${10 - t[1]}로 가기`, on: () => play(f, t)
      }));
      const pick = done || busy ? [] : [...pos].filter(([, p]) => p.side === "cho").map(([k]) => ({ id: k, label: "초나라 말 고르기", on: () => { sel = k; draw(); } }));
      const ck = moved && ["han", "cho"].find(sd => J.inCheck(pos, sd)), king = ck && [...pos].find(([, p]) => p.t === "K" && p.side === ck);
      B.draw({ pieces, dots, pick, moved, check: king ? king[0] : null });
      const hl = mark || (hintOn && !done ? hintMove() : null);
      if (hl) { const g = B.svg.querySelector(`.jp[data-id="${hl[0].join(",")}"] polygon:nth-child(2)`); if (g) g.setAttribute("stroke", "#d8a21a"), g.setAttribute("stroke-width", "4"); }
    }
    const left = () => prob.moves - step + 1; // 이번 수를 넣어 남은 초의 수
    function hintMove() { if (step === 1) return prob.first; const g = goodMoves(pos, left()); return g.length ? g[0] : null; }

    function finish(ok, text) {
      done = true; busy = false;
      if (!counted) { counted = true; record(prob.id, ok); }
      resumeSet("bakbo", a => { a.level = level; a.at[level] = { id: prob.id, ok }; });
      if (ok) {
        if (!solved.has(prob.id)) { solved.add(prob.id); saveSolved(); }
        say(text + (auto.checked ? " 곧 다음 문제…" : ""), "ok");
        root.dispatchEvent(new CustomEvent("bj:stamp", { detail: { box, text: "勝" } }));
        if (auto.checked) autoT = setTimeout(() => { autoT = null; load(nextIdx()); }, AUTO_MS);
      } else {
        say(text + " 오답 서랍에 넣음(내일 다시) · 「다시」 또는 「다음 문제」", "no");
        root.dispatchEvent(new CustomEvent("bj:shake", { detail: { box } }));
      }
      renderChips(); setInfo();
    }
    function play(f, t) {
      const key = t.join(","), captured = pos.get(key), wasLeft = left();
      pos = J.apply(pos, f, t); sel = null; hintOn = false;
      if (J.mated(pos, "han")) {
        draw({ id: key, from: f });
        finish(true, `장군! 한나라 궁이 갈 곳 없음 — 외통! ${captured ? "(말 잡으며 부름) " : ""}정답.`);
        return;
      }
      const check = J.inCheck(pos, "han");
      const onTrack = check && wasLeft > 1 && J.legal(pos, "han").every(([, , r]) => forced(r, wasLeft - 1));
      draw({ id: key, from: f });
      const rep = hanReply(pos, onTrack ? wasLeft - 1 : wasLeft - 1);
      busy = true;
      later(() => {
        busy = false;
        if (!rep) { finish(false, "한나라가 둘 곳은 없지만 장군이 아님 — 외통은 「장군」으로 끝내야 해."); draw(); return; }
        pos = rep[2];
        if (onTrack) {
          step++;
          say(`좋아! 한나라가 ${J.inCheck(pos, "cho") ? "되받아 장군 — 막으면서" : "받음 —"} 남은 ${left()}수 안에 외통을 불러 봐`, "");
          setInfo(); draw({ id: rep[1].join(","), from: rep[0] }); return;
        }
        draw({ id: rep[1].join(","), from: rep[0] });
        finish(false, !check ? "박보는 늘 「장군」으로 몰아야 해 — 장군이 아니라 한나라가 숨 돌림."
          : wasLeft > 1 ? `장군은 불렀지만 한나라가 빠져나갈 길이 있음(남은 ${wasLeft - 1}수로는 못 잡음).` : "장군은 불렀지만 한나라가 피할 길이 있음.");
      }, 520);
    }
    // 정답 보기: 처음부터 맞는 수와 한의 받는 수를 차례로 — 보면 오답 서랍으로
    function showAnswer() {
      const was = done;
      load(li); busy = true;
      if (!was && !counted) { counted = true; record(prob.id, false); }
      say("정답 수순 보는 중…");
      const tick = () => {
        const g = step === 1 ? J.legal(pos, "cho").find(([f, t]) => f.join() === prob.first[0].join() && t.join() === prob.first[1].join()) : goodMoves(pos, left())[0];
        if (!g) { busy = false; done = true; return; }
        const [f, t] = g; pos = J.apply(pos, f, t); draw({ id: t.join(","), from: f }, g);
        if (J.mated(pos, "han")) { done = true; busy = false; say(`정답 수순 — ${prob.moves}수 만에 외통 · 「다시」로 직접 둬 봐`, "ok"); renderChips(); setInfo(); return; }
        later(() => { const r = hanReply(pos, left() - 1); if (!r) { busy = false; done = true; return; } pos = r[2]; step++; draw({ id: r[1].join(","), from: r[0] }); later(tick, 750); }, 750);
      };
      later(tick, 400);
    }

    const nextIdx = () => { for (let k = 1; k <= list.length; k++) { const i = (li + k) % list.length; if (!solved.has(list[i].id) || level === "서랍") return i; } return (li + 1) % list.length; };
    function setInfo() {
      const r = rec.p[prob.id];
      info.textContent = `${level === "서랍" ? "오답 서랍 · " + prob.level : prob.level} ${prob.moves}수 외통 · ${li + 1}/${list.length}` +
        (prob.moves > 1 && !done ? ` · ${step}번째 수` : "") + (solved.has(prob.id) ? " ✓" : "") + (r && r.due && level !== "서랍" ? " · 서랍에 있음" : "");
      info.title = info.textContent; // 한 줄 칸 — 넘치면 …(hall.css)
    }
    function load(i) {
      stopAll(); if (memo.size > 200000) memo = new Map();
      const ni = (i + list.length) % list.length;
      if (!prob || list[ni] !== prob) counted = false; // 다른 문제로 가면 새 시도
      li = ni; prob = list[li];
      resumeSet("bakbo", a => { a.level = level; a.at[level] = { id: prob.id, ok: false }; }); // 풀다 나가면 이 문제부터
      pos = toPos(prob.pieces); sel = null; step = 1; done = false; busy = false; hintOn = false;
      setInfo();
      say(prob.moves === 1 ? "초나라 말을 골라 한 수 만에 외통!"
        : `${prob.moves}수 만에 외통! 초는 매 수 「장군」 · 한나라는 가장 끈질기게 받음`);
      renderChips(); draw();
    }
    function setList(start) {
      list = ALL.filter(p => inLevel(p, level));
      if (level === "서랍") list.sort((a, b) => (rec.p[a.id].due < rec.p[b.id].due ? -1 : 1));
      if (!list.length) { level = "입문"; list = ALL.filter(p => inLevel(p, level)); }
      prob = null;
      if (start == null) { // 이어 풀기: 이 급에서 마지막에 보던 문제 — 맞혔으면 그다음 안 푼 문제, 아니면 그 문제
        const r = ((resumeGet("bakbo") || {}).at || {})[level];
        start = r ? list.findIndex(p => p.id === r.id) : -1;
        if (start >= 0 && r.ok) { li = start; start = nextIdx(); }
        if (start < 0) start = Math.max(0, list.findIndex(p => !solved.has(p.id)));
      }
      load(start);
    }
    function renderChips() {
      chips.textContent = "";
      LEVELS.forEach(L => {
        const ps = ALL.filter(p => inLevel(p, L.k)); if (!ps.length) return;
        const b = document.createElement("button"); b.type = "button";
        b.className = "chip" + (L.k === level ? " on" : ""); b.setAttribute("aria-pressed", L.k === level);
        if (L.k === "서랍") b.innerHTML = `오답 서랍 <small>오늘 ${dueToday().length} · 모두 ${ps.length}</small>`;
        else b.innerHTML = `${L.k} <small>${L.note} · ${ps.filter(p => solved.has(p.id)).length}/${ps.length}</small>`;
        b.addEventListener("click", () => { level = L.k; setList(); });
        chips.appendChild(b);
      });
      { const on = chips.querySelector(".on"); if (on) { const d = on.getBoundingClientRect().left - chips.getBoundingClientRect().left; if (d < 0 || d + on.offsetWidth > chips.clientWidth) chips.scrollLeft += d - 8; } } // 급 줄은 한 줄 가로 스크롤(hall.css) — 고른 급이 보이게
    }

    // ── 공부 기록 칸(박보 상자 안에 접어 둠) — hall.css 의 사활 기록 모양(srow · sbar · sweek · dcol)을 같이 씀
    const stats = document.createElement("details"); stats.className = "bk-stats"; stats.style.cssText = "margin-top:10px;text-align:left";
    stats.innerHTML = '<summary style="cursor:pointer;font-size:14px">공부 기록 · 오답 서랍</summary><div class="bk-sbody"></div>';
    (box.querySelector(".binfo") || msg).parentNode.appendChild(stats);
    function renderStats() {
      const body = stats.querySelector(".bk-sbody");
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
      body.innerHTML = rows + `<div class="sweek" role="img" aria-label="최근 7일 시도와 맞힘">${week}</div>` +
        `<p class="sdrawer">오답 서랍: 오늘 다시 볼 문제 <b>${due}</b> · 서랍 전체 ${all}` + (all ? ` <button class="btn" type="button" data-open-drawer>서랍 열기</button>` : "") + `</p>` +
        `<p class="sub" style="margin:4px 0 0;font-size:12.5px">틀리거나 「정답 보기」를 쓰면 서랍에 — 내일 다시. 서랍에서 맞히면 3일 뒤 → 7일 뒤 → 졸업!</p>`;
      const b = body.querySelector("[data-open-drawer]");
      if (b) b.addEventListener("click", () => { level = "서랍"; setList(0); });
    }

    box.querySelector("[data-act=retry]").addEventListener("click", () => load(li));
    box.querySelector("[data-act=next]").addEventListener("click", () => load(li + 1));
    box.querySelector("[data-act=hint]").addEventListener("click", () => { if (done || busy) return; hintOn = true; draw(); say("금빛 테두리 말로 장군!"); });
    const ans = document.createElement("button"); ans.className = "btn"; ans.type = "button"; ans.dataset.act = "answer"; ans.textContent = "정답 보기";
    ans.addEventListener("click", () => { if (!busy) showAnswer(); });
    box.querySelector("[data-act=hint]").after(ans);
    if (!ALL.length) { say("박보 자료(bakbo_data.js) 없음", "no"); return; }
    renderStats();
    const rs = resumeGet("bakbo"); // 마지막으로 보던 급(칩)부터
    level = rs && LEVELS.some(L => L.k === rs.level) && ALL.some(p => inLevel(p, rs.level)) ? rs.level
      : (LEVELS.find(L => L.k !== "서랍" && ALL.some(p => inLevel(p, L.k) && !solved.has(p.id))) || LEVELS[0]).k;
    setList();
  }
  root.Bakbo = { mount };
})(window);
