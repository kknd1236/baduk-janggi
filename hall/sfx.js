/* 효과음 — 실제 녹음(sfx/*.wav, 출처 · 라이선스는 sfx/LICENSE.md). window.Sfx
 *
 * 쓰는 법: <script src="sfx.js"></script> (fx.js 를 넣은 쪽은 fx.js 가 알아서 불러옵니다)
 *   if (window.Sfx) Sfx.play('stone');                         // 여러 벌 가운데 아무거나, 세기 · 높이를 조금씩 달리, 겹쳐 남
 *   Sfx.play('capture-many', { delay: .18, volume: .8, rate: 1 });
 *   Sfx.play('card-deal', { land: .24 });                      // land: 움직임이 닿는 때(초) — 움직임 줄이기면 0
 *   delay · land 는 「소리가 딱 나는 때」: 녹음 앞의 빈 대목은 알아서 당기거나 건너뜀
 *   if (!(window.Sfx && Sfx.play('stone'))) 합성음();           // false = 녹음을 못 씀(파일 없음 · 실패)
 *   Sfx.preload(['card-deal', 'chip-place']);                  // 미리 불러오기(이름을 아는 쪽은 아래 PAGE 로 저절로)
 *   Sfx.volume() / Sfx.setVolume(0~10)                         // 효과음 음량, localStorage bj.sfx.vol(기본 8, 0 = 끔)
 *   Sfx.control()                                              // 설정 창에 넣는 「효과음」 음량 막대 요소
 *   Sfx.info()                                                 // 확인용: AudioContext 상태 · 불러온 파일 · 난 소리
 * 대국실의 「소리」 끄기(각 방 설정)는 부르는 쪽이 지킵니다. 공간 소리(bj.sound)와는 따로입니다.
 *
 * 이름                언제
 *   stone             바둑돌을 놓을 때          stone-soft      계가에서 사석 표시처럼 살짝
 *   capture-one       돌 한 점 따냄             capture-many    여러 점 따냄
 *   piece             장기 말을 놓을 때(큰 말)  piece-small     졸 · 병 · 사
 *   piece-capture     장기 말을 잡을 때         check           장군
 *   baduk-start       바둑 대국 시작(돌통)      janggi-start    장기 대국 시작(말 쏟기)
 *   game-end          대국 끝(뚜껑 닫기)        tick, tick-last 초읽기 째깍 · 마지막 몇 초
 *   card-deal         패를 나눠 줄 때           card-place      카드 내려놓기
 *   card-flip         카드 뒤집기               card-shuffle    카드 섞기
 *   chip-place        칩 한 번 놓기             chip-stack      칩 쌓기
 *   chip-sweep        칩 쓸어 가기
 *   coin-place        엽전 하나                 coin-stack      엽전 쌓기             coin-sweep  엽전 쓸어 가기
 *   hwatu-slap        화투를 담요에 「착」      hwatu-gather    먹은 패 모으기        hwatu-shuffle  화투 섞기
 *   (12-04 고스톱 — 플라스틱 패 녹음) hwatu-hit  짝 맞춰 내려치기 「딱」   hwatu-place  빈 자리에 「툭」   hwatu-flip  더미 뒤집기 「착」
 *   hwatu-bomb  폭탄(여러 장 「따다닥」)   hwatu-double  따닥(두 번)   hwatu-riffle  손에서 패 섞기 「착착착」   hwatu-deal  패 돌리기
 */
