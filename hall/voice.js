/* 녹음 목소리 — 대국 시작 · 초읽기 멘트(voice/1~3/*.wav). window.Voice
 *
 * 쓰는 법: <script src="voice.js"></script>
 *   Voice.on()                    녹음 목소리를 쓰는가(설정 bj.voice.pack 이 "1"~"3", 기본 "1". "" = 기기 합성 목소리)
 *   Voice.say(["tl10", "remain2"]) 차례로 읽음(앞에 읽던 것은 끊음). { queue: true } 면 읽던 것 뒤에 붙임. 못 쓰면 false
 *   Voice.byo(ev, a, b)           초읽기 멘트를 한 곳에서 — 아래 표. 녹음 목소리가 꺼져 있으면 false(부르는 쪽이 합성 목소리로)
 *   Voice.after(fn)               읽던 녹음이 끝나면 fn(대국 끝 합성 목소리를 시간패 멘트 뒤로)
 *   Voice.stop() · Voice.packs · Voice.pack() · Voice.setPack(id) · Voice.preview()
 *
 * Voice.byo 이벤트          읽는 말
 *   "enter", 초              초읽기를 시작합니다. 30초
 *   "elapsed", 지난 초       10초 · 20초 …(파일이 있는 초만)
 *   "left", 남은 초          30초 · 20초 · 10초 …(남은 초를 알려 주는 쪽 — 장기)
 *   "count", n(1~10)         하나 … 열
 *   "period", 남은 번, 초    열. 두 번 남았습니다 / 열. 마지막 30초(마지막 번)
 *   "loss"                   열. 시간패했습니다
 *   "win"                    시간승했습니다
 *
 * 파일(세 사람 모두 같은 이름): start(대국을 시작합니다) · tls(초읽기를 시작합니다) · t5~t60(N초) · tl1~tl10(하나~열)
 *   remain1~9(N번 남았습니다) · last10~50(마지막 N초) · timeend(마지막입니다) · timewin(시간승했습니다) · tlose(시간패했습니다) · test(인사)
 * 음량은 효과음 음량(Sfx, bj.sfx.vol)을 따름. 각 방의 「소리」 끄기는 부르는 쪽이 지킴.
 */
(function () {
  "use strict";
  if (window.Voice) return;
  const BASE = (document.currentScript && document.currentScript.src || "voice.js").replace(/[^/]*(\?.*)?$/, "") + "voice/";
  const T = new Set([5, 8, 10, 15, 18, 20, 25, 28, 30, 35, 38, 40, 45, 48, 50, 55, 58, 60]);
  const LAST = new Set([10, 20, 30, 40, 50]);
  const packs = [{ id: "1", t: "녹음 목소리 1" }, { id: "2", t: "녹음 목소리 2" }, { id: "3", t: "녹음 목소리 3" }];
  const get = () => { try { return JSON.parse(localStorage.getItem("bj.voice") || "{}") || {}; } catch (e) { return {}; } };
  const pack = () => { const p = get().pack; return p === undefined ? "1" : String(p); };
  function setPack(id) { try { const v = get(); v.pack = String(id); localStorage.setItem("bj.voice", JSON.stringify(v)); } catch (e) {} }
  const on = () => packs.some(p => p.id === pack());
  const vol = () => { try { return window.Sfx && Sfx.volume ? Sfx.volume() / 10 : 0.8; } catch (e) { return 0.8; } };

  const cache = {};
  function el(key) {
    const k = pack() + "/" + key;
    if (!cache[k]) { const a = new Audio(BASE + k + ".wav"); a.preload = "auto"; cache[k] = a; }
    return cache[k];
  }
  let q = [], cur = null, waits = [];
  function flush() { const w = waits; waits = []; w.forEach(f => { try { f(); } catch (e) {} }); }
  function next() {
    cur = null;
    const key = q.shift(); if (!key) { flush(); return; }
    const a = el(key);
    try { a.pause(); a.currentTime = 0; } catch (e) {}
    a.volume = Math.max(0, Math.min(1, vol() * 1.1));
    cur = a;
    const done = () => { a.onended = a.onerror = null; if (cur === a) next(); };
    a.onended = done; a.onerror = done;
    const p = a.play(); if (p && p.catch) p.catch(done);
  }
  function stop() { q = []; if (cur) { try { cur.onended = cur.onerror = null; cur.pause(); } catch (e) {} cur = null; } flush(); }
  const after = f => { if (cur || q.length) waits.push(f); else f(); }; // 읽던 녹음이 끝난 뒤(합성 목소리와 겹치지 않게)
  function say(keys, o) {
    if (!on()) return false;
    keys = [].concat(keys).filter(Boolean);
    if (!(o && o.queue)) stop();
    if (!keys.length) return true;
    if (vol() <= 0) return true;
    q = q.concat(keys);
    if (!cur) next();
    return true;
  }
  function byo(ev, a, b) {
    if (!on()) return false;
    switch (ev) {
      case "enter": return say(["tls"].concat(T.has(a) ? ["t" + a] : []), { queue: true });
      case "elapsed": case "left": return T.has(a) ? say(["t" + a]) : true;
      case "count": return a >= 1 && a <= 10 ? say(["tl" + a]) : true;
      case "period": return say(["tl10", a <= 1 ? (LAST.has(b) ? "last" + b : "timeend") : "remain" + Math.min(9, a)]);
      case "loss": return say(["tl10", "tlose"]);
      case "win": return say(["timewin"]);
    }
    return false;
  }
  function preload() { if (on()) ["tls", "t10", "t20", "t30", "tl1", "tl2", "tl3", "tl10", "remain1", "remain2", "last30", "tlose"].forEach(el); }
  const preview = () => say(["test", "start", "tls", "t30", "tl1", "tl2", "tl3"]);
  window.Voice = { packs, pack, setPack, on, say, stop, byo, after, preload, preview, start: () => say(["start"]) };
  if (document.readyState !== "loading") preload(); else document.addEventListener("DOMContentLoaded", preload);
})();
