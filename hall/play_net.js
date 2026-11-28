/* 브라우저 AI — KataGo 의 옛 작은 신경망(g170e b10c128, 모델 판 8)을 자바스크립트로만 돌린다(정책 머리만).
   무게는 play_net.bin(float16) + play_net.json(층 모양), katago_small_convert.py 가 만든다.
   입력은 KataGo 의 입력 판 7(공간 22 · 전체 19)과 같게 만든다: 돌 · 활로 1~3 · 패 · 지난 5수 · 축(사다리) · 덤 · 규칙(일본식 집 계산, 단순 패).
   웹 워커로도(대국실), node 로도(시험) 쓸 수 있다.
     워커: postMessage({ cmd: "init", base }) → { ok } / postMessage({ cmd: "policy", id, pos }) → { id, policy: Float32Array(N*N), pass, ms }
     pos = { N, board: [0|1|2 …], ko, toPlay, komi, moves: [{ c, i }], prev: [{ board, ko }, { board, ko }] (한 수 앞 · 두 수 앞) } */
(function (root) {
  "use strict";

  // ── float16 → float32
  const H2F = (() => {
    const t = new Float32Array(65536);
    for (let h = 0; h < 65536; h++) {
      const s = h & 0x8000 ? -1 : 1, e = (h >> 10) & 31, f = h & 1023;
      t[h] = e === 0 ? s * f * Math.pow(2, -24) : e === 31 ? (f ? NaN : s * Infinity) : s * (1 + f / 1024) * Math.pow(2, e - 15);
    }
    return t;
  })();

  function Net(desc, buf) {
    const u16 = new Uint16Array(buf), all = new Float32Array(u16.length);
    for (let k = 0; k < u16.length; k++) all[k] = H2F[u16[k]];
    const conv = L => { // [y][x][ic][oc] → [oc][ic][y][x]
      const { ky, kx, ic, oc, off } = L, w = new Float32Array(ky * kx * ic * oc);
      for (let y = 0; y < ky; y++) for (let x = 0; x < kx; x++) for (let i = 0; i < ic; i++) for (let o = 0; o < oc; o++)
        w[((o * ic + i) * ky + y) * kx + x] = all[off + ((y * kx + x) * ic + i) * oc + o];
      return { ky, kx, ic, oc, w };
    };
    const bn = L => {
      const s = new Float32Array(L.c), t = new Float32Array(L.c);
      for (let c = 0; c < L.c; c++) {
        const sc = L.scale == null ? 1 : all[L.scale + c], bi = L.bias == null ? 0 : all[L.bias + c];
        s[c] = sc / Math.sqrt(all[L.var + c] + L.eps); t[c] = bi - all[L.mean + c] * s[c];
      }
      return { c: L.c, s, t };
    };
    const mm = L => ({ ic: L.ic, oc: L.oc, w: all.slice(L.off, L.off + L.ic * L.oc) });
    this.inC = desc.inC; this.gC = desc.gC;
    this.conv1 = conv(desc.conv1); this.ginput = mm(desc.ginput);
    this.blocks = desc.blocks.map(b => b.type === "ordinary"
      ? { type: b.type, norm1: bn(b.norm1), w1: conv(b.w1), norm2: bn(b.norm2), w2: conv(b.w2) }
      : { type: b.type, norm1: bn(b.norm1), w1a: conv(b.w1a), w1b: conv(b.w1b), norm1b: bn(b.norm1b), w1r: mm(b.w1r), norm2: bn(b.norm2), w2: conv(b.w2) });
    this.tip = bn(desc.tipNorm);
    const p = desc.policy;
    this.p = { p1: conv(p.p1), g1: conv(p.g1), g1norm: bn(p.g1norm), g2: mm(p.g2), p1norm: bn(p.p1norm), p2: conv(p.p2), pass: mm(p.pass) };
  }

  // 같은 크기(0 채움) 합성곱
  function convolve(inp, N, L) {
    const HW = N * N, { ky, kx, ic, oc, w } = L, out = new Float32Array(oc * HW), ry = (ky - 1) >> 1, rx = (kx - 1) >> 1, K = ky * kx;
    // 출력 4장씩 묶어 입력을 한 번 읽고 네 번 쓴다(빠르게)
    let o4 = 0;
    for (; o4 + 4 <= oc; o4 += 4) {
      const b0 = o4 * HW, b1 = b0 + HW, b2 = b1 + HW, b3 = b2 + HW;
      for (let i = 0; i < ic; i++) {
        const ib = i * HW, w0b = (o4 * ic + i) * K, w1b = w0b + ic * K, w2b = w1b + ic * K, w3b = w2b + ic * K;
        for (let a = 0; a < ky; a++) {
          const dy = a - ry, y0 = Math.max(0, -dy), y1 = Math.min(N, N - dy);
          for (let b = 0; b < kx; b++) {
            const k = a * kx + b, w0 = w[w0b + k], w1 = w[w1b + k], w2 = w[w2b + k], w3 = w[w3b + k];
            const dx = b - rx, x0 = Math.max(0, -dx), x1 = Math.min(N, N - dx);
            for (let y = y0; y < y1; y++) {
              let oi = y * N + x0, ii = ib + (y + dy) * N + x0 + dx;
              for (let c = x0; c < x1; c++, oi++, ii++) {
                const v = inp[ii];
                out[b0 + oi] += w0 * v; out[b1 + oi] += w1 * v; out[b2 + oi] += w2 * v; out[b3 + oi] += w3 * v;
              }
            }
          }
        }
      }
    }
    for (let o = o4; o < oc; o++) {
      const ob = o * HW;
      for (let i = 0; i < ic; i++) {
        const ib = i * HW, wb = (o * ic + i) * ky * kx;
        for (let a = 0; a < ky; a++) {
          const dy = a - ry, y0 = Math.max(0, -dy), y1 = Math.min(N, N - dy);
          for (let b = 0; b < kx; b++) {
            const wv = w[wb + a * kx + b]; if (wv === 0) continue;
            const dx = b - rx, x0 = Math.max(0, -dx), x1 = Math.min(N, N - dx);
            for (let y = y0; y < y1; y++) {
              let oi = ob + y * N + x0, ii = ib + (y + dy) * N + x0 + dx;
              for (let c = x0; c < x1; c++) out[oi++] += wv * inp[ii++];
            }
          }
        }
      }
    }
    return out;
  }
  function bnRelu(x, HW, B) {
    const out = new Float32Array(x.length);
    for (let c = 0; c < B.c; c++) { const s = B.s[c], t = B.t[c]; for (let k = c * HW, e = k + HW; k < e; k++) { const v = x[k] * s + t; out[k] = v > 0 ? v : 0; } }
    return out;
  }
  function gpool(x, C, N) {
    const HW = N * N, out = new Float32Array(3 * C);
    for (let c = 0; c < C; c++) {
      let sum = 0, mx = -Infinity;
      for (let k = c * HW, e = k + HW; k < e; k++) { sum += x[k]; if (x[k] > mx) mx = x[k]; }
      const mean = sum / HW;
      out[c] = mean; out[C + c] = mean * (N - 14) * 0.1; out[2 * C + c] = mx;
    }
    return out;
  }
  function matmul(v, M) {
    const out = new Float32Array(M.oc);
    for (let i = 0; i < M.ic; i++) { const a = v[i]; if (!a) continue; for (let o = 0, b = i * M.oc; o < M.oc; o++) out[o] += a * M.w[b + o]; }
    return out;
  }
  const addBias = (x, HW, bias) => { for (let c = 0; c < bias.length; c++) for (let k = c * HW, e = k + HW; k < e; k++) x[k] += bias[c]; };

  Net.prototype.policy = function (spatial, global, N) {
    const HW = N * N;
    let x = convolve(spatial, N, this.conv1);
    addBias(x, HW, matmul(global, this.ginput));
    for (const B of this.blocks) {
      let t;
      if (B.type === "ordinary") {
        t = convolve(bnRelu(x, HW, B.norm1), N, B.w1);
        t = convolve(bnRelu(t, HW, B.norm2), N, B.w2);
      } else {
        const a0 = bnRelu(x, HW, B.norm1);
        const a = convolve(a0, N, B.w1a), g = bnRelu(convolve(a0, N, B.w1b), HW, B.norm1b);
        addBias(a, HW, matmul(gpool(g, B.w1b.oc, N), B.w1r));
        t = convolve(bnRelu(a, HW, B.norm2), N, B.w2);
      }
      for (let k = 0; k < x.length; k++) x[k] += t[k];
    }
    x = bnRelu(x, HW, this.tip);
    const P = this.p;
    const p1 = convolve(x, N, P.p1), g1 = bnRelu(convolve(x, N, P.g1), HW, P.g1norm), gp = gpool(g1, P.g1.oc, N);
    addBias(p1, HW, matmul(gp, P.g2));
    const logits = convolve(bnRelu(p1, HW, P.p1norm), N, P.p2);
    return { logits, pass: matmul(gp, P.pass)[0] };
  };

  // ── 축(사다리) 읽기용 작은 판: 놓기 · 되돌리기
  function LB(N, cells, ko) {
    this.N = N; this.c = Int8Array.from(cells); this.ko = ko == null ? -1 : ko; this.nb = [];
    for (let i = 0; i < N * N; i++) { const x = i % N, y = (i / N) | 0, n = []; if (x > 0) n.push(i - 1); if (x < N - 1) n.push(i + 1); if (y > 0) n.push(i - N); if (y < N - 1) n.push(i + N); this.nb.push(n); }
  }
  LB.prototype.chain = function (i) {
    const c = this.c[i], stones = [i], seen = new Set([i]), libs = new Set();
    for (let k = 0; k < stones.length; k++) for (const j of this.nb[stones[k]]) {
      if (!this.c[j]) libs.add(j); else if (this.c[j] === c && !seen.has(j)) { seen.add(j); stones.push(j); }
    }
    return { stones, libs: [...libs] };
  };
  LB.prototype.legal = function (i, p) {
    if (this.c[i] || i === this.ko) return false;
    for (const j of this.nb[i]) {
      if (!this.c[j]) return true;
      const n = this.chain(j).libs.length;
      if (this.c[j] === p && n > 1) return true;
      if (this.c[j] !== p && n === 1) return true;
    }
    return false;
  };
  LB.prototype.play = function (i, p) {
    const rec = { i, p, caps: [], ko: this.ko };
    this.c[i] = p;
    for (const j of this.nb[i]) if (this.c[j] === 3 - p) { const g = this.chain(j); if (!g.libs.length) g.stones.forEach(s => { this.c[s] = 0; rec.caps.push(s); }); }
    const me = this.chain(i);
    this.ko = rec.caps.length === 1 && me.stones.length === 1 && me.libs.length === 1 ? rec.caps[0] : -1;
    return rec;
  };
  LB.prototype.undo = function (r) { this.c[r.i] = 0; r.caps.forEach(s => { this.c[s] = 3 - r.p; }); this.ko = r.ko; };

  // KataGo 의 searchIsLadderCaptured 와 같은 뜻: loc 의 덩어리가 축으로 잡히는가
  function ladderCaptured(b, loc, defenderFirst) {
    const pla = b.c[loc], opp = 3 - pla;
    const n0 = b.chain(loc).libs.length;
    if (n0 > 2 || (defenderFirst && n0 > 1)) return false;
    const saved = b.ko; if (defenderFirst) b.ko = -1;
    let nodes = 0, aborted = false;
    const maxDepth = Math.floor(b.N * b.N * 3 / 2);
    const rec = (isDef, depth) => {
      if (depth >= maxDepth) return true;
      const ch = b.chain(loc), libs = ch.libs.length;
      if (!isDef && libs <= 1) return true;
      if (!isDef && libs >= 3) return false;
      if (isDef && libs >= 2) return false;
      if (isDef && b.ko >= 0) return false;
      let moves;
      if (isDef) {
        const caps = new Set();
        ch.stones.forEach(s => b.nb[s].forEach(j => { if (b.c[j] === opp) { const g = b.chain(j); if (g.libs.length === 1) caps.add(g.libs[0]); } }));
        moves = [...caps]; if (!caps.has(ch.libs[0])) moves.push(ch.libs[0]);
      } else moves = ch.libs;
      for (const m of moves) {
        const p = isDef ? pla : opp;
        if (!b.legal(m, p)) continue;
        if (++nodes > 25000) { aborted = true; return false; }
        const r = b.play(m, p), v = rec(!isDef, depth + 1); b.undo(r);
        if (aborted) return false;
        if (isDef && !v) return false;
        if (!isDef && v) return true;
      }
      return isDef;
    };
    const v = rec(defenderFirst, 0);
    b.ko = saved;
    return aborted ? false : v;
  }
  // 판 위 축 표시: f(stone, workingMoves) — 활로 1 · 2 인 덩어리마다 한 번 읽는다
  function iterLadders(N, cells, ko, f) {
    const b = new LB(N, cells, ko), done = new Map();
    for (let i = 0; i < N * N; i++) {
      if (!b.c[i]) continue;
      const ch = b.chain(i), libs = ch.libs.length;
      if (libs !== 1 && libs !== 2) continue;
      const head = Math.min(...ch.stones);
      if (done.has(head)) { if (done.get(head)) f(i, []); continue; }
      let laddered = false, working = [];
      if (libs === 1) laddered = ladderCaptured(b, i, true);
      else {
        const opp = 3 - b.c[i];
        for (const m of ch.libs) if (b.legal(m, opp)) { const r = b.play(m, opp); if (ladderCaptured(b, i, true)) working.push(m); b.undo(r); }
        laddered = working.length > 0;
      }
      done.set(head, laddered);
      if (laddered) f(i, working);
    }
  }

  // KataGo 입력 판 7 (규칙: 일본식 집 계산 · 단순 패 · 세키 세금)
  function features(pos) {
    const N = pos.N, HW = N * N, S = new Float32Array(22 * HW), G = new Float32Array(19);
    const pla = pos.toPlay, opp = 3 - pla, bd = pos.board;
    const set = (ch, i) => { S[ch * HW + i] = 1; };
    const lb = new LB(N, bd, pos.ko), libsAt = new Int16Array(HW), seen = new Uint8Array(HW);
    for (let i = 0; i < HW; i++) if (bd[i] && !seen[i]) { const g = lb.chain(i); g.stones.forEach(s => { seen[s] = 1; libsAt[s] = g.libs.length; }); }
    for (let i = 0; i < HW; i++) {
      set(0, i);
      if (bd[i] === pla) set(1, i); else if (bd[i] === opp) set(2, i);
      if (bd[i]) { const l = libsAt[i]; if (l === 1) set(3, i); else if (l === 2) set(4, i); else if (l === 3) set(5, i); }
    }
    if (pos.ko >= 0) set(6, pos.ko);
    // 지난 5수(차례가 번갈아 맞을 때까지만)
    const mv = pos.moves || [], n = mv.length;
    let hist = 0;
    for (let k = 1; k <= 5 && k <= n; k++) {
      const m = mv[n - k], want = k % 2 ? opp : pla;
      if (m.c !== want) break;
      hist = k;
      if (m.i < 0) G[k - 1] = 1; else set(8 + k, m.i);
    }
    iterLadders(N, bd, pos.ko, (i, working) => {
      set(14, i);
      if (bd[i] === opp && libsAt[i] > 1) working.forEach(w => set(17, w));
    });
    const prev = pos.prev || [];
    const p1 = hist >= 1 && prev[0] ? prev[0] : { board: bd, ko: pos.ko };
    const p2 = hist >= 2 && prev[1] ? prev[1] : p1;
    iterLadders(N, p1.board, p1.ko, i => set(15, i));
    iterLadders(N, p2.board, p2.ko, i => set(16, i));
    // 집 계산 규칙에서 KataGo 는 둔 돌 하나마다 1점씩 식힌다(흑이 한 수 더 두었으면 백에 +1). 처음 깔린 돌도 센다.
    let bonus = (pos.setupB || 0) - (pos.setupW || 0);
    mv.forEach(m => { if (m.i >= 0) bonus += m.c === 1 ? 1 : -1; });
    let selfKomi = pla === 2 ? pos.komi + bonus : -(pos.komi + bonus);
    selfKomi = Math.max(-HW - 20, Math.min(HW + 20, selfKomi));
    G[5] = selfKomi / 20;
    G[9] = 1; G[10] = 1;                       // 집 계산 · 세키 세금
    G[14] = n && mv[n - 1].i < 0 ? 1 : 0;      // 한 번 더 쉬면 끝남
    return { S, G };
  }

  // ── 수 고르기(대국실 · 기력 재기 도구가 함께 씀)
  //   cand = [[자리, 로짓] …] (둘 수 있는 자리만, 쉼은 -1). lv = 세기 이름("5k" … "2d", "full") 또는 { open, t0, slip, floor }.
  //   처음 open 수: 상위 수(최고의 10% 넘는 수) 가운데 온도 t0 로 흔듦(포석을 판마다 다르게).
  //   그 뒤: 보통은 가장 높은 수. slip 확률로 「한눈팔기」 — 가장 높은 수를 빼고, 최고의 floor 배 넘는 그럴듯한 수 가운데서 확률대로 고름.
  //   floor 로 엉뚱한 수(1선 헛수 · 단수 방치처럼 신경망이 거의 안 보는 수)는 거른다. 쉼은 가장 높을 때만.
  //   (처음엔 온도를 판 내내 높였는데, 실수가 쌓여 수백 집 차로 지고 400수까지 끌어서 버림 — 작업내역 11-28.)
  const LEVELS = {
    full: { open: 30, t0: 0.8, slip: 0, floor: 0.1 },
    "2d": { slip: 0.15, floor: 0.2 },
    "1d": { slip: 0.2, floor: 0.15 },
    "1k": { slip: 0.28, floor: 0.12 },
    "2k": { slip: 0.34, floor: 0.1 },
    "3k": { slip: 0.4, floor: 0.08 },
    "4k": { slip: 0.46, floor: 0.07 },
    "5k": { slip: 0.52, floor: 0.06 },
  };
  function pick(cand, moveNo, lv, rnd) {
    const L = Object.assign({}, LEVELS.full, typeof lv === "string" ? LEVELS[lv] : lv);
    rnd = rnd || Math.random;
    const mx = Math.max(...cand.map(c => c[1]));
    const pr = cand.map(([i, v]) => [i, Math.exp(v - mx)]), sum = pr.reduce((a, b) => a + b[1], 0);
    pr.forEach(p => { p[1] /= sum; });
    pr.sort((a, b) => b[1] - a[1]);
    const top = { i: pr[0][0], p: pr[0][1] };
    if (top.i === -1) return top;
    let pool;
    if (moveNo < L.open) pool = pr.filter(p => p[0] >= 0 && p[1] >= top.p * 0.1).map(([i, p]) => [i, Math.pow(p, 1 / L.t0), p]);
    else if (L.slip > 0 && rnd() < L.slip) pool = pr.slice(1).filter(p => p[0] >= 0 && p[1] >= top.p * L.floor).map(([i, p]) => [i, p, p]);
    if (!pool || !pool.length) return top;
    let r = rnd() * pool.reduce((a, b) => a + b[1], 0);
    for (const [i, w, p] of pool) { r -= w; if (r <= 0) return { i, p, slip: moveNo >= L.open }; }
    return { i: pool[0][0], p: pool[0][2] };
  }

  const api = { Net, features, ladderCaptured, LB, LEVELS, pick };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  root.PlayNet = api;

  // ── 웹 워커
  if (typeof WorkerGlobalScope !== "undefined" && root instanceof WorkerGlobalScope) {
    let net = null;
    root.onmessage = async e => {
      const d = e.data;
      try {
        if (d.cmd === "init") {
          const [desc, buf] = await Promise.all([fetch(d.base + "play_net.json").then(r => r.json()), fetch(d.base + "play_net.bin").then(r => r.arrayBuffer())]);
          net = new Net(desc, buf);
          root.postMessage({ cmd: "init", ok: true });
        } else if (d.cmd === "policy") {
          const t0 = Date.now(), f = features(d.pos), r = net.policy(f.S, f.G, d.pos.N);
          root.postMessage({ cmd: "policy", id: d.id, policy: r.logits, pass: r.pass, ms: Date.now() - t0 });
        }
      } catch (err) { root.postMessage({ cmd: d.cmd, id: d.id, error: String(err && err.message || err) }); }
    };
  }
})(typeof self !== "undefined" ? self : globalThis);