(function () {
  "use strict";
  if (window.Sfx) return;

  const BASE = (document.currentScript && document.currentScript.src || "sfx.js").replace(/[^/]*(\?.*)?$/, "") + "sfx/";
  // 이름: [파일 이름 머리, 벌 수, 기본 세기, 높이 흔들기]
  const S = {
    // 12-06 사용자 요청 U7: 넷 가운데 3 · 4 는 둔하고 작아(세기 .07 대 .13, 3 은 16kHz) 밝은 1 · 2 와 섞이면 두 소리처럼 들림 → 1 · 2 만
    "stone": ["stone-go", 2, 1, 0], "stone-soft": ["stone-go", 2, .4, 0], // 사용자가 준 바둑알 녹음 원본 그대로(12-02, 높이 흔들기 없음 — sfx/LICENSE.md 「사용자 제공」)
    "capture-one": ["capture-one", 2, .7, .06], "capture-many": ["capture-many", 3, .8, .05],
    "piece": ["piece-big", 3, 1, .04], "piece-small": ["piece-small", 4, .85, .05],
    "piece-capture": ["piece-capture", 2, 1, .04], "check": ["check", 1, 1, 0],
    "baduk-start": ["baduk-start", 0, .8, 0], "janggi-start": ["janggi-start", 0, .8, 0], "game-end": ["game-end", 0, .8, 0],
    "tick": ["tick-go", 1, .45, 0], "tick-last": ["tick-last", 1, .8, 0],
    "card-deal": ["card-deal", 4, .7, .05], "card-place": ["card-place", 4, .7, .05], "card-flip": ["card-flip", 2, .7, .05], "card-shuffle": ["card-shuffle", 1, .7, 0],
    "chip-place": ["chip-place", 3, .75, .05], "chip-stack": ["chip-stack", 3, .75, .05], "chip-sweep": ["chip-sweep", 2, .75, .05],
    "coin-place": ["coin-place", 2, .65, .06], "coin-stack": ["coin-stack", 1, .7, .05], "coin-sweep": ["coin-sweep", 1, .75, .05],
    "hwatu-slap": ["hwatu-slap", 4, 1, .05], "hwatu-gather": ["hwatu-gather", 2, .7, .05], "hwatu-shuffle": ["hwatu-shuffle", 1, .7, .04],
    "hwatu-hit": ["hwatu-hit", 5, 1, .05], "hwatu-place": ["hwatu-place", 4, .9, .06], "hwatu-flip": ["hwatu-flip", 3, .9, .05],
    "hwatu-bomb": ["hwatu-bomb", 0, 1, .03], "hwatu-double": ["hwatu-double", 0, 1, .04], "hwatu-riffle": ["hwatu-riffle", 0, .8, .03], "hwatu-deal": ["hwatu-deal", 1, .8, .07]
  };
  // 벌 수 0 = 파일 하나(번호 없음)
  const files = n => { const [head, k] = S[n]; return k ? Array.from({ length: k }, (_, i) => `${head}-${i + 1}.wav`) : [head + ".wav"]; };

  const BADUK = ["stone", "capture-one", "capture-many"], JANGGI = ["piece", "piece-small", "piece-capture", "check"];
  const ROOM = ["game-end", "tick", "tick-last"];
  const PAGE = {
    "play": BADUK.concat("baduk-start", ROOM), "omok_play": BADUK.concat("baduk-start", ROOM), "janggi_play": JANGGI.concat("janggi-start", ROOM),
    "index": BADUK, "baduk": BADUK, "library": BADUK, "janggi": JANGGI, "janggi_library": JANGGI,
    "baccarat": ["card-deal", "card-flip", "card-shuffle", "coin-place", "coin-sweep"],
    "seotda": ["hwatu-place", "hwatu-deal", "hwatu-flip", "hwatu-hit", "hwatu-riffle", "coin-place", "coin-stack", "coin-sweep"],
    "poker": ["card-deal", "card-place", "card-flip", "coin-place", "coin-stack", "coin-sweep"],
    "gostop": ["hwatu-hit", "hwatu-place", "hwatu-flip", "hwatu-bomb", "hwatu-double", "hwatu-riffle", "hwatu-deal", "hwatu-gather", "coin-stack", "coin-sweep"],
    "blackjack": ["card-deal", "card-flip", "card-shuffle", "coin-place", "coin-stack", "coin-sweep"]
  };

  const KEY = "bj.sfx.vol";
  function volume() {
    let v = null; try { v = localStorage.getItem(KEY); } catch (e) {}
    v = v === null || v === "" ? 8 : +v;
    return v >= 0 && v <= 10 ? v : 8;
  }
  function setVolume(v) { try { localStorage.setItem(KEY, String(Math.max(0, Math.min(10, Math.round(+v) || 0)))); } catch (e) {} }

  const AC = window.AudioContext || window.webkitAudioContext;
  const asFile = location.protocol === "file:" || !AC || !window.fetch;   // file:// 은 fetch 가 막혀 <audio> 로
  let ctx = null;
  const context = () => ctx || (ctx = new AC());
  const bufs = new Map();   // 파일 → AudioBuffer | Promise | null(실패)
  let played = 0, lastPlayed = "", voices = 0;

  function load(f) {
    if (bufs.has(f)) return bufs.get(f);
    const p = fetch(BASE + f)
      .then(r => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); })
      .then(a => new Promise((ok, no) => context().decodeAudioData(a, ok, no)))
      .then(b => { bufs.set(f, b); return b; })
      .catch(() => { bufs.set(f, null); return null; });
    bufs.set(f, p);
    return p;
  }
  function preload(names) {
    if (asFile) return;
    try { (names || Object.keys(S)).forEach(n => S[n] && files(n).forEach(load)); } catch (e) {}
  }

  // 녹음에서 소리가 「딱」 시작하는 자리(가장 큰 값의 절반을 처음 넘는 때)
  const attacks = new WeakMap();
  function attack(b) {
    if (attacks.has(b)) return attacks.get(b);
    const d = b.getChannelData(0); let max = 0, i = 0;
    for (let k = 0; k < d.length; k++) if (Math.abs(d[k]) > max) max = Math.abs(d[k]);
    while (i < d.length && Math.abs(d[i]) < max * .5) i++;
    attacks.set(b, i / b.sampleRate);
    return i / b.sampleRate;
  }
  const reduce = () => !!(window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches);

  function start(b, gain, rate, delay) {
    if (voices >= 24) return;
    const c = context(), src = c.createBufferSource(), g = c.createGain();
    src.buffer = b; src.playbackRate.value = rate; g.gain.value = gain;
    src.connect(g).connect(c.destination);
    voices++; src.onended = () => { voices--; g.disconnect(); };
    const a = attack(b) / rate;   // delay = 「딱」이 날 때
    src.start(c.currentTime + Math.max(0, delay - a), Math.max(0, (a - delay - .006) * rate));
  }

  const lastPick = {}, lastAt = {};
  function play(name, o) {
    o = o || {};
    if (!S[name]) return false;
    const vol = volume() / 10;
    if (!vol) return true;   // 효과음 끔 — 대신 낼 합성음도 없음
    const at = name + "|" + (o.delay || 0) + "|" + (o.land || 0), now = Date.now();
    if (now - (lastAt[at] || 0) < 35) return true;   // 「건너뛰기」처럼 한꺼번에 부르면 한 번만
    lastAt[at] = now;
    try {
      const list = files(name), [, , base, vary] = S[name];
      let i = Math.floor(Math.random() * list.length);
      if (list.length > 1 && i === lastPick[name]) i = (i + 1) % list.length;   // 같은 벌을 잇따라 내지 않음
      lastPick[name] = i;
      const f = list[i];
      const gain = Math.min(1, base * vol * (o.volume == null ? 1 : o.volume) * (.9 + Math.random() * .1));
      const rate = (o.rate || 1) * (1 + (Math.random() * 2 - 1) * vary);
      const delay = Math.max(0, (o.delay || 0) + (o.land && !reduce() ? o.land : 0));
      if (asFile) {
        const a = new Audio(BASE + f); a.volume = gain; a.playbackRate = rate;
        setTimeout(() => { const p = a.play(); if (p) p.catch(() => {}); }, delay * 1000);
        played++; lastPlayed = name; return true;
      }
      const c = context();
      if (c.state !== "running") {
        c.resume().catch(() => {});
        // 아직 한 번도 안 눌렀으면 버림(나중에 몰아서 나지 않게)
        if (navigator.userActivation && !navigator.userActivation.hasBeenActive) return true;
      }
      const b = load(f);
      if (b === null) return false;
      const go = buf => { start(buf, gain, rate, delay); played++; lastPlayed = name; };
      if (b.then) { const t0 = Date.now(); b.then(buf => { if (buf && Date.now() - t0 < 500) go(buf); else if (!buf && o.fallback) o.fallback(); }); }
      else go(b);
      return true;
    } catch (e) { return false; }
  }

  // 첫 손길에 소리 풀기(브라우저 · 웹뷰의 자동 재생 막기)
  const unlock = () => { if (!asFile && volume()) try { const c = context(); if (c.state === "suspended") c.resume(); } catch (e) {} };
  ["pointerdown", "keydown", "touchend"].forEach(t => window.addEventListener(t, unlock, { capture: true, passive: true }));

  function control(text) {   // text: 앞 글(""이면 막대만)
    const lab = document.createElement("label");
    lab.style.cssText = "display:flex;align-items:center;gap:.5em;flex-wrap:wrap";
    lab.innerHTML = (text === undefined ? "효과음 " : text) + '<input type="range" min="0" max="10" step="1" aria-label="효과음 음량"> <output></output>';
    const r = lab.querySelector("input"), out = lab.querySelector("output");
    const show = () => { out.textContent = +r.value ? r.value : "끔"; };
    r.value = volume(); show();
    r.addEventListener("input", () => { setVolume(r.value); show(); });
    r.addEventListener("change", () => play("stone", { volume: .9 }));
    return lab;
  }

  window.Sfx = {
    play, preload, volume, setVolume, control,
    names: Object.keys(S),
    info: () => ({ ctx: ctx ? ctx.state : "none", loaded: [...bufs.values()].filter(b => b && !b.then).length, failed: [...bufs].filter(x => x[1] === null).map(x => x[0]), played, last: lastPlayed })
  };

  const page = (location.pathname.split("/").pop() || "index.html").replace(/\.html?$/, "");
  if (PAGE[page] && volume()) preload(PAGE[page]);
})();
