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

  // ── 공간 소리(2026-11-29 음악 콘셉트 — 음악이 주인공이 아니라 장소를 은근히 만드는 소리)
  //   빗소리(비 오는 날의 기원) · 실내(기원 · 사랑방의 낮은 방 울림과 가끔 풍경) · 바람과 새(정원 · 마당, 아주 약하게) · 물소리(강의 · 문제 풀이)
  //   「방에 맞게」를 고르면 방마다 어울리는 소리로: 대청 · 바둑방 · 장기방 = 실내, 정원 · 마당 = 바람과 새, 교재 · 수련장 = 물소리, 대국실 = 실내(더 작게).
  //   bj.sound = "0"(끔) | "auto" | "rain" | "room" | "garden" | "stream" | "waves" | "fire" (옛 "1" 은 빗소리). 음량 bj.amb.vol(0~10, 기본 6).
  //   첫 화면 스킨(skin.js)은 html[data-amb-skin] 에 그 풍경 소리를 적고 Ambient.refresh() — 「방에 맞게」면 그 소리(2026-12-04).
  //   대국실에서는 음악과 같은 「대국 중」 배율을 따른다(bgm.js focusMul) — 돌 놓는 소리와 겹치지 않게.
  const SOUNDS = { rain: "빗소리", room: "실내", garden: "바람 · 새", stream: "물소리", waves: "파도", fire: "화롯불" };
  const CYCLE = ["0", "auto", "rain", "room", "garden", "stream", "waves", "fire"];
  let ctx, master, on = false, kindNow = "", timers = [];
  let pick = store.get("bj.sound", "0"); if (pick === "1") pick = "rain"; if (!CYCLE.includes(pick)) pick = "0";
  let ambVol = +store.get("bj.amb.vol", "6"); if (!(ambVol >= 0 && ambVol <= 10)) ambVol = 6;
  const pageKind = () => {
    const p = location.pathname + location.search, k = root.dataset.bgm || "";
    if (k) return k;
    return /book\.html|sulyeon\.html/.test(p) ? "study" : /janggi/.test(p) ? "janggi" : "baduk";
  };
  const ROOM_SOUND = { hall: "room", baduk: "room", janggi: "room", play: "room", "baduk-garden": "garden", "janggi-yard": "garden", omok: "room", study: "stream", videos: "room", nori: "room", cardroom: "room", hwatu: "room" };
  const resolve = () => (pick === "auto" ? (SOUNDS[root.dataset.ambSkin] ? root.dataset.ambSkin : ROOM_SOUND[pageKind()] || "room") : pick);
  const inGamePage = () => /(^|\/)(play|janggi_play|omok_play)\.html/.test(location.pathname);
  function level() {
    const e = engine(), f = inGamePage() && e && e.focusMul ? Math.max(e.focusMul(), .3) : 1;   // 대국 중 「끄기」여도 공간 소리는 아주 작게 남김
    return ambVol / 10 * f * (inGamePage() ? .6 : 1);
  }
  function noiseBuffer(c, brown) {
    const b = c.createBuffer(1, c.sampleRate * 2, c.sampleRate), d = b.getChannelData(0);
    let last = 0; for (let i = 0; i < d.length; i++) { const w = Math.random() * 2 - 1; last = (last + .02 * w) / 1.02; d[i] = brown ? last * 3.5 : last * 3.5 + w * .15; }
    return b;
  }
  function noise(chain, gain, brown) {   // 잡음 → 거르개들 → 음량 → master
    const src = ctx.createBufferSource(); src.buffer = noiseBuffer(ctx, brown); src.loop = true;
    let n = src;
    chain.forEach(([type, f, q]) => { const b = ctx.createBiquadFilter(); b.type = type; b.frequency.value = f; if (q) b.Q.value = q; n = n.connect(b); });
    const g = ctx.createGain(); g.gain.value = gain; n.connect(g).connect(master); src.start();
    master._srcs.push(src); return g;
  }
  function lfo(param, rate, depth) {   // 느리게 오르내림(바람 · 물결)
    const o = ctx.createOscillator(), g = ctx.createGain(); o.frequency.value = rate; g.gain.value = depth; o.connect(g).connect(param); o.start(); master._srcs.push(o);
  }
  const later = (f, a, b) => { const t = setTimeout(() => { if (on) f(); }, a + Math.random() * (b - a)); timers.push(t); };
  function chime(vol) {   // 풍경
    const t = ctx.currentTime, f = [1046, 1174, 1318, 1568][Math.floor(Math.random() * 4)];
    [[1, .22, 4.5], [2.76, .08, 2.2], [5.4, .04, 1.2]].forEach(([m, a, len]) => {
      const o = ctx.createOscillator(), cg = ctx.createGain();
      o.type = "sine"; o.frequency.value = f * m;
      cg.gain.setValueAtTime(0, t); cg.gain.linearRampToValueAtTime(a * vol, t + .01); cg.gain.exponentialRampToValueAtTime(.0001, t + len);
      o.connect(cg).connect(master); o.start(t); o.stop(t + len);
    });
  }
  function blip(f0, f1, len, a, type) {
    const t = ctx.currentTime, o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type || "sine"; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + len * .8);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(a, t + .008); g.gain.exponentialRampToValueAtTime(.0001, t + len);
    o.connect(g).connect(master); o.start(t); o.stop(t + len + .02);
  }
  const LAYERS = {
    rain() {
      noise([["highpass", 220], ["lowpass", 1400]], .32);
      const drop = () => { blip(900 + Math.random() * 1400, 260, .07, .05 + Math.random() * .05); later(drop, 60, 480); }; drop();
      const ch = () => { chime(1); later(ch, 6000, 15000); }; later(ch, 1500, 1600);
    },
    room() {   // 낮은 방 울림 + 아주 가끔 풍경 · 마루
      noise([["lowpass", 260]], .10, true);
      const ch = () => { chime(.55); later(ch, 22000, 48000); }; later(ch, 8000, 16000);
      const creak = () => { blip(180 + Math.random() * 60, 120, .35, .012, "triangle"); later(creak, 30000, 70000); }; later(creak, 15000, 30000);
    },
    garden() {   // 바람(느리게 오르내림) + 먼 새소리, 둘 다 아주 약하게
      const w = noise([["bandpass", 420, .6], ["lowpass", 1200]], .13);
      lfo(w.gain, .06, .07);
      const bird = () => {
        const n = 2 + Math.floor(Math.random() * 4), base = 2600 + Math.random() * 1600;
        for (let i = 0; i < n; i++) setTimeout(() => { if (on) blip(base, base * (1.2 + Math.random() * .3), .09, .018); }, i * (110 + Math.random() * 60));
        later(bird, 5000, 14000);
      };
      later(bird, 2000, 4000);
    },
    stream() {   // 물소리: 거른 잡음의 잔물결 + 작은 방울
      const s = noise([["bandpass", 900, .5], ["lowpass", 2400]], .16);
      lfo(s.gain, .35, .04);
      const bub = () => { blip(380 + Math.random() * 420, 700 + Math.random() * 500, .06, .012); later(bub, 120, 900); }; bub();
    },
    waves() {   // 파도: 낮은 밀물 소리가 9초쯤마다 부풀고, 그 끝에 자갈 쓸리는 쉬 소리 + 아주 가끔 먼 갈매기
      const low = noise([["lowpass", 520]], .16, true);
      lfo(low.gain, .11, .13);
      const wash = noise([["bandpass", 1900, .7], ["lowpass", 3800]], .045);
      lfo(wash.gain, .11, .04);
      const gull = () => { const b = 1500 + Math.random() * 400; blip(b, b * .72, .32, .010, "triangle"); setTimeout(() => { if (on) blip(b * .95, b * .7, .28, .008, "triangle"); }, 260); later(gull, 20000, 45000); };
      later(gull, 9000, 18000);
    },
    fire() {   // 화롯불: 낮게 타는 소리 + 탁탁 튀는 소리
      noise([["lowpass", 320]], .12, true);
      const hiss = noise([["bandpass", 2600, .9]], .012); lfo(hiss.gain, .4, .008);
      const white = noiseBuffer(ctx, false);
      const pop = (big) => {
        const t = ctx.currentTime, src = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
        src.buffer = white; f.type = "highpass"; f.frequency.value = big ? 900 : 1800 + Math.random() * 2400;
        const a = big ? .10 : .025 + Math.random() * .04, len = big ? .05 : .012 + Math.random() * .02;
        g.gain.setValueAtTime(a, t); g.gain.exponentialRampToValueAtTime(.0001, t + len);
        src.connect(f).connect(g).connect(master); src.start(t, Math.random()); src.stop(t + len + .01);
      };
      const crackle = () => { const n = 1 + Math.floor(Math.random() * 4); for (let i = 0; i < n; i++) setTimeout(() => { if (on) pop(false); }, i * (25 + Math.random() * 70)); later(crackle, 150, 1400); }; crackle();
      const snap = () => { pop(true); later(snap, 4000, 12000); }; later(snap, 2000, 5000);
    }
  };
  function start(kind) {
    ctx = ctx || new (window.AudioContext || window.webkitAudioContext)();
    if (ctx.state === "suspended") ctx.resume();
    master = ctx.createGain(); master.gain.value = 0; master.connect(ctx.destination); master._srcs = [];
    master.gain.linearRampToValueAtTime(.9 * level(), ctx.currentTime + 2);
    kindNow = kind; LAYERS[kind]();
  }
  function stop() {
    timers.forEach(clearTimeout); timers = [];
    if (master) { const m = master; m.gain.linearRampToValueAtTime(0, ctx.currentTime + .6); setTimeout(() => { try { m._srcs.forEach(s => s.stop()); m.disconnect(); } catch (e) {} }, 700); master = null; }
  }
  function applyAmbVol() { if (master && ctx) try { master.gain.setTargetAtTime(.9 * level(), ctx.currentTime, .3); } catch (e) {} }
  const soundLabel = () => {
    const k = resolve(), name = pick === "0" ? "공간 소리" : (pick === "auto" ? "방에 맞게 · " : "") + SOUNDS[k];
    return (k === "rain" && pick !== "0" ? "☂" : "♒") + '<span class="amb-long"> ' + name + (pick !== "0" && !on ? "(누르면)" : "") + "</span>";
  };
  function setSound(v) {   // v: CYCLE 값 하나, 또는 true/false(옛 호출)
    pick = v === true ? "rain" : v === false ? "0" : v;
    store.set("bj.sound", pick);
    stop(); on = false;
    if (pick !== "0") { on = true; try { start(resolve()); } catch (e) { on = false; } }
    if (soundBtn) { soundBtn.innerHTML = soundLabel(); soundBtn.setAttribute("aria-pressed", on); soundBtn.setAttribute("aria-label", "공간 소리: " + (pick === "0" ? "끔" : SOUNDS[resolve()]) + ". 눌러서 바꾸기"); }
  }
  function setAmbVol(v) { ambVol = Math.max(0, Math.min(10, +v)); store.set("bj.amb.vol", String(ambVol)); applyAmbVol(); }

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
    const dragging = document.activeElement && document.activeElement.matches && document.activeElement.matches(".bgm-list input");   // 음량 막대를 미는 중엔 다시 그리지 않음
    if (list && list.classList.contains("show") && !dragging) renderList();
  }
  function renderList() {
    const S = B.state, t = B.tape();
    const roomName = { baduk: "기원(바둑방)", janggi: "사랑방(장기방)", hall: "대청", videos: "영상실", "baduk-garden": "정원", "janggi-yard": "마당 · 장터", omok: "오목방", play: "대국실", study: "서재 · 공부", nori: "놀이판", cardroom: "카드방", hwatu: "화투방" }[B.room] || "이 방";
    const vol = B.state.vol, fo = B.state.focus || "low";
    list.innerHTML =
      `<h3>${esc(t.name)}<small>${esc(t.about)}</small></h3>` +
      `<div class="bgm-tapes">${B.tapes.map(x => `<button type="button" data-t="${x.key}" class="${x.key === S.tape ? "cur" : ""}">${esc(x.name)}</button>`).join("")}</div>` +
      `<p class="bgm-follow">${S.manual ? `고른 테이프를 틉니다 · <button type="button" data-a="follow">${roomName} 음악 따라가기</button>` : `${roomName}에 어울리는 테이프를 차례로 틉니다. 테이프를 고르면 그것만 틉니다.`}</p>` +
      `<div class="bgm-mix">` +
        `<label>음악 <input type="range" min="0" max="10" step="1" value="${vol}" data-r="vol" aria-label="음악 음량"></label>` +
        `<label>공간 소리 <input type="range" min="0" max="10" step="1" value="${ambVol}" data-r="amb" aria-label="공간 소리 음량"></label>` +
        `<span class="bgm-focus" role="group" aria-label="대국 중 음악">대국 중 ${[["same", "그대로"], ["low", "줄이기"], ["off", "끄기"]].map(([k, t]) => `<button type="button" data-f="${k}" class="${fo === k ? "cur" : ""}" aria-pressed="${fo === k}">${t}</button>`).join("")}</span>` +
        `<span class="bgm-amb" role="group" aria-label="공간 소리">공간 소리 ${CYCLE.map(k => `<button type="button" data-s="${k}" class="${pick === k ? "cur" : ""}" aria-pressed="${pick === k}">${k === "0" ? "끔" : k === "auto" ? "방에 맞게" : SOUNDS[k]}</button>`).join("")}</span>` +
      `</div>` +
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
      if (e.target.closest("a") || e.target.closest("input")) return;
      const f = e.target.closest("[data-f]"); if (f) { B.setFocus(f.dataset.f); applyAmbVol(); return; }
      const sd = e.target.closest("[data-s]"); if (sd) { setSound(sd.dataset.s); renderList(); return; }
      const t = e.target.closest("[data-t]"); if (t) { B.setTape(t.dataset.t); return; }
      const li = e.target.closest("li[data-i]"); if (li) { B.playAt(+li.dataset.i, B.state.tape); return; }
      const a = e.target.closest("[data-a]"); if (!a) return;
      ({ close: () => showList(false), play: () => B.play(), stop: () => B.stop(), follow: () => B.follow() })[a.dataset.a]();
    });
    list.addEventListener("input", e => {   // 음량 막대: 음악은 엔진에, 공간 소리는 이 방에
      const r = e.target.closest("[data-r]"); if (!r) return;
      if (r.dataset.r === "vol") B.setVol(+r.value); else setAmbVol(r.value);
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
    soundBtn = document.createElement("button"); soundBtn.type = "button"; soundBtn.innerHTML = soundLabel(); soundBtn.setAttribute("aria-pressed", "false"); soundBtn.setAttribute("aria-label", "공간 소리 켜기");
    soundBtn.addEventListener("click", () => {   // 끔 → 방에 맞게 → 빗소리 → 실내 → 바람 · 새 → 물소리 → 끔
      const nx = CYCLE[(CYCLE.indexOf(pick) + 1) % CYCLE.length]; setSound(nx);
      toast(nx === "0" ? "공간 소리를 껐어요" : "공간 소리: " + (nx === "auto" ? "방에 맞게 — " : "") + SOUNDS[resolve()]);
    });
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
    if (pick !== "0") {   // 켜 두었던 공간 소리 — 브라우저가 저절로 소리 내는 것을 막으니 처음 누를 때 다시 켠다
      soundBtn.innerHTML = soundLabel();
      const resume = e => { if (e.target === soundBtn) return; document.removeEventListener("pointerdown", resume, true); document.removeEventListener("keydown", resume, true); if (!on) setSound(pick); };
      document.addEventListener("pointerdown", resume, true); document.addEventListener("keydown", resume, true);
    }
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", bar); else bar();
  // 「방에 맞게」인데 정할 소리가 바뀌었으면(첫 화면 스킨 · 계절을 바꿈, 대청으로 들어감) 그 소리로 갈아 끼운다
  function refresh() {
    if (soundBtn) soundBtn.innerHTML = soundLabel();
    if (on && pick === "auto" && resolve() !== kindNow) { stop(); try { start(resolve()); } catch (e) { on = false; } }
  }
  window.Ambient = { setSound, isNight, toast, refresh };
})();
