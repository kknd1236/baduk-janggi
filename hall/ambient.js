/* 낮 · 밤, 바깥 소리(빗소리 · 풍경), 배경 음악 단추 — 한 막대에 함께
   - 시간: 낮 ↔ 밤(기본 낮, 2026-11-28). html[data-time] 과 data-theme 를 정한다 — data-theme="light" 이면 운영체제 다크 설정을 따르는 css 줄이 꺼진다.
   - 빗소리: 기본은 꺼짐. 켜 두면 이 브라우저에 기억했다가, 다음에 화면을 처음 누를 때 다시 켠다(브라우저가 저절로 소리 내는 것을 막으므로).
     소리는 모두 그 자리에서 만들어 낸다(파일 없음): 빗소리 = 거른 잡음 + 빗방울, 풍경 = 몇 개의 배음이 사그라지는 종소리.
   - 음악(2026-11-28): 엔진은 바깥 틀 shell.html 의 bgm.js(window.BGM) — 방을 옮겨도 끊기지 않는다. 이 막대는 ▶ · ■ · ⏭ 와 이름(누르면 곡 목록)만 그린다.
     바깥 틀 없이 방 하나만 열었으면(?noshell) bgm_data.js · bgm.js 를 이 방에 직접 불러 쓴다.
   - 막대는 오른쪽 아래. 장면 방(html.stage)에서는 오른쪽 위. 길게 읽는 쪽에서는 ♪ 단추 하나로 접혀 있다(누르면 펴짐). */
