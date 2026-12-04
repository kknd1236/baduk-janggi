/* 입구 첫 화면 스킨(2026-12-04, 작업내역 12-03 「첫 화면 스킨 시안」)
   - 경쟁에 지친 사람이 쉬어 가는 곳 — 산속 정자 · 낚시터 · 대국장, 그리고 예전 한옥 앞마당(옛 기원).
   - 그림은 skins/*.webp(AI 그림, 원본은 app/assets/skins/). 그 위에 움직임(꽃잎 · 비 · 낙엽 · 눈 · 반딧불 · 물빛 · 먼지)과 찻잔 김을 얹는다.
   - 계절: 날짜로 저절로(3~5월 봄 · 6~8 여름 · 9~11 가을 · 12~2 겨울), 고르면 그 계절로 고정. 대국장은 한 장.
   - 저장: bj.skin = pavilion | fishing | prohall | hanok(기본 pavilion), bj.season = auto | spring | summer | autumn | winter.
   - 바둑판을 누르거나 Enter → 바둑판 쪽으로 다가가며 대청으로(opts.enter).
   - Skin.mount(entry, { enter }) — 그림 스킨이면 true, 한옥이면 false(그때는 index 가 Scene 앞마당을 그린다). 고르는 칸은 어느 쪽이든 붙인다. */
