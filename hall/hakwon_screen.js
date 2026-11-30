/* 컴퓨터 학원 — 모니터 화면 그리개. HKScreen(canvas).draw(machine, phosphor)  (hakwon_font.js 다음) */
(function () {
  "use strict";
  // 색 그림의 16색(이 앱의 색표)
  const PAL = ["#000000", "#c0392b", "#e8742a", "#f2c94c", "#9bd04a", "#2e8b57", "#2bb3a3", "#7ec8f2",
    "#2f6fd6", "#4a3fb0", "#9b59b6", "#e58ab0", "#8b5a2b", "#d9b26f", "#9a9a9a", "#f5f0e6"];
  const NAMES = ["검정", "빨강", "주황", "노랑", "연두", "초록", "청록", "하늘", "파랑", "남색", "보라", "분홍", "갈색", "나무색", "회색", "흰색"];
  const PHOS = { green: ["#04160b", "#5dff8f"], amber: ["#170d02", "#ffb84a"] };
  const rgb = h => { const n = parseInt(h.slice(1), 16); return (0xff000000 | ((n & 0xff) << 16) | (n & 0xff00) | (n >> 16)) >>> 0; };
  const PAL32 = PAL.map(rgb);

  window.HKScreen = function (canvas) {
    const g = canvas.getContext("2d");
    let img = null, px = null;
    function size(w, h) {
      if (canvas.width !== w || canvas.height !== h || !img) { canvas.width = w; canvas.height = h; img = g.createImageData(w, h); px = new Uint32Array(img.data.buffer); }
    }
    function text(mem, on, off, fromRow) {
      const F = window.HKFont.rows;
      for (let row = fromRow; row < 24; row++) for (let col = 0; col < 40; col++) {
        const v = mem[0x400 + row * 40 + col], glyph = F[v & 127], inv = v & 128;
        let p = row * 8 * 280 + col * 7;
        for (let y = 0; y < 8; y++, p += 280) {
          const bits = inv ? ~glyph[y] : glyph[y];
          for (let x = 0; x < 7; x++) px[p + x] = bits & (64 >> x) ? on : off;
        }
      }
    }
    function lores(mem, rows) {
      for (let y = 0; y < rows; y++) for (let x = 0; x < 40; x++) {
        const c = PAL32[mem[0x800 + y * 40 + x] & 15];
        let p = y * 4 * 280 + x * 7;
        for (let k = 0; k < 4; k++, p += 280) for (let i = 0; i < 7; i++) px[p + i] = c;
      }
    }
    return {
      draw(m, phosphor) {
        const ph = PHOS[phosphor] || PHOS.green, off = rgb(ph[0]), on = rgb(ph[1]);
        if (m.mode === 2) {
          size(160, 96);
          for (let i = 0; i < 1920; i++) { const v = m.mem[0x1000 + i]; for (let b = 0; b < 8; b++) px[i * 8 + b] = v & (128 >> b) ? on : off; }
        } else {
          size(280, 192);
          if (m.mode === 0) text(m.mem, on, off, 0);
          else if (m.mode === 1) lores(m.mem, 48);
          else { lores(m.mem, 40); text(m.mem, on, off, 20); }
        }
        g.putImageData(img, 0, 0);
      }
    };
  };
  window.HKScreen.PAL = PAL; window.HKScreen.NAMES = NAMES;
})();