(function () {
  "use strict";
  const store = {
    get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : v; } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }
  };
  const root = document.documentElement;
  let timeBtn, soundBtn;

  // ── 낮 · 밤
  // 2026-11-28 사용자: 「기본은 밝은 모드로 시작해」 — 기본은 낮, 운영체제 다크 설정도 따르지 않는다. 밤은 단추로 골랐을 때만(기억함).
  // 예전에 「자동」이 저장된 브라우저도 한 번은 낮으로 시작한다(bj.time.v2).
  const MODES = ["day", "night"], NAME = { auto: "자동", day: "낮", night: "밤" };
  if (store.get("bj.time.v2", "") !== "1") { if (store.get("bj.time", "day") !== "night") store.set("bj.time", "day"); store.set("bj.time.v2", "1"); }
  let mode = store.get("bj.time", "day");
  if (!MODES.includes(mode)) mode = "day";
  const isNight = () => mode === "night" || (mode === "auto" && (h => h >= 18 || h < 6)(new Date().getHours()));
  function applyTime() {
    const n = isNight();
    root.dataset.time = n ? "night" : "day";
    root.dataset.theme = n ? "dark" : "light";
    if (timeBtn) {
      timeBtn.innerHTML = (n ? "☾" : "☀") + '<span class="amb-long"> ' + (n ? "밤" : "낮") + (mode === "auto" ? " · 자동" : "") + "</span>";
      timeBtn.setAttribute("aria-label", "낮과 밤: 지금 " + NAME[mode] + ". 눌러서 바꾸기");
    }
  }
  applyTime();
  setInterval(applyTime, 60000);

  // ── 빗소리
  let ctx, master, on = false, chimeT, dropT;
  function noiseBuffer(c) {
    const b = c.createBuffer(1, c.sampleRate * 2, c.sampleRate), d = b.getChannelData(0);
    let last = 0; for (let i = 0; i < d.length; i++) { const w = Math.random() * 2 - 1; last = (last + .02 * w) / 1.02; d[i] = last * 3.5 + w * .15; }
    return b;
  }
  function start() {
    ctx = ctx || new (window.AudioContext || window.webkitAudioContext)();
    if (ctx.state === "suspended") ctx.resume();
    master = ctx.createGain(); master.gain.value = 0; master.connect(ctx.destination);
    master.gain.linearRampToValueAtTime(.9, ctx.currentTime + 2);
    const src = ctx.createBufferSource(); src.buffer = noiseBuffer(ctx); src.loop = true;
    const lp = ctx.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 1400;
    const hp = ctx.createBiquadFilter(); hp.type = "highpass"; hp.frequency.value = 220;
    const g = ctx.createGain(); g.gain.value = .32;
    src.connect(hp).connect(lp).connect(g).connect(master); src.start();
    master._src = src;
    const drop = () => {
      if (!on) return;
      const t = ctx.currentTime, o = ctx.createOscillator(), dg = ctx.createGain();
      o.type = "sine"; o.frequency.setValueAtTime(900 + Math.random() * 1400, t); o.frequency.exponentialRampToValueAtTime(260, t + .05);
      dg.gain.setValueAtTime(.05 + Math.random() * .05, t); dg.gain.exponentialRampToValueAtTime(.0001, t + .07);
      o.connect(dg).connect(master); o.start(t); o.stop(t + .08);
      dropT = setTimeout(drop, 60 + Math.random() * 420);
    };
    drop();
    const chime = () => {
      if (!on) return;
      const t = ctx.currentTime, f = [1046, 1174, 1318, 1568][Math.floor(Math.random() * 4)];
      [[1, .22, 4.5], [2.76, .08, 2.2], [5.4, .04, 1.2]].forEach(([m, a, len]) => {
        const o = ctx.createOscillator(), cg = ctx.createGain();
        o.type = "sine"; o.frequency.value = f * m;
        cg.gain.setValueAtTime(0, t); cg.gain.linearRampToValueAtTime(a, t + .01); cg.gain.exponentialRampToValueAtTime(.0001, t + len);
        o.connect(cg).connect(master); o.start(t); o.stop(t + len);
      });
      chimeT = setTimeout(chime, 6000 + Math.random() * 9000);
    };
    chimeT = setTimeout(chime, 1500);
  }
  function stop() {
    clearTimeout(chimeT); clearTimeout(dropT);
    if (master) { const m = master; m.gain.linearRampToValueAtTime(0, ctx.currentTime + .6); setTimeout(() => { try { m._src.stop(); m.disconnect(); } catch (e) {} }, 700); master = null; }
  }
  const rainLabel = s => '☂<span class="amb-long"> ' + s + "</span>";
  function setSound(v) {
    on = v; store.set("bj.sound", v ? "1" : "0");
    try { v ? start() : stop(); } catch (e) { on = false; }
    if (soundBtn) { soundBtn.innerHTML = rainLabel(on ? "빗소리 끄기" : "빗소리"); soundBtn.setAttribute("aria-pressed", on); soundBtn.setAttribute("aria-label", on ? "빗소리 끄기" : "빗소리 켜기"); }
  }

  // ── 알림(음악 엔진도 이것을 쓴다)
  let toastEl, toastT;
  function toast(s) {
    if (!toastEl) return;
    toastEl.textContent = s; toastEl.classList.add("show");
    clearTimeout(toastT); toastT = setTimeout(() => toastEl.classList.remove("show"), 2800);
  }

  // ── 배경 음악 단추 · 곡 목록
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  let B = null, mLbl, mPP, mNx, list, unsub;
  function engine() { try { if (window.parent !== window && window.parent.BGM) return window.parent.BGM; } catch (e) {} return window.BGM || null; }
  function renderMusic() {
    if (!B || !mPP) return;
    const S = B.state, t = B.tape(), s = t.songs[S.ti];
    mLbl.innerHTML = '<i aria-hidden="true">♪</i><span class="amb-now">' + esc(S.playing && s ? s.title : t.name) + "</span>";
    mLbl.setAttribute("aria-label", "곡 목록 — " + t.name + (S.playing && s ? ", 지금 " + s.title : ""));
    mPP.textContent = S.playing ? "■" : B.blocked ? "▶ 이어 듣기" : "▶";
    mPP.setAttribute("aria-label", S.playing ? "음악 정지" : "음악 시작");
    mLbl.parentNode.classList.toggle("on", S.playing);
    mLbl.parentNode.classList.toggle("wait", B.blocked && !S.playing);
    if (list && list.classList.contains("show")) renderList();
  }
  function renderList() {
    const S = B.state, t = B.tape();
    const roomName = { baduk: "바둑방", janggi: "장기방", hall: "대청", videos: "영상실" }[B.room] || "이 방";
    list.innerHTML =
      `<h3>${esc(t.name)}<small>${esc(t.about)}</small></h3>` +
      `<div class="bgm-tapes">${B.tapes.map(x => `<button type="button" data-t="${x.key}" class="${x.key === S.tape ? "cur" : ""}">${esc(x.name)}</button>`).join("")}</div>` +
      `<p class="bgm-follow">${S.manual ? `고른 테이프를 틉니다 · <button type="button" data-a="follow">${roomName} 음악 따라가기</button>` : `${roomName}에 어울리는 테이프를 차례로 틉니다. 테이프를 고르면 그것만 틉니다.`}</p>` +
      `<ol>${t.songs.map((s, i) => `<li data-i="${i}" class="${S.playing && i === S.ti ? "cur" : ""}"><span class="no">${i + 1}</span><span class="tt"><b>${esc(s.title)}</b><span>${esc(s.note)} · ${esc(s.video.channel)}${s.video.len ? " · " + esc(s.video.len) : ""}</span></span><a href="https://www.youtube.com/watch?v=${s.video.id}" target="_blank" rel="noopener" title="${esc(s.video.title)}">유튜브 ↗</a></li>`).join("")}</ol>` +
      `<div class="bgm-foot"><button type="button" data-a="${S.playing ? "stop" : "play"}">${S.playing ? "■ 정지" : "▶ 시작"}</button><button type="button" data-a="close">닫기 ✕</button></div>` +
      `<p class="bgm-src">${esc(B.src)} 곡 목록은 tools/find_bgm.py 가 만듭니다(${esc(B.made || "")}).</p>`;
  }
  function showList(v) { if (!list) return; list.classList.toggle("show", v); if (v) renderList(); }
  function wireMusic(bar) {
    const g = document.createElement("div"); g.className = "amb-music"; g.setAttribute("data-bgm-ui", ""); g.setAttribute("role", "group"); g.setAttribute("aria-label", "배경 음악");
    mLbl = document.createElement("button"); mLbl.type = "button"; mLbl.className = "amb-lbl";
    mPP = document.createElement("button"); mPP.type = "button";
    mNx = document.createElement("button"); mNx.type = "button"; mNx.textContent = "⏭"; mNx.setAttribute("aria-label", "다음 곡");
    g.append(mLbl, mPP, mNx); bar.insertBefore(g, bar.firstChild);
    list = document.createElement("div"); list.className = "bgm-list"; list.setAttribute("role", "dialog"); list.setAttribute("aria-label", "배경 음악 곡 목록"); list.setAttribute("data-bgm-ui", "");
    document.body.appendChild(list);
    mPP.addEventListener("click", e => { e.stopPropagation(); B.toggle(); });
    mNx.addEventListener("click", e => { e.stopPropagation(); B.next(); });
    mLbl.addEventListener("click", e => { e.stopPropagation(); showList(!list.classList.contains("show")); });
    list.addEventListener("click", e => {
      e.stopPropagation();
      if (e.target.closest("a")) return;
      const t = e.target.closest("[data-t]"); if (t) { B.setTape(t.dataset.t); return; }
      const li = e.target.closest("li[data-i]"); if (li) { B.playAt(+li.dataset.i, B.state.tape); return; }
      const a = e.target.closest("[data-a]"); if (!a) return;
      ({ close: () => showList(false), play: () => B.play(), stop: () => B.stop(), follow: () => B.follow() })[a.dataset.a]();
    });
    document.addEventListener("click", e => { if (!e.target.closest("[data-bgm-ui]")) showList(false); });
    document.addEventListener("keydown", e => { if (e.key === "Escape") showList(false); });
    if (unsub) unsub();
    unsub = B.on(renderMusic, document);
    renderMusic();
  }
  function music(bar) {
    B = engine();
    if (B) { wireMusic(bar); return; }
    if (window.parent !== window) { try { if (window.parent.BJ_SHELL) return; } catch (e) {} }   // 바깥 틀이 아직 엔진을 만드는 중 — 아래 기다림이 붙인다
    // 바깥 틀 없이 방 하나만: 이 방에서 엔진을 직접 연다
    const load = (src, cb) => { const s = document.createElement("script"); s.src = src; s.onload = cb; document.head.appendChild(s); };
    load("bgm_data.js", () => load("bgm.js", () => { B = window.BGM; if (B) wireMusic(bar); }));
  }

  // ── 단추 막대
  function bar() {
    if (!document.querySelector('link[href$="stage.css"]')) {   // 음악 단추 · 곡 목록 모양(장면 방이 아닌 쪽에도)
      const l = document.createElement("link"); l.rel = "stylesheet"; l.href = "stage.css"; document.head.appendChild(l);
    }
    const b = document.createElement("div"); b.className = "ambient-bar";
    timeBtn = document.createElement("button"); timeBtn.type = "button";
    timeBtn.addEventListener("click", () => { mode = MODES[(MODES.indexOf(mode) + 1) % MODES.length]; store.set("bj.time", mode); applyTime(); });
    soundBtn = document.createElement("button"); soundBtn.type = "button"; soundBtn.innerHTML = rainLabel("빗소리"); soundBtn.setAttribute("aria-pressed", "false"); soundBtn.setAttribute("aria-label", "빗소리 켜기");
    soundBtn.addEventListener("click", () => setSound(!on));
    // 길게 읽는 쪽(장면 방 · 영상실이 아닌 쪽, 2026-11-28): 막대를 작은 ♪ 단추 하나로 접어 두어 그 쪽 단추 · 입력 칸을 가리지 않는다.
    // 누르면 펴지고, 펴진 막대의 › 나 바깥을 누르면 다시 접힌다. 장면 방 · 영상실에서는 이 단추가 안 보인다(stage.css).
    const fold = document.createElement("button"); fold.type = "button"; fold.className = "amb-fold";
    const setFold = v => { b.classList.toggle("folded", v); fold.textContent = v ? "♪" : "›"; fold.setAttribute("aria-expanded", String(!v)); fold.setAttribute("aria-label", v ? "낮밤 · 빗소리 · 음악 단추 펴기" : "단추 접기"); };
    fold.addEventListener("click", e => { e.stopPropagation(); setFold(!b.classList.contains("folded")); });
    document.addEventListener("click", e => { if (!e.target.closest(".ambient-bar, [data-bgm-ui]")) setFold(true); });
    setFold(true);
    b.append(timeBtn, soundBtn, fold); document.body.appendChild(b);
    toastEl = document.createElement("div"); toastEl.className = "amb-toast"; toastEl.setAttribute("role", "status"); document.body.appendChild(toastEl);
    applyTime();
    music(b);
    if (!B) { let n = 0; const t = setInterval(() => { const e = engine(); if (e || ++n > 40) { clearInterval(t); if (e && !B) { B = e; wireMusic(b); } } }, 250); }
    if (store.get("bj.sound", "0") === "1") {
      soundBtn.innerHTML = rainLabel("빗소리(누르면)");
      const resume = e => { if (e.target === soundBtn) return; document.removeEventListener("pointerdown", resume, true); document.removeEventListener("keydown", resume, true); if (!on) setSound(true); };
      document.addEventListener("pointerdown", resume, true); document.addEventListener("keydown", resume, true);
    }
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", bar); else bar();
  window.Ambient = { setSound, isNight, toast };
})();