(function () {
  "use strict";
  const store = {
    get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : v; } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }
  };
  const SEASONS = ["spring", "summer", "autumn", "winter"];
  const SNAME = { auto: "자동", spring: "봄", summer: "여름", autumn: "가을", winter: "겨울" };
  const PLACES = [
    { id: "pavilion", name: "산속 정자", sub: "산속 정자에서 쉬어 가는 한 판" },
    { id: "fishing", name: "낚시터", sub: "찌를 드리우고, 느긋하게 한 판" },
    { id: "prohall", name: "대국장", sub: "조용한 대국실, 마음을 고르는 한 판" },
    { id: "hanok", name: "옛 기원", sub: "" }
  ];
  // 그림마다 바둑판 자리 [왼 · 위 · 오른 · 아래](%) · 찻잔 김 자리 [x, y](%) · 움직임 · 물빛 자리
  const ART = {
    pavilion: {
      spring: { board: [37, 71, 63, 89], cup: [65, 85], fx: "petals", snd: "garden" },
      summer: { board: [38, 67, 62, 84], cup: [39, 84], fx: "rain", snd: "rain" },
      autumn: { board: [39, 65, 61, 83], cup: [64, 78], fx: "leaves", snd: "garden" },
      winter: { board: [38, 73, 62, 90], cup: [64, 87], fx: "snow", snd: "garden" }
    },
    fishing: {
      spring: { board: [35, 70, 64, 90], cup: [61, 85], fx: "glint", water: [10, 33, 95, 55], snd: "waves" },
      summer: { board: [38, 66, 62, 84], cup: [35, 84], fx: "fireflies", snd: "waves" },
      autumn: { board: [35, 69, 62, 90], cup: [30, 84], fx: "glint+leaves", water: [52, 33, 72, 60], snd: "waves" },
      winter: { board: [34, 72, 57, 89], cup: [44, 89], fx: "snow-light", snd: "fire" }
    },
    prohall: { any: { board: [32, 57, 63, 83], cup: [66, 84], fx: "dust", snd: "room" } }
  };

  const autoSeason = () => { const m = new Date().getMonth() + 1; return m >= 3 && m <= 5 ? "spring" : m <= 8 && m >= 6 ? "summer" : m >= 9 && m <= 11 ? "autumn" : "winter"; };
  // 움직임: 이 칸에서 끄고 켠다(bj.motion, 기본 켜기). 윈도 「애니메이션 효과」가 꺼진 PC 는 웹뷰가 「움직임 줄이기」로 알려
  // 앱(타우리)에서 눈 · 꽃잎이 아예 안 보였다(2026-12-05) — 그래서 운영체제 설정을 따르지 않고 여기서 고르게 한다.
  let motion = store.get("bj.motion", "on") === "off" ? "off" : "on";
  const reduce = () => motion === "off";
  let place = store.get("bj.skin", "pavilion"); if (!PLACES.some(p => p.id === place)) place = "pavilion";
  let seasonPick = store.get("bj.season", "auto"); if (seasonPick !== "auto" && !SEASONS.includes(seasonPick)) seasonPick = "auto";
  const season = () => seasonPick === "auto" ? autoSeason() : seasonPick;

  let root, art, kb, img, hot, steam, canvas, fxStop = null, opts = {}, entering = false;

  function art4(p, s) { return p === "prohall" ? ART.prohall.any : ART[p][s]; }
  function src(p, s) { return "skins/" + (p === "prohall" ? "prohall" : p + "_" + s) + ".webp"; }

  function build(entry) {
    root = document.createElement("div"); root.className = "skin";
    root.innerHTML =
      '<div class="skin-art"><div class="skin-kb">' +
        '<img class="skin-img" alt="" draggable="false">' +
        '<div class="skin-haze" aria-hidden="true"><i></i><i></i><i></i></div>' +
        '<div class="skin-rays" aria-hidden="true"><i></i><i></i><i></i></div>' +
        '<canvas class="skin-fx" aria-hidden="true"></canvas>' +
        '<span class="skin-steam" aria-hidden="true"><i></i><i></i><i></i></span>' +
        '<button type="button" class="skin-hot hot" data-go="enter" aria-label="바둑판 앞에 앉아 대청으로 들어가기"><span class="hl"></span></button>' +
      '</div></div>' +
      '<div class="skin-shade" aria-hidden="true"></div>' +
      '<header class="skin-title"><b>바둑왕 · 장기왕</b><small></small></header>';
    entry.insertBefore(root, entry.firstChild);
    art = root.querySelector(".skin-art"); kb = root.querySelector(".skin-kb"); img = root.querySelector(".skin-img");
    hot = root.querySelector(".skin-hot"); steam = root.querySelector(".skin-steam"); canvas = root.querySelector(".skin-fx");
    hot.addEventListener("click", go);
    img.addEventListener("load", () => { root.classList.add("ready"); sizeCanvas(); });
    window.addEventListener("resize", sizeCanvas);
    document.addEventListener("visibilitychange", () => { if (fxStop && fxStop.pause) fxStop.pause(document.hidden); });
    parallax();
  }

  // 시차: 마우스(휴대폰은 기울기)를 따라 그림은 조금, 날리는 것들은 더 많이 움직여 깊이가 생긴다
  function parallax() {
    let tx = 0, ty = 0, x = 0, y = 0, raf = 0;
    const aim = (nx, ny) => { tx = Math.max(-1, Math.min(1, nx)); ty = Math.max(-1, Math.min(1, ny)); if (!raf) raf = requestAnimationFrame(step); };
    function step() {
      raf = 0;
      if (reduce() || entering) { x = y = 0; } else { x += (tx - x) * .06; y += (ty - y) * .06; }
      kb.style.translate = (-x * .9).toFixed(3) + "% " + (-y * .7).toFixed(3) + "%";
      canvas.style.translate = (-x * 1.1).toFixed(3) + "% " + (-y * .8).toFixed(3) + "%";
      if (Math.abs(tx - x) > .002 || Math.abs(ty - y) > .002) raf = requestAnimationFrame(step);
    }
    root.addEventListener("pointermove", e => { if (e.pointerType === "mouse") aim(e.clientX / innerWidth * 2 - 1, e.clientY / innerHeight * 2 - 1); });
    root.addEventListener("pointerleave", () => aim(0, 0));
    window.addEventListener("deviceorientation", e => { if (e.gamma != null) aim(e.gamma / 25, (e.beta - 45) / 30); });
  }

  function render() {
    const s = season(), a = art4(place, s), p = PLACES.find(x => x.id === place);
    root.dataset.place = place; root.dataset.season = s;
    root.classList.remove("ready"); root.classList.toggle("still", reduce());
    img.src = src(place, s);
    const [l, t, r, b] = a.board;
    Object.assign(hot.style, { left: l + "%", top: t + "%", width: (r - l) + "%", height: (b - t) + "%" });
    art.style.transformOrigin = ((l + r) / 2) + "% " + ((t + b) / 2) + "%";
    root.parentNode.style.setProperty("--skin-board-top", t);   // 세로 화면에서 안내 띠를 바둑판 위에 두려고(skin.css)
    Object.assign(steam.style, { left: a.cup[0] + "%", top: a.cup[1] + "%" });
    root.querySelector(".skin-title small").textContent = p.sub;
    const hint = document.querySelector(".entry .knock-hint"); if (hint) hint.textContent = "바둑판을 누르면 들어갑니다 · Enter";
    startFx(a);
    setAmb(a.snd);
  }
  // 공간 소리(ambient.js)가 「방에 맞게」면 이 풍경 소리 — 정자 바람 · 새(여름은 비), 낚시터 파도(겨울은 화롯불), 대국장 실내
  function setAmb(k) {
    const r = document.documentElement;
    if (k) r.dataset.ambSkin = k; else delete r.dataset.ambSkin;
    try { if (window.Ambient && Ambient.refresh) Ambient.refresh(); } catch (e) {}
  }

  function go() {
    if (entering) return; entering = true;
    hot.classList.add("opening");
    if (reduce()) { setAmb(null); opts.enter && opts.enter(); return; }
    root.classList.add("entering");
    setTimeout(() => { setAmb(null); opts.enter && opts.enter(); }, 850);
  }

  // ── 고르는 칸(왼쪽 아래): 「풍경 · 계절」 단추를 누르면 펼쳐진다
  function chooser(entry) {
    const box = document.createElement("div"); box.className = "skin-pick";
    box.innerHTML = '<button type="button" class="skin-pick-btn" aria-expanded="false"></button><div class="skin-pick-panel" hidden>' +
      '<p>장소</p><div class="skin-row" data-k="place"></div><p class="skin-srow">계절</p><div class="skin-row skin-srow" data-k="season"></div>' +
      '<p class="skin-mrow">움직임(눈 · 꽃잎 · 빛)</p><div class="skin-row skin-mrow" data-k="motion"></div></div>';
    entry.appendChild(box);
    const btn = box.querySelector(".skin-pick-btn"), panel = box.querySelector(".skin-pick-panel");
    const label = () => { const p = PLACES.find(x => x.id === place).name; btn.textContent = "풍경 · " + p + (place === "hanok" || place === "prohall" ? "" : " · " + SNAME[season()] + (seasonPick === "auto" ? "(자동)" : "")); };
    const chips = () => {
      const pr = box.querySelector('[data-k="place"]'), sr = box.querySelector('[data-k="season"]');
      pr.innerHTML = PLACES.map(p => `<button type="button" data-v="${p.id}" aria-pressed="${p.id === place}">${p.name}</button>`).join("");
      sr.innerHTML = ["auto"].concat(SEASONS).map(s => `<button type="button" data-v="${s}" aria-pressed="${s === seasonPick}">${s === "auto" ? "자동(" + SNAME[autoSeason()] + ")" : SNAME[s]}</button>`).join("");
      box.querySelector('[data-k="motion"]').innerHTML = [["on", "켜기"], ["off", "끄기"]].map(([v, n]) => `<button type="button" data-v="${v}" aria-pressed="${v === motion}">${n}</button>`).join("");
      box.querySelectorAll(".skin-srow").forEach(e => e.hidden = place === "hanok" || place === "prohall");
      box.querySelectorAll(".skin-mrow").forEach(e => e.hidden = place === "hanok");
      label();
    };
    btn.addEventListener("click", e => { e.stopPropagation(); const open = panel.hidden; panel.hidden = !open; btn.setAttribute("aria-expanded", open); });
    box.addEventListener("click", e => {
      const b = e.target.closest(".skin-row button"); if (!b) return;
      e.stopPropagation();
      const k = b.parentElement.dataset.k, v = b.dataset.v, was = place;
      if (k === "place") { place = v; store.set("bj.skin", v); }
      else if (k === "motion") { motion = v; store.set("bj.motion", v); }
      else { seasonPick = v; store.set("bj.season", v); }
      if ((was === "hanok") !== (place === "hanok")) { location.reload(); return; }   // 한옥 ↔ 그림은 새로 그린다
      chips(); if (place !== "hanok") render();
    });
    chips();
  }

  // ── 움직임(캔버스, 그림 좌표 = 그림 크기 %)
  function sizeCanvas() {
    if (!canvas) return;
    const r = kb.getBoundingClientRect(), d = Math.min(window.devicePixelRatio || 1, 1.5);
    canvas.width = Math.round(r.width * d); canvas.height = Math.round(r.height * d);
  }
  function startFx(a) {
    if (fxStop) fxStop(); fxStop = null;
    const ctx = canvas.getContext("2d"); ctx.clearRect(0, 0, canvas.width, canvas.height);
    if (reduce()) return;
    const kinds = a.fx.split("+"), P = [];
    const R = Math.random, W = () => canvas.width, H = () => canvas.height;
    // z = 깊이(멀리 .5 ~ 가까이 2.4) — 가까운 것은 크고 빠르고 흐릿하다
    const Z = near => near ? 1.7 + R() * .7 : .5 + R() * .9;
    const add = (n, f, near) => { for (let i = 0; i < n; i++) P.push(f(true, near)); };
    const mk = {
      petals: (first, near) => { const z = Z(near); return { k: "petal", z, x: R(), y: first ? R() : -.05, vx: (.0005 + R() * .0007) * z, vy: (.0007 + R() * .0007) * z, r: (.003 + R() * .003) * z, a: R() * 6, va: (R() - .5) * .07, ph: R() * 6, c: R() < .5 ? "#f7d3dc" : "#efb7c6", near }; },
      leaves: (first, near) => { const z = Z(near); return { k: "leaf", z, x: R(), y: first ? R() : -.05, vx: (R() - .3) * .001 * z, vy: (.0009 + R() * .0008) * z, r: (.005 + R() * .004) * z, a: R() * 6, va: (R() - .5) * .06, ph: R() * 6, c: ["#b8321f", "#d0541c", "#e08a2a", "#9c2a1c"][Math.floor(R() * 4)], near }; },
      snow: (first, near) => { const z = Z(near); return { k: "snow", z, x: R(), y: first ? R() : -.03, vx: (R() - .5) * .0003 * z, vy: (.0006 + R() * .0008) * z, r: (.0011 + R() * .0018) * z, ph: R() * 6, o: near ? .35 + R() * .3 : .5 + R() * .45, near }; },
      rain: (first, near) => { const z = Z(near); return { k: "rain", z, x: R(), y: first ? R() * .9 : -.03, vx: -.0006, vy: (.010 + R() * .007) * z, r: (.012 + R() * .016) * z, o: near ? .1 + R() * .1 : .1 + R() * .16, near }; },
      fly: () => ({ k: "fly", x: R(), y: .35 + R() * .5, vx: (R() - .5) * .0006, vy: (R() - .5) * .0004, r: .0025 + R() * .002, ph: R() * 6, sp: .02 + R() * .04 }),
      glint: () => { const w = a.water || [10, 35, 90, 55]; return { k: "glint", x: (w[0] + R() * (w[2] - w[0])) / 100, y: (w[1] + R() * (w[3] - w[1])) / 100, r: .003 + R() * .004, t: R() * 120, life: 60 + R() * 90 }; },
      dust: () => ({ k: "dust", x: R() * .75, y: .15 + R() * .7, vx: (R() - .5) * .00015, vy: -(.00005 + R() * .00015), r: .0012 + R() * .0018, ph: R() * 6 })
    };
    const respawn = p => mk[p.k === "petal" ? "petals" : p.k === "leaf" ? "leaves" : p.k](false, p.near);
    kinds.forEach(k => {
      if (k === "petals") { add(22, mk.petals); add(5, mk.petals, true); }
      else if (k === "leaves") { const n = a.fx.includes("glint") ? 6 : 14; add(n, mk.leaves); add(Math.ceil(n / 4), mk.leaves, true); }
      else if (k === "snow") { add(170, mk.snow); add(16, mk.snow, true); }
      else if (k === "snow-light") { add(70, mk.snow); add(8, mk.snow, true); }
      else if (k === "rain") { add(80, mk.rain); add(10, mk.rain, true); }
      else if (k === "fireflies") add(30, mk.fly);
      else if (k === "glint") add(44, mk.glint);
      else if (k === "dust") add(80, mk.dust);
    });
    P.sort((p, q) => (p.z || 1) - (q.z || 1));   // 먼 것부터 그린다
    // 바람: 몇 초마다 세기가 바뀌고 가끔 돌풍이 분다
    let wind = 0, windTo = 0, windT = 0;
    // 새 떼(바깥 낮 풍경만): 20~40초마다 하늘을 건너간다
    const birdsOK = a.fx !== "fireflies" && a.fx !== "dust" && a.fx !== "rain";
    let birds = null, birdT = 300 + R() * 600;
    const flock = () => { const dir = R() < .5 ? 1 : -1, n = 3 + Math.floor(R() * 4), y = .08 + R() * .2, sp = (.0009 + R() * .0006) * dir;
      return Array.from({ length: n }, (_, i) => ({ x: dir > 0 ? -.05 - i * .025 - R() * .02 : 1.05 + i * .025 + R() * .02, y: y + (i % 2 ? 1 : -1) * i * .012 + R() * .01, vx: sp, ph: R() * 6, s: .8 + R() * .4 })); };
    let raf = 0, paused = false, t = 0;
    const leaf = (x, y, r, ang, c) => {
      ctx.save(); ctx.translate(x, y); ctx.rotate(ang); ctx.fillStyle = c; ctx.beginPath();
      for (let i = 0; i < 5; i++) { const q = i / 5 * Math.PI * 2 - Math.PI / 2; ctx.lineTo(Math.cos(q) * r, Math.sin(q) * r); const q2 = q + Math.PI / 5; ctx.lineTo(Math.cos(q2) * r * .45, Math.sin(q2) * r * .45); }
      ctx.closePath(); ctx.fill(); ctx.restore();
    };
    function frame() {
      if (!canvas.isConnected) { cancelAnimationFrame(raf); return; }
      if (paused) { raf = requestAnimationFrame(frame); return; }
      t++;
      if (--windT <= 0) { windTo = (R() - .45) * .0016 * (R() < .25 ? 2.6 : 1); windT = 240 + R() * 420; }
      wind += (windTo - wind) * .01;
      const w = W(), h = H(), s = Math.min(w, h * 16 / 9);
      ctx.clearRect(0, 0, w, h);
      for (let i = 0; i < P.length; i++) {
        const p = P[i];
        if (p.k === "glint") {
          p.t++; if (p.t > p.life) { P[i] = mk.glint(); continue; }
          const o = Math.sin(p.t / p.life * Math.PI); const x = p.x * w, y = p.y * h, r = p.r * s * o;
          ctx.globalAlpha = .85 * o; ctx.fillStyle = "#fff6d8";
          ctx.beginPath(); ctx.moveTo(x - r * 2, y); ctx.lineTo(x, y - r * .4); ctx.lineTo(x + r * 2, y); ctx.lineTo(x, y + r * .4); ctx.closePath(); ctx.fill();
          continue;
        }
        if (p.k === "fly") {
          p.ph += p.sp; p.x += p.vx + Math.sin(p.ph * .7) * .0003; p.y += p.vy + Math.cos(p.ph * .5) * .0002;
          if (p.x < 0 || p.x > 1 || p.y < .3 || p.y > .95) P[i] = mk.fly();
          const o = .35 + .65 * Math.max(0, Math.sin(p.ph)); const x = p.x * w, y = p.y * h, r = p.r * s;
          const g = ctx.createRadialGradient(x, y, 0, x, y, r * 4); g.addColorStop(0, "rgba(220,255,150," + o + ")"); g.addColorStop(1, "rgba(220,255,150,0)");
          ctx.globalAlpha = 1; ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r * 4, 0, 7); ctx.fill();
          continue;
        }
        if (p.k === "dust") {
          p.ph += .02; p.x += p.vx + Math.sin(p.ph) * .00008 + wind * .04; p.y += p.vy;
          if (p.y < .1) P[i] = Object.assign(mk.dust(), { y: .85 });
          ctx.globalAlpha = .25 + .35 * (Math.sin(p.ph * 1.3) * .5 + .5); ctx.fillStyle = "#ffe6b0";
          ctx.beginPath(); ctx.arc(p.x * w, p.y * h, p.r * s, 0, 7); ctx.fill();
          continue;
        }
        const z = p.z || 1;
        p.x += p.vx + wind * z * (p.k === "rain" ? .6 : 1) + (p.ph != null ? Math.sin(t * .02 + p.ph) * .0004 * z : 0); p.y += p.vy;
        if (p.y > 1.06 || p.x < -.08 || p.x > 1.08) { P[i] = respawn(p); if (P[i].x > .5 === wind < 0 && Math.abs(wind) > .0006) P[i].x = wind > 0 ? -.04 : 1.04, P[i].y = R() * .8; continue; }
        const x = p.x * w, y = p.y * h;
        if (p.k === "snow") {
          const r = p.r * s;
          if (p.near) { const g = ctx.createRadialGradient(x, y, 0, x, y, r * 1.6); g.addColorStop(0, "rgba(255,255,255," + p.o + ")"); g.addColorStop(1, "rgba(255,255,255,0)"); ctx.globalAlpha = 1; ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r * 1.6, 0, 7); ctx.fill(); }
          else { ctx.globalAlpha = p.o; ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill(); }
        }
        else if (p.k === "rain") { const dx = (p.vx + wind * z * .6) / p.vy * p.r * h; ctx.globalAlpha = p.o; ctx.strokeStyle = "#dfe8ef"; ctx.lineWidth = Math.max(1, s * .001 * z); ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + dx, y + p.r * h); ctx.stroke(); }
        else if (p.k === "petal") { p.a += p.va; ctx.globalAlpha = p.near ? .55 : .9; ctx.fillStyle = p.c; ctx.save(); ctx.translate(x, y); ctx.rotate(p.a); ctx.scale(1, .55 + .45 * Math.sin(p.a * 1.7)); ctx.beginPath(); ctx.ellipse(0, 0, p.r * s, p.r * s * .62, 0, 0, 7); ctx.fill(); ctx.restore(); }
        else if (p.k === "leaf") { p.a += p.va; ctx.globalAlpha = p.near ? .6 : .92; leaf(x, y, p.r * s, p.a, p.c); }
      }
      if (birdsOK) {
        if (!birds && --birdT <= 0) birds = flock();
        if (birds) {
          let out = true;
          ctx.globalAlpha = .55; ctx.strokeStyle = "#2b2622"; ctx.lineCap = "round";
          birds.forEach(b => {
            b.x += b.vx; b.ph += .22; b.y += Math.sin(b.ph * .3) * .0003;
            if (b.x > -.1 && b.x < 1.1) out = false;
            const x = b.x * w, y = b.y * h, sz = s * .0075 * b.s, f = Math.sin(b.ph) * .7;
            ctx.lineWidth = Math.max(1, sz * .22); ctx.beginPath();
            ctx.moveTo(x - sz, y - sz * f); ctx.quadraticCurveTo(x - sz * .4, y - sz * .2, x, y); ctx.quadraticCurveTo(x + sz * .4, y - sz * .2, x + sz, y - sz * f); ctx.stroke();
          });
          if (out) { birds = null; birdT = 1200 + R() * 1200; }
        }
      }
      ctx.globalAlpha = 1;
      raf = requestAnimationFrame(frame);
    }
    raf = requestAnimationFrame(frame);
    const stop = () => cancelAnimationFrame(raf);
    stop.pause = v => { paused = v; };
    fxStop = stop;
  }

  window.Skin = {
    mount(entry, o) {
      opts = o || {};
      document.documentElement.classList.add("has-skin-pick");
      if (place === "hanok") { chooser(entry); return false; }
      entry.classList.add("skinned");
      build(entry); render(); chooser(entry);
      return true;
    }
  };
})();
