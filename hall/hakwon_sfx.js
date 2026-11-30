/* 컴퓨터 학원 — 소리. 모두 그 자리에서 만드는 합성음(녹음 파일 없음). window.HKSound
 *   speaker(clicks, from, to)  기계의 스피커: 딸깍 시각(클럭) → 그 구간의 네모 물결
 *   key()  타자 소리 · disk()  디스크 드라이브 · beep(ok)  채점 소리
 *   on / setOn(bool) : localStorage bj.hakwon.sound (기본 켬)
 */
(function () {
  "use strict";
  let ctx = null, out = null, next = 0, level = 0;
  let on = true;
  try { on = localStorage.getItem("bj.hakwon.sound") !== "0"; } catch (e) {}
  function ac() {
    if (!on) return null;
    if (!ctx) {
      const A = window.AudioContext || window.webkitAudioContext; if (!A) return null;
      ctx = new A(); out = ctx.createGain(); out.gain.value = 1; out.connect(ctx.destination);
    }
    if (ctx.state === "suspended") ctx.resume().catch(() => {});
    return ctx;
  }
  function play(buf, at, gain) {
    const s = ctx.createBufferSource(), g = ctx.createGain(); g.gain.value = gain;
    s.buffer = buf; s.connect(g).connect(out); s.start(at || 0);
  }
  function noise(len, decay, hp) {
    const n = Math.floor(ctx.sampleRate * len), b = ctx.createBuffer(1, n, ctx.sampleRate), d = b.getChannelData(0);
    let last = 0;
    for (let i = 0; i < n; i++) { const w = Math.random() * 2 - 1; last += (w - last) * hp; d[i] = last * Math.exp(-i / (ctx.sampleRate * decay)); }
    return b;
  }
  const api = {
    get on() { return on; },
    setOn(v) { on = !!v; try { localStorage.setItem("bj.hakwon.sound", v ? "1" : "0"); } catch (e) {} if (!v && ctx) { ctx.close(); ctx = null; next = 0; } },
    unlock() { ac(); },
    speaker(clicks, from, to) {
      if (!clicks.length) return;
      if (!ac()) return;
      const sec = Math.min(.25, Math.max(.001, (to - from) / 1e6)), sr = ctx.sampleRate, n = Math.ceil(sec * sr);
      const b = ctx.createBuffer(1, n, sr), d = b.getChannelData(0), per = n / Math.max(1, to - from);
      let i = 0;
      for (const t of clicks) {
        const k = Math.min(n, Math.max(0, Math.floor((t - from) * per)));
        while (i < k) d[i++] = level ? 1 : -1;
        level ^= 1;
      }
      while (i < n) d[i++] = level ? 1 : -1;
      // 마지막 딸깍 뒤는 사그라지게
      const tail = Math.min(n, Math.floor((clicks[clicks.length - 1] - from) * per) + Math.floor(sr * .004));
      for (let k = Math.max(0, tail); k < n; k++) d[k] *= Math.exp(-(k - tail) / (sr * .004));
      next = Math.max(ctx.currentTime + .02, next);
      if (next > ctx.currentTime + .3) next = ctx.currentTime + .02;
      play(b, next, .09); next += n / sr;
    },
    key() { if (ac()) play(noise(.03, .006, .7), 0, .16); },
    disk() {
      if (!ac()) return;
      const t = ctx.currentTime;
      play(noise(.7, .5, .04), t, .25);                                   // 돌아가는 소리
      for (let k = 0; k < 9; k++) play(noise(.04, .008, .25), t + .05 + k * .065 + (k % 3) * .012, .5);   // 머리 옮기는 「드르륵」
    },
    beep(good) {
      if (!ac()) return;
      const t = ctx.currentTime;
      (good ? [660, 880] : [220]).forEach((f, i) => {
        const o = ctx.createOscillator(), g = ctx.createGain(); o.type = "square"; o.frequency.value = f;
        g.gain.setValueAtTime(.05, t + i * .12); g.gain.exponentialRampToValueAtTime(.0001, t + i * .12 + .14);
        o.connect(g).connect(out); o.start(t + i * .12); o.stop(t + i * .12 + .15);
      });
    }
  };
  window.HKSound = api;
})();
