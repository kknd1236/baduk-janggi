/* 컴퓨터 학원 실습실 — 화면 · 실행 · 눈으로 보는 CPU · 수업 · 편집기 · 모니터 · 디스켓 · 봇 겨루기
 * 저장 키: bj.hakwon.settings · bj.hakwon.progress · bj.hakwon.disks · bj.hakwon.edit · bj.hakwon.draft.<수업> · bj.hakwon.botlog
 * 주소: #lesson=3-4 · #disk=tail · #tab=editor|monitor|disks|bot · #bot=omok
 */
(function () {
  "use strict";
  const M = window.HKMachine, L = window.HKLessons, D = window.HKDisks, B = window.HKBots, A = window.HKAsm, S = window.HKSound;
  const $ = id => document.getElementById(id);
  const store = {
    get(k, d) { try { const v = localStorage.getItem("bj.hakwon." + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem("bj.hakwon." + k, JSON.stringify(v)); return true; } catch (e) { return false; } },
    del(k) { try { localStorage.removeItem("bj.hakwon." + k); } catch (e) {} }
  };
  const h2 = v => v.toString(16).toUpperCase().padStart(2, "0");
  const h4 = v => v.toString(16).toUpperCase().padStart(4, "0");
  function el(tag, attrs, ...kids) {
    const e = document.createElement(tag);
    for (const k in attrs || {}) {
      if (k === "class") e.className = attrs[k];
      else if (k.slice(0, 2) === "on") e.addEventListener(k.slice(2), attrs[k]);
      else if (attrs[k] != null) e.setAttribute(k, attrs[k]);
    }
    kids.flat().forEach(k => { if (k != null && k !== false) e.append(k.nodeType ? k : String(k)); });
    return e;
  }
  const btn = (text, fn, cls) => el("button", { type: "button", class: "btn" + (cls ? " " + cls : ""), onclick: fn }, text);
  // 수업 글: **굵게** `코드` [링크](주소)
  function rich(t) {
    return String(t).split(/(\*\*[^*]+\*\*|`[^`]+`|\[[^\]]+\]\([^)]+\))/).filter(Boolean).map(s => {
      let m;
      if (/^\*\*/.test(s)) return el("b", null, s.slice(2, -2));
      if (s[0] === "`") return el("code", null, s.slice(1, -1));
      if ((m = /^\[([^\]]+)\]\(([^)]+)\)$/.exec(s))) return el("a", { href: m[2] }, m[1]);
      return s;
    });
  }

  /* ───────── 기계 ───────── */
  const machine = new M.Machine();
  const screen = window.HKScreen($("screen"));
  const set = Object.assign({ phos: "green", scan: true, glow: true, speed: "real" }, store.get("settings", {}));
  const touched = new Map();   // 바뀐 서랍 → 남은 표시 시간
  machine.onWrite = a => { if (touched.size < 4000) touched.set(a, 3); };
  let loadedStart = M.ORG, dirtyAll = true, lastFrame = 0, target = 0, slowAcc = 0, clickFrom = 0, cpuTick = 0;

  function applySettings() {
    $("crt").className = "crt " + set.phos + (set.scan ? " scan" : "") + (set.glow ? " glow" : "");
    $("tPhos").textContent = set.phos === "green" ? "초록 화면" : "호박 화면";
    $("tScan").classList.toggle("on", set.scan); $("tScan").setAttribute("aria-pressed", set.scan);
    $("tGlow").classList.toggle("on", set.glow); $("tGlow").setAttribute("aria-pressed", set.glow);
    $("tSound").classList.toggle("on", S.on); $("tSound").textContent = S.on ? "소리 켬" : "소리 끔";
    $("speed").value = set.speed;
    store.set("settings", set);
    dirtyAll = true;
  }
  $("tPhos").onclick = () => { set.phos = set.phos === "green" ? "amber" : "green"; applySettings(); };
  $("tScan").onclick = () => { set.scan = !set.scan; applySettings(); };
  $("tGlow").onclick = () => { set.glow = !set.glow; applySettings(); };
  $("tSound").onclick = () => { S.setOn(!S.on); applySettings(); };
  $("speed").onchange = () => { set.speed = $("speed").value; applySettings(); target = machine.cpu.cycles; };

  function status(text) { $("status").textContent = text; }
  const STOP_TEXT = {
    end: () => "끝 — RTS 로 모니터에 돌아왔어요.",
    brk: r => `$${h4(r.pc)} 의 BRK($00)에서 멈췄어요. 프로그램 끝에 RTS 가 있나요?`,
    jam: r => `$${h4(r.pc)} 의 $${h2(r.op)} 는 명령이 아니라서 멈췄어요.`,
    break: r => `멈춤점 $${h4(r.pc)} 에서 멈췄어요. 「한 걸음」 또는 모니터의 C(이어 하기).`,
    user: () => "멈췄어요."
  };
  let onStop = null;
  function stopped(r) {
    status(STOP_TEXT[r.why](r));
    $("foot").classList.remove("run");
    updateCpu(true);
    if (onStop) onStop(r);
  }
  function setRunning() { $("foot").classList.add("run"); }

  function start(addr, opt) {
    S.unlock();
    machine.go(addr);
    target = machine.cpu.cycles; clickFrom = machine.cpu.cycles; machine.clicks.length = 0;
    setRunning(); status(`실행 중 — $${h4(addr)} 부터. 화살표 · 빈칸 · 글자는 컴퓨터로 갑니다.`);
    if (document.activeElement && /TEXTAREA|INPUT|SELECT|BUTTON/.test(document.activeElement.tagName)) document.activeElement.blur();
    $("screen").focus({ preventScroll: true });
    if (!(opt && opt.noScroll) && window.innerWidth <= 900) $("crt").scrollIntoView({ block: "start", behavior: "smooth" });
  }
  /* 묶음을 싣고 실행 */
  function loadRun(built, opt) {
    machine.reset(); touched.clear();
    machine.load(built.segments); loadedStart = built.start; dirtyAll = true;
    start(built.start, opt);
  }
  function halt(why) { if (machine.running) { machine.stop({ why: why || "user" }); stopped(machine.stopped); } }
  function stepOne() {
    if (!machine.running) {
      if (!machine.stopped || machine.stopped.why === "end") machine.go(loadedStart);
      else machine.running = true;
    }
    const r = machine.step();
    if (r) stopped(r);
    else { machine.running = false; machine.stopped = { why: "break", pc: machine.cpu.pc }; status(`한 걸음 — 다음은 $${h4(machine.cpu.pc)} ${A.disasm(a => machine.mem[a], machine.cpu.pc).text}`); $("foot").classList.remove("run"); }
    updateCpu(true);
  }
  $("bRun").onclick = () => start(loadedStart);
  $("bStop").onclick = () => halt();
  $("bStep").onclick = () => { $("cpuBox").open = true; S.unlock(); stepOne(); };
  $("bReset").onclick = () => { machine.reset(); touched.clear(); dirtyAll = true; loadedStart = M.ORG; $("foot").classList.remove("run"); boot(); };

  function boot() {
    const msg = ["*** HAKWON HB-8 ***", "64K RAM  6502  40X24", "", "READY."];
    msg.forEach((s, y) => { for (let i = 0; i < s.length; i++) machine.mem[M.TEXT + y * 40 + i] = s.charCodeAt(i); });
    machine.dirty = true;
    status("켜졌어요. 수업을 고르거나 디스켓을 넣어 보세요.");
    updateCpu(true);
  }

  const MODE_NAME = ["글자 40×24", "색 그림 40×48", "흑백 그림 160×96", "색 그림 + 글자 4줄"];
  function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.min(50, now - (lastFrame || now)); lastFrame = now;
    if (machine.running) {
      let r = null;
      if (set.speed === "real") {
        target += dt * 1000;
        if (machine.cpu.cycles < target) r = machine.run(target - machine.cpu.cycles);
      } else {
        slowAcc += dt * (set.speed === "slow" ? 30 : 4) / 1000;
        while (slowAcc >= 1 && !r) { slowAcc--; r = machine.step(); if (!r && machine.breaks.has(machine.cpu.pc)) { machine.running = false; r = machine.stopped = { why: "break", pc: machine.cpu.pc }; } }
        target = machine.cpu.cycles;
      }
      if (machine.clicks.length) S.speaker(machine.clicks.splice(0), clickFrom, Math.max(machine.cpu.cycles, clickFrom + 1));
      clickFrom = machine.cpu.cycles;
      if (r) stopped(r);
    }
    if (machine.dirty || dirtyAll) {
      screen.draw(machine, set.phos); machine.dirty = false; dirtyAll = false;
      $("modeName").textContent = MODE_NAME[machine.mode];
    }
    if ($("cpuBox").open && machine.running && ++cpuTick >= (set.speed === "real" ? 10 : 2)) { cpuTick = 0; updateCpu(); }
  }

  /* ───────── 눈으로 보는 CPU ───────── */
  const prev = {};
  function updateCpu(force) {
    if (!$("cpuBox").open && !force) return;
    const c = machine.cpu, mem = machine.mem;
    const regs = [["A (손)", h2(c.a), c.a], ["X", h2(c.x), c.x], ["Y", h2(c.y), c.y], ["SP 스택", h2(c.sp), c.sp], ["PC 지금", h4(c.pc), null]];
    $("regs").replaceChildren(...regs.map(r => el("div", null, el("small", null, r[0]), "$" + r[1], r[2] == null ? null : el("small", null, String(r[2])))));
    const flags = [["N 음수", c.n], ["V 넘침", c.v], ["D 십진", c.d], ["I 끼어들기 막음", c.i], ["Z 0이다", c.z], ["C 받아올림", c.c]];
    $("flags").replaceChildren(...flags.map(f => el("span", { class: f[1] ? "on" : "" }, f[0] + " " + f[1])));
    const lines = []; let a = c.pc;
    if (c.pc === M.END) lines.push(el("span", { class: "cur" }, "▶ 프로그램이 끝나 모니터로 돌아왔어요."));
    else for (let i = 0; i < 5; i++) {
      const d = A.disasm(x => mem[x], a);
      lines.push(el("span", { class: i ? "" : "cur" }, (i ? "  " : "▶ ") + h4(a) + "  " + d.bytes.map(h2).join(" ").padEnd(9) + d.text + (i ? "\n" : "")));
      a = (a + d.len) & 0xffff;
    }
    $("now").replaceChildren(...lines);
    const st = []; for (let i = c.sp + 1; i <= 0xff && st.length < 12; i++) st.push(h2(mem[0x100 + i]));
    $("stack").textContent = "스택(위부터): " + (st.join(" ") || "비었음");
    let base = parseInt($("page").value, 16); if (!(base >= 0 && base <= 0xffff)) base = 0x200;
    base &= 0xfff8;
    const out = [];
    for (let row = 0; row < 8; row++) {
      const at = (base + row * 8) & 0xffff;
      out.push(h4(at) + ": ");
      for (let i = 0; i < 8; i++) {
        const x = (at + i) & 0xffff, t = touched.get(x);
        out.push(t ? el("b", null, h2(mem[x])) : h2(mem[x]), " ");
      }
      out.push("\n");
    }
    $("mem").replaceChildren(...out);
    touched.forEach((v, k) => { if (v <= 1) touched.delete(k); else touched.set(k, v - 1); });
  }
  $("page").addEventListener("input", () => updateCpu(true));
  $("cpuBox").addEventListener("toggle", () => updateCpu(true));

  /* ───────── 키보드 ───────── */
  const PADKEY = { ArrowUp: 1, ArrowDown: 2, ArrowLeft: 4, ArrowRight: 8, " ": 16 };
  const typing = t => t && (/TEXTAREA|SELECT/.test(t.tagName) || (t.tagName === "INPUT" && t.id !== "kbd"));
  document.addEventListener("keydown", e => {
    if (e.ctrlKey || e.metaKey || e.altKey || typing(e.target)) return;
    if (e.target.tagName === "BUTTON" && (e.key === " " || e.key === "Enter")) return;
    if (!machine.running) return;
    const bit = PADKEY[e.key];
    if (bit) machine.pad |= bit;
    if (e.target.id === "kbd" && e.key.length === 1) return;   // 글자는 input 이벤트에서
    let code = e.key.length === 1 ? e.key.toUpperCase().charCodeAt(0) : e.key === "Enter" ? 13 : e.key === "Backspace" ? 8 : e.key === "Escape" ? 27 : 0;
    if (code && code < 128) { machine.press(code); if (!e.repeat) S.key(); }
    if (bit || code === 13 || e.key.length === 1) e.preventDefault();
  });
  document.addEventListener("keyup", e => { const bit = PADKEY[e.key]; if (bit) machine.pad &= ~bit; });
  window.addEventListener("blur", () => { machine.pad = 0; });
  $("kbd").addEventListener("input", () => {
    const v = $("kbd").value; $("kbd").value = "";
    for (const ch of v.toUpperCase()) if (ch.charCodeAt(0) < 128) { machine.type(ch); S.key(); }
    machine.keyAt = 0;
  });
  $("kbd").addEventListener("keydown", e => { if (e.key === "Enter") { machine.press(13); S.key(); } });
  document.querySelectorAll("#pad [data-pad]").forEach(b => {
    const bit = +b.dataset.pad;
    const down = e => { e.preventDefault(); machine.pad |= bit; if (b.dataset.key) machine.press(+b.dataset.key); b.classList.add("down"); try { b.setPointerCapture(e.pointerId); } catch (x) {} S.unlock(); };
    const up = () => { machine.pad &= ~bit; b.classList.remove("down"); };
    b.addEventListener("pointerdown", down); b.addEventListener("pointerup", up); b.addEventListener("pointercancel", up); b.addEventListener("lostpointercapture", up);
    b.addEventListener("contextmenu", e => e.preventDefault());
  });
  "123456789".split("").forEach(d => $("nums").append(el("button", { type: "button", onclick: () => { machine.press(d.charCodeAt(0)); S.key(); } }, d)));

  /* ───────── 탭 ───────── */
  const tabs = document.querySelectorAll(".hk-tabs button");
  function showTab(name) {
    tabs.forEach(b => { const on = b.dataset.tab === name; b.classList.toggle("on", on); b.setAttribute("aria-selected", on); });
    ["lesson", "editor", "monitor", "disks", "bot"].forEach(n => { $("p-" + n).hidden = n !== name; });
    if (name === "disks") renderDisks();
  }
  tabs.forEach(b => { b.onclick = () => showTab(b.dataset.tab); });

  /* ───────── 편집기(옆에 16진 바이트) ───────── */
  function makeEditor(opt) {
    const ta = el("textarea", { spellcheck: "false", autocapitalize: "off", autocorrect: "off", wrap: "off", "aria-label": opt.label || "프로그램 편집기" });
    const lst = el("div", { class: "lst", "aria-label": "기계어 바이트" });
    const errs = el("div", { class: "hk-errs", "aria-live": "polite" });
    const box = el("div", null, el("div", { class: "hk-ed" + (opt.short ? " short" : "") }, ta, lst), errs);
    let lang = opt.lang || "asm", timer = 0, built = null;
    function refresh() {
      const src = ta.value;
      const lines = src.split("\n");
      errs.textContent = "";
      if (lang !== "asm") {
        built = L.build(src, lang);
        lst.replaceChildren(...lines.map((s, i) => el("div", { class: built.errors.some(e => e.line === i + 1 && src.trim()) ? "err" : "" }, " ")));
        if (src.trim() && built.errors.length) errs.textContent = built.errors[0].line + "번 줄: " + built.errors[0].msg;
      } else {
        built = M.assemble(src);
        const bad = new Map(built.errors.map(e => [e.line, e.msg]));
        lst.replaceChildren(...lines.map((s, i) => {
          if (bad.has(i + 1)) return el("div", { class: "err", title: bad.get(i + 1) }, "틀림");
          const r = built.lines[i];
          return el("div", { title: r ? "$" + h4(r.addr) : null }, r ? h4(r.addr) + " " + r.bytes.slice(0, 3).map(h2).join(" ") + (r.bytes.length > 3 ? "…" : "") : " ");
        }));
        if (built.errors.length) errs.textContent = built.errors.slice(0, 3).map(e => e.line + "번 줄: " + e.msg).join(" / ") + (built.errors.length > 3 ? ` 외 ${built.errors.length - 3}곳` : "");
      }
      lst.scrollTop = ta.scrollTop;
    }
    ta.addEventListener("input", () => { S.key(); clearTimeout(timer); timer = setTimeout(() => { refresh(); if (opt.onChange) opt.onChange(ta.value); }, 200); });
    ta.addEventListener("scroll", () => { lst.scrollTop = ta.scrollTop; });
    ta.addEventListener("keydown", e => {
      if (e.key !== "Tab" || e.shiftKey) return;
      e.preventDefault();
      const s = ta.selectionStart, col = s - ta.value.lastIndexOf("\n", s - 1) - 1, add = " ".repeat(8 - col % 8);
      ta.setRangeText(add, s, ta.selectionEnd, "end"); ta.dispatchEvent(new Event("input"));
    });
    return {
      box,
      get value() { return ta.value; },
      set(v, l) { if (l) lang = l; ta.value = v; ta.scrollTop = 0; refresh(); },
      get lang() { return lang; },
      /* 지금 글을 바로 어셈블해서 돌려줌(틀리면 null) */
      build() {
        refresh(); if (opt.onChange) opt.onChange(ta.value);
        const r = L.build(ta.value, lang);
        if (!r.ok) { errs.textContent = r.errors.slice(0, 3).map(e => e.line + "번 줄: " + e.msg).join(" / "); S.beep(false); return null; }
        return r;
      }
    };
  }
  const sizeText = r => r.segments.map(s => `$${h4(s.addr)}~$${h4(s.addr + s.bytes.length - 1)}`).join(", ") + ` · ${r.segments.reduce((n, s) => n + s.bytes.length, 0)}바이트`;

  /* 편집기 탭 */
  const editor = makeEditor({ onChange: v => store.set("edit", v) });
  const edName = el("span", { class: "hk-note" });
  const edInfo = el("div", { class: "hk-note", "aria-live": "polite" });
  function edBuild() { const r = editor.build(); if (r) edInfo.textContent = "어셈블 성공: " + sizeText(r); else edInfo.textContent = ""; return r; }
  $("p-editor").append(
    el("h2", null, "편집기"),
    el("p", { class: "hk-note" }, "라벨: · ORG · DB · ; 주석. 오른쪽 칸에 각 줄이 바뀐 16진 바이트가 보여요. ", el("a", { href: "book.html?f=hakwon%2F07-reference%2FREADME.md" }, "명령표 · 주소표")),
    edName, editor.box, edInfo,
    el("div", { class: "hk-row" },
      btn("어셈블", () => { S.unlock(); edBuild(); }),
      btn("어셈블하고 실행", () => { const r = edBuild(); if (r) loadRun(r); }),
      btn("싣기만", () => { const r = edBuild(); if (r) { machine.reset(); machine.load(r.segments); loadedStart = r.start; $("cpuBox").open = true; machine.cpu.pc = r.start; updateCpu(true); status(`실었어요. 「한 걸음」으로 $${h4(r.start)} 부터 따라가 보세요.`); } }),
      btn("디스켓에 저장", () => saveDisk(editor.value))
    )
  );
  function openInEditor(src, name) { editor.set(src, "asm"); store.set("edit", src); edName.textContent = name ? "연 것: " + name : ""; edInfo.textContent = ""; showTab("editor"); }

  /* ───────── 수업 ───────── */
  const progress = store.get("progress", {});
  const isDone = id => !!(progress[id] && progress[id].done);
  const stampCount = () => L.list.filter(x => isDone(x.id)).length;
  function bookLink(x) { return el("a", { class: "btn", href: "book.html?f=" + encodeURIComponent("hakwon/" + x.book + "/README.md") }, "교재 읽기"); }

  function renderLessonList() {
    const pane = $("p-lesson"); pane.replaceChildren();
    const n = stampCount();
    pane.append(el("h2", null, "수업"), el("p", { class: "hk-note" }, `도장 ${n} / ${L.list.length} — 과제를 통과하면 도장이 찍혀요. 차례대로 해도, 골라 해도 됩니다.`));
    const next = L.list.find(x => !isDone(x.id));
    if (next) pane.append(el("div", { class: "hk-row" }, btn((n ? "이어서: " : "처음부터: ") + next.id + " " + next.title, () => openLesson(next.id))));
    L.chapters.forEach((c, ci) => {
      const list = el("div", { class: "hk-list" });
      L.list.filter(x => x.ch === ci).forEach(x => list.append(el("button", { type: "button", class: isDone(x.id) ? "done" : "", onclick: () => openLesson(x.id) }, el("i", { "aria-hidden": "true" }, isDone(x.id) ? "印" : x.id.split("-")[1]), x.title)));
      pane.append(el("div", { class: "hk-chap" }, `${ci}. ${c[1]}`), list);
    });
  }

  function openLesson(id) {
    const x = L.get(id); if (!x) return renderLessonList();
    showTab("lesson");
    try { history.replaceState(history.state, "", "#lesson=" + id); } catch (e) {}
    const pane = $("p-lesson"), t = x.task, idx = L.list.indexOf(x);
    pane.replaceChildren();
    const p = progress[id] || (progress[id] = {});
    pane.append(
      el("div", { class: "hk-row" }, btn("‹ 목록", () => { renderLessonList(); try { history.replaceState(history.state, "", "#tab=lesson"); } catch (e) {} }), bookLink(x)),
      el("h2", null, `${x.id} ${x.title}` + (p.done ? " ✓" : "")),
      ...x.say.map(s => el("p", null, ...rich(s)))
    );
    if (x.ex) {
      pane.append(el("h3", null, "직접 쳐 보기"), el("pre", null, x.ex), el("div", { class: "hk-row" },
        btn("보기 실행", () => {
          const r = L.build(x.ex, x.exLang || "asm"); if (!r.ok) return;
          if (x.exLang === "mon") { machine.reset(); machine.load(r.segments); loadedStart = M.ORG; $("page").value = h4(r.segments[0].addr); $("cpuBox").open = true; updateCpu(true); status("서랍에 넣었어요. 화면이나 「메모리 보기」를 보세요."); if (window.innerWidth <= 900) $("crt").scrollIntoView({ behavior: "smooth" }); }
          else loadRun(r);
        }),
        x.exLang ? null : btn("편집기로 가져가기", () => openInEditor(x.ex, x.title + " 보기"))
      ));
    }
    if (x.disk) {
      const d = D.get(x.disk);
      pane.append(el("div", { class: "hk-row" }, btn(`「${d.name}」 해 보기`, () => { const r = M.assemble(d.src); loadRun(r); status(`「${d.name}」 — ${d.how}`); }), btn("코드 읽기 · 고치기", () => openInEditor(d.src, d.name))));
    }
    const result = el("div", { class: "hk-result", "aria-live": "polite" });
    pane.append(el("div", { class: "hk-goal" }, el("b", null, "과제 — "), ...rich(t.goal)));
    const passIt = () => {
      if (!p.done) { p.done = Date.now(); store.set("progress", progress); feat(id); }
      pane.querySelector("h2").textContent = `${x.id} ${x.title} ✓`;
    };
    const show = r => {
      result.className = "hk-result " + (r.ok ? "ok" : "no"); result.textContent = (r.ok ? "◎ " : "△ ") + r.msg; S.beep(r.ok);
      p.tries = (p.tries || 0) + 1; store.set("progress", progress);
      if (r.ok) passIt();
      if (r.ok) {
        const nx = L.list[idx + 1];
        if (nx && !result.nextSibling?.classList?.contains("hk-next")) result.after(el("div", { class: "hk-row hk-next" }, btn(`다음 수업: ${nx.id} ${nx.title}`, () => { openLesson(nx.id); $("p-lesson").scrollIntoView(); })));
      }
    };
    if (t.lang === "quiz") {
      const inputs = t.quiz.map(() => el("input", { autocomplete: "off", autocapitalize: "characters" }));
      pane.append(el("div", { class: "hk-quiz" }, t.quiz.map((q, i) => el("label", null, `${i + 1}. ${q[0]}`, inputs[i]))),
        el("div", { class: "hk-row" }, btn("채점", () => show(L.grade(x, inputs.map(e => e.value))))));
    } else {
      const ed = makeEditor({ short: true, lang: t.lang === "bot" ? "asm" : t.lang, label: "과제 답", onChange: v => store.set("draft." + id, v) });
      ed.set(store.get("draft." + id, t.starter || ""), t.lang === "bot" ? "asm" : t.lang);
      if (t.lang === "mon") pane.append(el("p", { class: "hk-note" }, "모니터 줄로 적어요: 주소: 바이트 바이트 …"));
      if (t.lang === "hex") pane.append(el("p", { class: "hk-note" }, "16진수만 띄어 적어요. $2000 부터 실립니다."));
      pane.append(ed.box);
      const row = el("div", { class: "hk-row" });
      row.append(btn("채점", () => {
        const built = ed.build(); if (!built) { result.textContent = ""; return; }
        if (t.lang !== "bot") return show(L.grade(x, ed.value));
        const job = L.botJob(x, built);
        result.className = "hk-result";
        (function tick() {
          if (!result.isConnected) return;
          const s = job.step(t.bot === "omok" ? 5 : 2000);
          result.textContent = `겨루는 중… ${s.done.toLocaleString()} / ${s.total.toLocaleString()}판`;
          if (!s.finished) return setTimeout(tick, 0);
          show(job.result());
        })();
      }));
      if (t.lang !== "bot") row.append(btn(t.lang === "mon" ? "서랍에 넣어 보기" : "실행해 보기", () => {
        const built = ed.build(); if (!built) return;
        const test = t.tests[0];
        machine.reset(); Object.keys(test.set || {}).forEach(a => [].concat(test.set[a]).forEach((v, i) => { machine.mem[+a + i] = v; }));
        machine.load(built.segments);
        if (t.lang === "mon") { $("page").value = h4(built.segments[0].addr); $("cpuBox").open = true; updateCpu(true); status("서랍에 넣었어요."); return; }
        loadedStart = built.start; dirtyAll = true; start(built.start);
        if (test.set) { $("page").value = "0200"; $("cpuBox").open = true; status("시험 값을 서랍에 넣고 실행했어요. 「메모리 보기」에서 결과를 확인하세요."); }
      }));
      else row.append(btn("봇 겨루기 화면", () => { botSource = ed.value; renderBot(t.bot); showTab("bot"); }));
      row.append(btn("힌트", () => { p.hint = Math.min(3, (p.hint || 0) + 1); store.set("progress", progress); drawHints(); }));
      row.append(btn("처음 코드로", () => { if (ed.value === (t.starter || "") || confirm("지금 쓴 답을 지우고 처음 코드로 돌릴까요?")) { ed.set(t.starter || ""); store.del("draft." + id); } }));
      pane.append(row);
      const hints = el("ol", { class: "hk-hints" });
      const drawHints = () => hints.replaceChildren(...t.hints.slice(0, p.hint || 0).map(h => el("li", null, ...rich(h))));
      drawHints(); pane.append(hints);
    }
    pane.append(result);
    if (idx > 0 || idx < L.list.length - 1) pane.append(el("div", { class: "hk-row" },
      idx > 0 ? btn("‹ 앞 수업", () => openLesson(L.list[idx - 1].id)) : null,
      idx < L.list.length - 1 ? btn("뒤 수업 ›", () => openLesson(L.list[idx + 1].id)) : null));
  }

  /* 놀이판 기록실의 업적 규약(bj:feat) */
  function feat(id) {
    const done = L.list.filter(x => isDone(x.id));
    try {
      window.dispatchEvent(new CustomEvent("bj:feat", { detail: { game: "hakwon", feat: "end", practice: false, lesson: id, stamps: done.length,
        games: done.filter(x => x.ch === 5).length, bots: done.filter(x => x.id === "6-2" || x.id === "6-3").length } }));
    } catch (e) {}
  }

  /* ───────── 모니터 ───────── */
  const log = el("div", { class: "hk-log", role: "log", "aria-live": "polite" });
  const cmd = el("input", { autocomplete: "off", autocapitalize: "characters", autocorrect: "off", spellcheck: "false", "aria-label": "모니터 명령" });
  const prompt = el("span", null, "*");
  let asmAt = null, dumpAt = 0x200, listAt = M.ORG;
  const history_ = []; let histI = 0;
  function say(t) { log.textContent += t + "\n"; if (log.textContent.length > 20000) log.textContent = log.textContent.slice(-15000); log.scrollTop = log.scrollHeight; }
  const HELP = [
    "─ 명령 도움말 (16진수, $ 는 안 써도 돼요) ─",
    "0200           서랍 들여다보기 ($0200 부터)",
    "0200.023F      그 범위 보기     (엔터만: 다음 쪽)",
    "0200: A9 41    서랍에 바이트 넣기",
    "2000L  또는 L 2000   역어셈블(바이트를 글자로)",
    "2000G  또는 G 2000   실행(G)",
    "2000S  또는 S        한 명령씩 실행",
    "C              멈춘 자리에서 이어 하기",
    "R              레지스터 보기",
    "B 2005         멈춤점 놓기/빼기 · B 목록 · BC 모두 빼기",
    "A 2000         미니 어셈블러(빈 줄이면 나감)",
    "CLS            이 기록 지우기 · ? 도움말"
  ].join("\n");
  function dump(from, to) {
    for (let a = from; a <= to; a += 8) {
      const n = Math.min(8, to - a + 1), bytes = [];
      for (let i = 0; i < n; i++) bytes.push(machine.mem[(a + i) & 0xffff]);
      say(h4(a & 0xffff) + ": " + bytes.map(h2).join(" ").padEnd(24) + " " + bytes.map(b => (b >= 32 && b < 127 ? String.fromCharCode(b) : ".")).join(""));
    }
    dumpAt = (to + 1) & 0xffff;
  }
  function list(from, n) {
    let a = from;
    for (let i = 0; i < n; i++) {
      const d = A.disasm(x => machine.mem[x], a);
      say(h4(a) + ": " + d.bytes.map(h2).join(" ").padEnd(10) + d.text);
      a = (a + d.len) & 0xffff;
    }
    listAt = a;
  }
  function regs() {
    const c = machine.cpu;
    say(`A=${h2(c.a)} X=${h2(c.x)} Y=${h2(c.y)} SP=${h2(c.sp)} PC=${h4(c.pc)}  NV-BDIZC=${c.getP(false).toString(2).padStart(8, "0")}`);
  }
  onStop = r => { if (r.why !== "user" && !$("p-monitor").hidden) { say(STOP_TEXT[r.why](r)); regs(); } };
  function run(line) {
    const s = line.trim(), u = s.toUpperCase();
    if (asmAt != null) {
      if (!s) { asmAt = null; prompt.textContent = "*"; say("어셈블러를 나왔어요."); return; }
      const r = M.assemble(s, asmAt);
      if (!r.ok) { say("  ✗ " + r.errors[0].msg); return; }
      if (!r.size) return;
      machine.load(r.segments);
      const d = r.segments[0];
      say(h4(d.addr) + ": " + d.bytes.map(h2).join(" ").padEnd(10) + s);
      asmAt = d.addr + d.bytes.length; prompt.textContent = h4(asmAt) + ">";
      return;
    }
    say("*" + s);
    let m;
    const addr = t => parseInt(t, 16) & 0xffff;
    if (!u) dump(dumpAt, dumpAt + 63);
    else if (u === "?" || u === "H" || u === "HELP") say(HELP);
    else if (u === "CLS") log.textContent = "";
    else if (u === "R") regs();
    else if (u === "C") { if (machine.stopped && machine.stopped.why === "break") { machine.running = true; target = machine.cpu.cycles; clickFrom = target; setRunning(); status("이어서 실행 중"); } else say("이어 할 것이 없어요."); }
    else if (u === "B") say(machine.breaks.size ? "멈춤점: " + [...machine.breaks].map(a => "$" + h4(a)).join(" ") : "멈춤점이 없어요.");
    else if (u === "BC") { machine.breaks.clear(); say("멈춤점을 모두 뺐어요."); }
    else if ((m = /^B\s+\$?([0-9A-F]{1,4})$/.exec(u))) { const a = addr(m[1]); if (machine.breaks.delete(a)) say("멈춤점 $" + h4(a) + " 를 뺐어요."); else { machine.breaks.add(a); say("멈춤점 $" + h4(a)); } }
    else if ((m = /^A\s+\$?([0-9A-F]{1,4})$/.exec(u))) { asmAt = addr(m[1]); prompt.textContent = h4(asmAt) + ">"; say("미니 어셈블러: 한 줄씩 명령을 넣으세요. 빈 줄이면 나갑니다."); }
    else if ((m = /^\$?([0-9A-F]{1,4})\s*:\s*(.*)$/.exec(u))) {
      const r = L.parseHex(m[1] + ": " + m[2], 0x200);
      if (r.error) say("  ✗ " + r.error.msg); else if (r.segments.length) { r.segments.forEach(g => g.bytes.forEach((b, i) => machine.write((g.addr + i) & 0xffff, b))); dump(addr(m[1]), addr(m[1]) + r.segments[0].bytes.length - 1); }
    }
    else if ((m = /^\$?([0-9A-F]{1,4})\s*\.\s*\$?([0-9A-F]{1,4})$/.exec(u))) { const a = addr(m[1]), b = addr(m[2]); dump(a, Math.min(Math.max(a, b), a + 511)); }
    else if ((m = /^(?:G\s*\$?([0-9A-F]{1,4})?|\$?([0-9A-F]{1,4})\s*G)$/.exec(u))) { const a = m[1] || m[2] ? addr(m[1] || m[2]) : loadedStart; loadedStart = a; start(a, { noScroll: true }); say("G " + h4(a)); }
    else if ((m = /^(?:L\s*\$?([0-9A-F]{1,4})?|\$?([0-9A-F]{1,4})\s*L)$/.exec(u))) list(m[1] || m[2] ? addr(m[1] || m[2]) : listAt, 16);
    else if ((m = /^(?:S\s*\$?([0-9A-F]{1,4})?|\$?([0-9A-F]{1,4})\s*S)$/.exec(u))) {
      if (m[1] || m[2]) { const a = addr(m[1] || m[2]); machine.go(a); loadedStart = a; machine.running = false; machine.stopped = { why: "break", pc: a }; }
      const at = machine.running || (machine.stopped && machine.stopped.why !== "end") ? machine.cpu.pc : loadedStart;
      const d = A.disasm(x => machine.mem[x], at);
      say(h4(at) + ": " + d.bytes.map(h2).join(" ").padEnd(10) + d.text);
      stepOne(); regs();
    }
    else if ((m = /^\$?([0-9A-F]{1,4})$/.exec(u))) dump(addr(m[1]), addr(m[1]) + 63);
    else say("모르는 명령이에요. ? 를 치면 도움말이 나와요.");
    machine.dirty = true;
    updateCpu(true);
  }
  function enter() { const v = cmd.value; cmd.value = ""; if (v.trim()) { history_.push(v); histI = history_.length; } run(v); S.key(); }
  cmd.addEventListener("keydown", e => {
    if (e.key === "Enter") { e.preventDefault(); enter(); }
    else if (e.key === "ArrowUp" && history_.length) { e.preventDefault(); histI = Math.max(0, histI - 1); cmd.value = history_[histI]; }
    else if (e.key === "ArrowDown" && history_.length) { e.preventDefault(); histI = Math.min(history_.length, histI + 1); cmd.value = history_[histI] || ""; }
  });
  $("p-monitor").append(el("h2", null, "기계어 모니터"), log, el("div", { class: "hk-cmd" }, prompt, cmd, btn("넣기", enter), btn("?", () => run("?"))));
  say("HB-8 모니터. ? 를 치면 도움말이 나옵니다.");

  /* ───────── 디스켓 ───────── */
  let disks = store.get("disks", []);
  const ioBox = el("textarea", { class: "io", "aria-label": "디스켓 내보내기 · 가져오기 글", placeholder: "내보내기를 누르면 여기에 글이 나와요. 다른 기기에서는 그 글을 붙여 넣고 「가져오기」." });
  function saveDisks() { if (!store.set("disks", disks)) alert("이 브라우저에 저장할 자리가 없어요."); }
  function saveDisk(src) {
    if (!src.trim()) return status("저장할 글이 없어요.");
    const first = (src.match(/^\s*;\s*(.+)$/m) || [])[1] || "내 프로그램";
    const name = window.prompt("디스켓 이름표에 뭐라고 적을까요?", first.slice(0, 30));
    if (!name) return;
    const old = disks.find(d => d.name === name);
    if (old && !confirm(`「${name}」 디스켓이 이미 있어요. 덮어쓸까요?`)) return;
    if (old) { old.src = src; old.t = Date.now(); } else disks.unshift({ name, src, t: Date.now() });
    saveDisks(); S.disk(); status(`「${name}」 디스켓에 저장했어요.`); renderDisks();
  }
  function importDisks() {
    try {
      const v = JSON.parse(ioBox.value);
      const list = (v.disks || []).filter(d => d && typeof d.name === "string" && typeof d.src === "string" && d.src.length < 60000);
      if (!list.length) throw 0;
      list.forEach(d => {
        let name = d.name.slice(0, 40);
        while (disks.some(x => x.name === name)) name += " (2)";
        disks.unshift({ name, src: d.src, t: Date.now() });
      });
      saveDisks(); renderDisks(); S.disk(); status(`디스켓 ${list.length}장을 가져왔어요.`);
    } catch (e) { status("가져올 수 없는 글이에요. 「내보내기」로 나온 글을 통째로 붙여 넣으세요."); alert("가져올 수 없는 글이에요."); }
  }
  function diskRow(name, note, buttons) { return el("div", { class: "hk-disk" }, el("span", { class: "ic", "aria-hidden": "true" }), el("div", { class: "t" }, el("b", null, name), el("small", null, note)), ...buttons); }
  function runDisk(name, src, how) {
    S.disk();
    const r = M.assemble(src);
    if (!r.ok || !r.size) { openInEditor(src, name); return status("어셈블이 안 돼서 편집기로 열었어요."); }
    loadRun(r); status(`「${name}」 — ${how || "실행 중"}`);
  }
  function renderDisks() {
    const pane = $("p-disks"); pane.replaceChildren(el("h2", null, "디스켓 상자"));
    pane.append(el("h3", null, "내 디스켓"));
    if (!disks.length) pane.append(el("p", { class: "hk-note" }, "아직 없어요. 편집기에서 「디스켓에 저장」을 눌러 보세요. (이 브라우저에만 남습니다)"));
    disks.forEach((d, i) => pane.append(diskRow(d.name, new Date(d.t).toLocaleDateString("ko-KR"), [
      btn("열기", () => { S.disk(); openInEditor(d.src, d.name); }), btn("실행", () => runDisk(d.name, d.src)),
      btn("버리기", () => { if (confirm(`「${d.name}」 디스켓을 지울까요? 되돌릴 수 없어요.`)) { disks.splice(i, 1); saveDisks(); renderDisks(); } })])));
    pane.append(el("div", { class: "hk-row" },
      btn("모두 내보내기", () => { ioBox.value = JSON.stringify({ hakwon: 1, disks: disks.map(d => ({ name: d.name, src: d.src })) }); ioBox.select(); status("글을 복사해 두세요."); }),
      btn("가져오기", importDisks)), ioBox);
    pane.append(el("h3", null, "게시판의 예제 디스켓"));
    let group = "";
    D.list.forEach(d => {
      if (d.group !== group) { group = d.group; pane.append(el("p", { class: "hk-note" }, group)); }
      pane.append(diskRow(d.name, d.desc + " · " + d.how, [
        btn("열기", () => { S.disk(); openInEditor(d.src, d.name); }),
        d.group === "내 봇" ? btn("겨루기", () => { botSource = d.src; renderBot(d.id === "om-bot" ? "omok" : "blackjack"); showTab("bot"); }) : btn("실행", () => runDisk(d.name, d.src, d.how))]));
    });
  }

  /* ───────── 봇 겨루기 ───────── */
  let botSource = null, botRun = 0;
  function renderBot(kind) {
    kind = kind === "omok" ? "omok" : "blackjack";
    botRun++;
    const pane = $("p-bot"); pane.replaceChildren();
    const isO = kind === "omok", exId = isO ? "om-bot" : "bj-bot";
    const lessonId = isO ? "6-3" : "6-2";
    const srcSel = el("select", { "aria-label": "겨룰 프로그램" });
    const sources = [];
    const addSrc = (name, src) => { if (src && src.trim()) { srcSel.append(el("option", { value: sources.length }, name)); sources.push({ name, src }); } };
    addSrc("방금 고른 프로그램", botSource);
    addSrc("수업 " + lessonId + " 에 쓴 답", store.get("draft." + lessonId, ""));
    addSrc("편집기의 글", store.get("edit", ""));
    disks.forEach(d => addSrc("디스켓: " + d.name, d.src));
    addSrc("게시판 예제 봇", D.get(exId).src);
    const opp = el("select", { "aria-label": "상대" }, isO ? Object.keys(B.OMOK).map(k => el("option", { value: k }, B.OMOK[k].name)) : null);
    const cnt = el("select", { "aria-label": "판 수" }, (isO ? [100, 1000, 3000] : [10000, 40000, 200000]).map(n => el("option", { value: n }, n.toLocaleString() + "판")));
    cnt.selectedIndex = 1;
    const bar = el("i"), out = el("div", { "aria-live": "polite" });
    let stop = false;
    function go() {
      const s = sources[+srcSel.value];
      const built = s && M.assemble(s.src);
      if (!built || !built.ok || !built.size) { out.replaceChildren(el("div", { class: "hk-errs" }, built && built.errors.length ? built.errors[0].line + "번 줄: " + built.errors[0].msg : "프로그램이 비었어요")); return; }
      const mine = ++botRun; stop = false;
      const total = +cnt.value, job = isO ? B.omok(built, { level: opp.value }) : B.blackjack(built);
      const t0 = Date.now();
      (function tick() {
        if (mine !== botRun) return;
        const end = performance.now() + 60;
        while (performance.now() < end && job.stats.n < total && !job.error) job.play(Math.min(isO ? 1 : 500, total - job.stats.n));
        const st = job.stats, done = st.n >= total || job.error || stop;
        bar.style.width = 100 * st.n / total + "%";
        show(job, s, total, done, Date.now() - t0);
        if (!done) setTimeout(tick, 0);
      })();
    }
    function show(job, s, total, done, ms) {
      const st = job.stats, parts = [];
      if (job.error) parts.push(el("div", { class: "hk-errs" }, "멈췄어요: " + job.error));
      parts.push(el("p", null, `${done ? "끝" : "겨루는 중"} — ${st.n.toLocaleString()} / ${total.toLocaleString()}판`));
      if (st.n) {
        const pc = n => (100 * n / st.n).toFixed(1) + "%";
        const row = (name, a, cls) => el("tr", { class: cls || "" }, el("td", null, name), a.map(v => el("td", null, v)));
        const table = el("table", { class: "hk-table" }, el("tr", null, ["누가", "이김", "짐", "비김", isO ? "승률" : "한 판 손익"].map(h => el("th", null, h))));
        table.append(row("내 봇", [pc(st.win), pc(st.lose), pc(st.push), isO ? pc(st.win) : (st.net / st.n).toFixed(4)], "me"));
        if (!isO && done) Object.keys(B.BJ_REF).forEach(k => { const r = B.reference(k, Math.min(st.n, 200000)), f = n => (100 * n / r.n).toFixed(1) + "%"; table.append(row(B.BJ_REF[k].name, [f(r.win), f(r.lose), f(r.push), (r.net / r.n).toFixed(4)])); });
        parts.push(table);
        if (isO && st.asks) parts.push(el("p", { class: "hk-note" }, `한 수에 평균 ${Math.round(st.cycles / st.asks).toLocaleString()} 클럭 — 진짜 1MHz 컴퓨터라면 ${(st.cycles / st.asks / 1e6).toFixed(2)}초`));
        if (isO && st.last) {
          const g = st.last, rows = [];
          for (let r = 0; r < 9; r++) rows.push(g.board.slice(r * 9, r * 9 + 9).map(v => v === 0 ? "·" : (v === 1) === g.meFirst ? "●" : "○").join(""));
          parts.push(el("p", null, `마지막 판: 내 봇 ${g.meFirst ? "●(먼저)" : "○(나중)"} — ${g.result > 0 ? "이김" : g.result < 0 ? "짐" : "비김"}`), el("div", { class: "hk-board" }, rows.join("\n")));
        }
        if (done && !job.error) {
          const lg = store.get("botlog", []);
          lg.unshift({ t: Date.now(), kind, name: s.name, opp: isO ? opp.value : "", n: st.n, win: st.win, lose: st.lose, net: isO ? null : +(st.net / st.n).toFixed(4) });
          store.set("botlog", lg.slice(0, 30));
          parts.push(el("p", { class: "hk-note" }, `${(ms / 1000).toFixed(1)}초 걸렸어요. 냥은 걸지 않고 기록만 남깁니다.`));
        }
      }
      out.replaceChildren(...parts);
    }
    pane.append(
      el("h2", null, "기계어로 두는 한 수"),
      el("div", { class: "hk-row" }, btn("블랙잭", () => renderBot("blackjack"), isO ? "" : "hk-tog on"), btn("9줄 오목", () => renderBot("omok"), isO ? "hk-tog on" : "")),
      el("p", null, ...rich(isO ? "판 `$0200`~`$0250` (0 빈 점 · 1 나 · 2 상대), `$0251` 상대의 마지막 수. 답 `$0280` 에 둘 자리 0~80, 그리고 `RTS`." :
        "`$0200` 내 합 · `$0201` 에이스를 11로 셈 · `$0202` 딜러 보이는 패 · `$0203` 장수. 답 `$0280`: 0 서기 · 1 받기, 그리고 `RTS`.")),
      el("p", { class: "hk-note" }, el("a", { href: "book.html?f=hakwon%2F06-bots%2FREADME.md" }, "규약 설명(교재)"), " · ",
        isO ? el("a", { href: "omok.html" }, "오목방") : el("a", { href: "nori_school.html#set=blackjack-2" }, "셈 교실의 블랙잭 셈"), " · ",
        el("button", { type: "button", class: "btn", onclick: () => openInEditor(D.get(exId).src, D.get(exId).name) }, "예제 봇 읽기")),
      el("div", { class: "hk-row" }, srcSel, isO ? opp : null, cnt, btn("겨루기", go), btn("그만", () => { stop = true; })),
      el("div", { class: "hk-bar" }, bar), out);
  }

  /* ───────── 처음 ───────── */
  applySettings();
  editor.set(store.get("edit", "; 내 첫 프로그램\n        JSR CLS\n        LDA #'A'\n        JSR PUTC\n        RTS\n"));
  renderLessonList();
  renderBot("blackjack");
  boot();
  function route() {
    const h = decodeURIComponent(location.hash.slice(1));
    let m;
    if ((m = /^lesson=(.+)$/.exec(h))) openLesson(m[1]);
    else if ((m = /^disk=(.+)$/.exec(h))) { const d = D.get(m[1]); if (d) openInEditor(d.src, d.name); else showTab("disks"); }
    else if ((m = /^bot=(.+)$/.exec(h))) { renderBot(m[1]); showTab("bot"); }
    else if ((m = /^tab=(.+)$/.exec(h)) && document.querySelector(`[data-tab="${m[1]}"]`)) showTab(m[1]);
    else showTab("lesson");
  }
  route();
  window.addEventListener("hashchange", route);
  requestAnimationFrame(frame);
  window.HKLab = { machine, run, openLesson };   // 확인용
})();
