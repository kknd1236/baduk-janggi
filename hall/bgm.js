/* 배경 음악 — 국악 잔잔한 연주곡 테이프(old_game_training 「길보드」와 같은 짜임, 2026-11-28)
   · 자료: bgm_data.js(window.BJ_BGM, tools/find_bgm.py 가 만듦) — 국악 테이프(정악 · 산조 · 해금 · 고금 · 기원 · 풍류 · 명상)와 삼국지 · 무협 · 클래식 셋 · 재즈(12-03), 열세 개.
   · 엔진(숨긴 유튜브 플레이어)은 바깥 틀 shell.html 에 하나만 있고, 방 페이지는 그 안의 iframe 에서 바뀐다 → 방을 옮겨도 안 끊긴다.
     바깥 틀 없이 방 하나만 열었으면(?noshell) ambient.js 가 이 파일을 그 방에 직접 불러 같은 기억으로 이어 튼다.
   · 단추는 방의 ambient.js 막대(낮밤 · 빗소리 옆)에 있다 — 이 파일은 window.BGM 만 내놓는다.
   · 방마다 먼저 트는 테이프: <html data-bgm="baduk|janggi|hall|videos|omok|play|study|nori|cardroom|hwatu …">(bgm_data.js 의 rooms). 바둑방은 거문고 → 고금, 장기방은 산조 · 민요 → 해금, 카드방은 재즈.
   · 곡마다 vol(음량 배율)이 있으면 음량에 곱한다(12-03, 무협 노래 곡).
     듣는 중에 방을 옮기면 그 곡은 끝까지 듣고, 다음 곡부터 그 방 테이프로 넘어간다(끊지 않음). 곡 목록에서 테이프를 직접 고르면 방을 따라가지 않는다.
   · 어디까지 들었는지(테이프 · 곡 · 위치 · 듣는 중인지)는 이 브라우저에 기억해 이어 튼다. 처음 오면 저절로 튼다.
     자동 재생이 막히면 「▶ 이어 듣기」로 기다리다가 방 어디든 처음 누르는 순간 튼다.
   · 방에 유튜브 영상(영상실 텔레비전 등)이 떠 있으면 소리를 줄이고, 닫으면 되돌린다. */
