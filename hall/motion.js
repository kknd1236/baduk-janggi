/* 착점 움직임 — 바둑 · 장기 판이 있는 방이 같이 쓴다. 그림만 움직이고 판 상태 · 기보 · 초읽기는 건드리지 않는다.
   설정 localStorage "bj.move.anim" = "on" | "off" (없으면 켬, 움직임 줄이기 설정이면 끔).
   판은 자주 다시 그려지므로, 움직임마다 시작 때(rec.t0)를 기억해 두고 다시 그린 요소에 그때부터 이어 붙인다.
   새 수가 오면 앞 움직임은 버려진다(다시 그린 판에 붙이지 않음). 소리는 sound() 로 닿는 순간에. */
(function (root) {
  "use strict";
  const KEY = "bj.move.anim";
  const reduce = () => !!(root.matchMedia && root.matchMedia("(prefers-reduced-motion: reduce)").matches);
  const now = () => root.performance.now();
  const STONE = { dur: 160, land: 100, total: 470 };
  let pending = null;

  const M = {
    fast: false, // AI 대 AI 를 아주 빠르게 볼 때 방이 true 로 — 움직임 없이 바로
    STONE,
    on() { let v = null; try { v = localStorage.getItem(KEY); } catch (e) {} return v === "on" ? true : v === "off" ? false : !reduce(); },
    set(v) { try { localStorage.setItem(KEY, v ? "on" : "off"); } catch (e) {} },
    still() { return M.fast || !M.on() || document.hidden || !root.Element.prototype.animate; },
    // 움직임 하나 시작(못 하면 null)
    start(land, total) { return M.still() ? null : { t0: now(), land, total }; },
    live(r) { return !!r && now() - r.t0 < r.total; },
    play(el, frames, opt, r) {
      if (!el || !M.live(r)) return;
      const a = el.animate(frames, Object.assign({ fill: "backwards" }, opt));
      a.currentTime = now() - r.t0;
    },
    // 소리를 닿는 순간에. 앞 수의 소리가 아직 안 났으면 지금 낸다
    sound(fn, ms) {
      if (pending) { const p = pending; pending = null; clearTimeout(p.t); p.fn(); }
      if (M.still() || !ms) { fn(); return; }
      const p = { fn };
      p.t = setTimeout(() => { if (pending === p) pending = null; fn(); }, ms);
      pending = p;
    },
    center(el) { el.style.transformBox = "fill-box"; el.style.transformOrigin = "center"; },
    // 바둑돌: 위에서 내려와 닿고 살짝 눌렸다 되튐
    drop(el, r) {
      if (!M.live(r)) return;
      M.center(el);
      M.play(el, [
        { translate: "0px -13px", scale: "1.14", easing: "cubic-bezier(.5,0,1,.6)" },
        { translate: "0px 0px", scale: "1", offset: STONE.land / STONE.dur },
        { translate: "0px .6px", scale: "1.05 .93", offset: .82 },
        { translate: "0px 0px", scale: "1" }
      ], { duration: STONE.dur }, r);
    },
    // 따낸 돌: 살짝 들려 사라짐(k 번째는 조금 늦게)
    lift(el, k, r) {
      M.center(el);
      M.play(el, [{ translate: "0px 0px", opacity: 1, scale: "1" }, { translate: "0px -11px", opacity: 0, scale: "1.08" }],
        { duration: 150, delay: STONE.land + Math.min(k, 6) * 35, easing: "ease-out", fill: "both" }, r);
    },
    // 지난 수 표시 같은 것: 내려앉은 뒤에 나타남
    after(el, r) { if (r) M.play(el, [{ opacity: 0 }, { opacity: 0 }], { duration: r.land + 40 }, r); },
    // 장기 말 시간: 마 · 상은 꺾는 만큼, 포는 넘는 만큼 조금 길게
    janggi(t) { const dur = t === "C" ? 320 : t === "H" || t === "E" ? 300 : 240; return { dur, land: Math.round(dur * .84) }; },
    // 장기 말: from · to 는 판 그림 좌표[x,y]. 들려서 길을 따라가 내려앉음
    slide(el, t, from, to, r) {
      if (!M.live(r)) return;
      const { dur, land } = M.janggi(t), at = land / dur, dx = from[0] - to[0], dy = from[1] - to[1];
      const h = t === "C" ? 24 : 7, s = t === "C" ? 1.2 : 1.07;
      let mid = [dx / 2, dy / 2];
      if (t === "H" || t === "E") { // 먼저 곧게 한 칸, 그다음 대각선
        const ax = Math.abs(dx), ay = Math.abs(dy), u = Math.max(ax, ay) / (t === "H" ? 2 : 3);
        mid = ay > ax ? [dx, dy - Math.sign(dy) * u] : [dx - Math.sign(dx) * u, dy];
      }
      const f = (x, y, sc, offset) => ({ translate: `${x}px ${y}px`, scale: String(sc), offset });
      M.center(el);
      M.play(el, [
        f(dx, dy, 1, 0), f(dx, dy - h * .7, s, at * .18), f(mid[0], mid[1] - h, s, at * .55),
        f(0, 0, 1, at), f(0, .8, "1.05 .94", at + (1 - at) * .45), f(0, 0, 1, 1)
      ], { duration: dur }, r);
    },
    // 잡힌 말: 들어온 쪽에서 밀려나며 사라짐
    push(el, dx, dy, land, r) {
      const n = Math.hypot(dx, dy) || 1;
      M.center(el);
      M.play(el, [{ translate: "0px 0px", opacity: 1, rotate: "0deg" }, { translate: `${(dx / n) * 22}px ${(dy / n) * 22}px`, opacity: 0, rotate: "14deg" }],
        { duration: 170, delay: Math.max(0, land - 50), easing: "ease-out", fill: "both" }, r);
    },
    // 장군: 궁이 짧게 떨림
    shake(el, delay, r) {
      M.play(el, [0, -3, 3, -2.5, 2, -1, 0].map(x => ({ translate: `${x}px 0px` })), { duration: 280, delay }, r);
    }
  };
  root.BJMotion = M;
})(window);