(() => {
  "use strict";
  const D = window.BJ_BGM;
  if (!D || window.BGM) return;
  const IN_SHELL = !!window.BJ_SHELL;
  const roomWin = () => {
    if (!IN_SHELL) return window;
    try { const w = document.getElementById("room").contentWindow; if (w && w.document && w.location.protocol !== "about:") return w; } catch (e) {}
    return null;
  };
  const KEY = "bj.bgm.v1", OWN = "bj.bgm.owner";
  const me = Math.random().toString(36).slice(2);
  const get = k => { try { return localStorage.getItem(k); } catch (e) { return null; } };
  const set = (k, v) => { try { localStorage.setItem(k, v); } catch (e) {} };
  const TAPES = D.tapes.filter(t => t.songs.length);
  const tapeOf = k => TAPES.find(t => t.key === k) || TAPES[0];

  let S = { tape: TAPES[0].key, ti: 0, t: 0, playing: true, vol: 4, manual: false };   // 처음 오면 튼다
  try { Object.assign(S, JSON.parse(get(KEY) || "{}")); } catch (e) {}
  if (!TAPES.some(t => t.key === S.tape)) { S.tape = TAPES[0].key; S.ti = 0; S.t = 0; }
  let want = S.playing; S.playing = false;
  let mp = null, ready = false, pending = null, fails = 0, blocked = false, roomKind = "", group = [], nextTape = "";
  const songs = () => tapeOf(S.tape).songs;
  const save = () => set(KEY, JSON.stringify({ tape: S.tape, ti: S.ti, t: S.t, playing: S.playing || want, vol: S.vol, manual: S.manual, focus: S.focus }));

  const subs = new Map();   // 그리는 함수 → 그 함수를 붙인 방 문서(iframe 창은 방이 바뀌어도 같은 객체라 문서로 가린다)
  function changed() { save(); subs.forEach((w, f) => { try { f(S); } catch (e) { subs.delete(f); } }); }

  function toast(t) {   // 방 막대 옆 알림(ambient.js 가 그린다)
    const rw = roomWin();
    try { if (rw && rw.Ambient && rw.Ambient.toast) { rw.Ambient.toast(t); return; } } catch (e) {}
  }

  /* ---- 숨긴 유튜브 플레이어 ---- */
  const box = document.createElement("div");
  box.style.cssText = "position:fixed;left:-400px;top:0;width:200px;height:113px;opacity:0;pointer-events:none";
  box.innerHTML = '<div id="bgmYt"></div>';
  (document.body || document.documentElement).appendChild(box);
  function ensure() {
    if (mp) return true;
    if (!(window.YT && YT.Player)) return false;
    mp = new YT.Player("bgmYt", { width: 200, height: 113, host: "https://www.youtube-nocookie.com",
      playerVars: { autoplay: 0, controls: 0, rel: 0, playsinline: 1 },
      events: {
        onReady: () => { ready = true; applyVol(); if (pending) { const p = pending; pending = null; load(p.t); } },
        onStateChange: e => {
          if (e.data === YT.PlayerState.PLAYING) { fails = 0; if (blocked) { blocked = false; changed(); } }
          else if (e.data === YT.PlayerState.ENDED && S.playing) { S.t = 0; next(); }
        },
        onError: e => {
          if (!S.playing) return;
          const s = songs()[S.ti]; fails++;
          toast(`「${s ? s.title : "이 곡"}」 — 여기서는 재생되지 않아 다음 곡으로 (유튜브 ${e.data})`);
          if (fails >= songs().length) { stop(); toast("이 테이프는 지금 나오는 곡이 없어요"); } else setTimeout(next, 1200);
        } } });
    return true;
  }
  if (!document.querySelector('script[src*="youtube.com/iframe_api"]')) {
    const prev = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => { if (prev) prev(); };
    const tag = document.createElement("script"); tag.src = "https://www.youtube.com/iframe_api"; document.head.appendChild(tag);
  }
  (function wait(n) { if (!ensure() && n < 120) setTimeout(() => wait(n + 1), 500); })(0);

  let ducked = false;
  // 대국 중(대국실 쪽에 있을 때, 2026-11-29): 그대로 · 줄이기(기본, 돌 소리와 겹치지 않게) · 끄기. 대국실을 나가면 되돌린다.
  const FOCUS = { same: 1, low: .4, off: 0 };
  if (!(S.focus in FOCUS)) S.focus = "low";
  let inGame = false;
  const focusMul = () => (inGame ? FOCUS[S.focus] : 1);
  // 곡마다 음량 배율(bgm_data.js 의 vol, 12-03) — 무협 테이프의 노래처럼 연주곡보다 크게 들리는 곡을 조금 줄인다. 없으면 1.
  const songVol = () => { const s = songs()[S.ti]; return s && s.vol > 0 ? s.vol : 1; };
  const applyVol = () => { if (mp && ready) try { mp.setVolume(Math.round(S.vol * 10 * songVol() * (ducked ? .15 : 1) * focusMul())); } catch (e) {} };

  function load(t) {
    const s = songs()[S.ti];
    mp.loadVideoById({ videoId: s.video.id, startSeconds: t || 0 });
    applyVol(); mp.unMute();
  }
  function playAt(k, t) {
    const list = songs(); if (!list.length) return;
    S.ti = (k + list.length) % list.length;
    const s = list[S.ti];
    S.playing = true; want = true; set(OWN, me);
    S.t = t || 0;
    changed();
    if (!ready) { pending = { t: t || 0 }; ensure(); return; }
    load(t);
    if (!t) toast(`♪ ${s.title} — ${tapeOf(S.tape).name}`);
  }
  function next() {
    // 방을 옮긴 뒤 곡이 끝나면 그 방의 테이프로 · 테이프 끝이면 그 방의 다음 테이프로
    if (nextTape && !S.manual && nextTape !== S.tape) { S.tape = nextTape; nextTape = ""; playAt(0); return; }
    nextTape = "";
    if (S.ti + 1 >= songs().length && !S.manual && group.length > 1) {
      const i = group.indexOf(S.tape);
      S.tape = group[(i + 1) % group.length]; playAt(0); return;
    }
    playAt(S.ti + 1);
  }
  function stop(keep) {
    if (mp && ready) { try { S.t = mp.getCurrentTime() || 0; mp.stopVideo(); } catch (e) {} }
    pending = null; blocked = false; S.playing = false;
    if (!keep) want = false;
    changed();
  }
  function play() { fails = 0; blocked = false; playAt(S.ti, S.t > 3 ? S.t : 0); }
  function toggle() { S.playing ? (stop(), toast("■ 음악을 멈췄어요")) : play(); }
  function setTape(k, manual) {
    if (!TAPES.some(t => t.key === k)) return;
    const was = S.tape; S.tape = k; S.manual = manual !== false; nextTape = "";
    if (was !== k) { S.ti = 0; S.t = 0; if (S.playing) playAt(0); else changed(); } else changed();
  }
  function follow() {   // 방 따라가기로 되돌림
    S.manual = false;
    if (group.length && !group.includes(S.tape)) { if (S.playing) nextTape = group[0]; else { S.tape = group[0]; S.ti = 0; S.t = 0; } }
    changed();
  }
  function setVol(v) { S.vol = Math.max(0, Math.min(10, v)); applyVol(); changed(); }
  function setFocus(v) { if (!(v in FOCUS)) return; S.focus = v; applyVol(); changed(); }

  /* ---- 방 붙이기: 방 종류 · 영상 소리 줄이기 · 첫 누름에 틀기 ---- */
  // 놀이판 방(2026-11-29) — 로비 · 치부책 nori / 양관 카드방 cardroom / 뒷방 화투판 hwatu.
  // 12-03부터 차례는 bgm_data.js 의 rooms(find_bgm.py ROOMS — 카드방은 재즈 · 라운지 먼저)에서 온다. 아래는 옛 자료일 때만 쓰는 예전 값.
  const NORI_ROOMS = { nori: ["haegeum", "pungnyu"], cardroom: ["haegeum", "guqin"], hwatu: ["pungnyu", "sanjo"] };
  function setRoom(kind) {
    roomKind = kind || "other";
    group = (D.rooms[roomKind] || NORI_ROOMS[roomKind] || D.rooms.other || []).filter(k => TAPES.some(t => t.key === k));
    if (S.manual || !group.length || group.includes(S.tape)) { nextTape = ""; return; }
    if (S.playing) nextTape = group[0];
    else { S.tape = group[0]; S.ti = 0; S.t = 0; save(); }
  }
  function videoOn() {
    const rw = roomWin(); if (!rw) return false;
    // 영상이 실제로 나오는 동안만(텔레비전이 알려 준 상태 1 재생 · 3 불러오는 중, 상태를 모르면 떠 있는 것만으로) — 멈추거나 끝나면 소리를 되돌린다
    try { return [...rw.document.querySelectorAll('iframe[src*="youtube"]')].some(f => { const st = f.dataset.ytState; return st == null || st === "1" || st === "3"; }); } catch (e) { return false; }
  }
  setInterval(() => { const v = S.playing && videoOn(); if (v !== ducked) { ducked = v; applyVol(); if (v) toast("영상을 보는 동안 음악 소리를 줄였어요"); else if (S.playing) toast("영상이 멈춰 음악 소리를 되돌렸어요"); } }, 1000);
  setInterval(() => { if (S.playing && mp && ready) { try { S.t = mp.getCurrentTime() || S.t; save(); } catch (e) {} } }, 3000);
  addEventListener("pagehide", () => { if (S.playing && mp && ready) { try { S.t = mp.getCurrentTime() || S.t; } catch (e) {} } save(); });
  addEventListener("storage", e => { if (e.key === OWN && e.newValue !== me && S.playing) { stop(true); toast("다른 창에서 음악을 틀어 여기선 멈췄어요"); } });

  const wake = e => {
    if (!blocked || S.playing) return;
    if (e.target && e.target.closest && e.target.closest("[data-bgm-ui]")) return;   // 음악 단추는 제 일을 한다
    play();
  };
  ["pointerup", "keydown", "touchend"].forEach(t => addEventListener(t, wake, true));
  const attached = new WeakSet();
  function attach(w) {
    if (!w || attached.has(w.document)) return;
    attached.add(w.document);
    subs.forEach((sw, f) => { if (sw && sw !== w.document) subs.delete(f); });   // 떠난 방의 단추는 이제 없다
    // 방 종류: <html data-bgm> 이 없으면 파일 이름으로(교재 뷰어 · 수련장 → 공부, 장기 쪽 페이지 → 장기 테이프, 서고 · 그 시절 → 바둑 테이프)
    // 대국실(play.html · janggi_play.html)은 data-bgm="play"(명상), 야외 친선 사범이면 sabeom.js 가 baduk-garden · janggi-yard 로 바꿔 둔다.
    let kind = "", path = "";
    try { path = w.location.pathname + w.location.search; kind = w.document.documentElement.dataset.bgm || (/book\.html|sulyeon\.html/.test(path) ? "study" : /janggi/.test(path) ? "janggi" : /play|library|history|masters|baduk/.test(path) ? "baduk" : ""); } catch (e) {}
    inGame = /(^|\/)(play|janggi_play|omok_play)\.html/.test(path);
    ducked = false; applyVol();
    setRoom(kind);
    if (w !== window) try { ["pointerup", "keydown", "touchend"].forEach(t => w.addEventListener(t, wake, true)); } catch (e) {}
    changed();
  }

  window.BGM = {
    get state() { return S; }, get blocked() { return blocked; }, get ducked() { return ducked; }, get room() { return roomKind; }, get inGame() { return inGame; },
    focusMul, setFocus,
    tapes: TAPES, tape: () => tapeOf(S.tape), songs, src: D.src, made: D.made,
    play, stop: () => stop(), toggle, next: () => { fails = 0; S.manual ? playAt(S.ti + 1) : next(); },
    playAt: (k, tape) => { fails = 0; if (tape && tape !== S.tape) { S.tape = tape; S.manual = true; nextTape = ""; } playAt(k); },
    setTape, follow, setVol, attach,
    on: (f, doc) => { subs.set(f, doc || null); return () => subs.delete(f); },
  };
  if (!IN_SHELL) attach(window);

  // 앞에서 듣던 음악 이어 틀기 — 막히면 「▶ 이어 듣기」로 기다린다
  if (want) {
    (function resume(n) {
      if (!ready) { if (n < 60) setTimeout(() => resume(n + 1), 500); return; }
      playAt(S.ti, S.t > 3 ? S.t : 0);
      setTimeout(() => {
        const st = mp.getPlayerState ? mp.getPlayerState() : -1;
        if (!S.playing || st === YT.PlayerState.PLAYING || st === YT.PlayerState.BUFFERING) return;
        try { mp.stopVideo(); } catch (e) {}
        S.playing = false; blocked = true; changed();
      }, 3500);
    })(0);
  }
})();
