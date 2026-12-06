/* 브라우저 AI — KataGo 의 옛 작은 신경망(g170e b10c128, 모델 판 8)을 자바스크립트로만 돌린다(정책 머리 + 가치 머리).
   무게는 play_net.bin(float16) + play_net.json(층 모양), katago_small_convert.py 가 만든다.
   입력은 KataGo 의 입력 판 7(공간 22 · 전체 19)과 같게 만든다: 돌 · 활로 1~3 · 패 · 지난 5수 · 축(사다리) · 덤 · 규칙(일본식 집 계산, 단순 패).
   웹 워커로도(대국실), node 로도(시험) 쓸 수 있다.
     웹GPU 가 되면 몸통을 GPU 로(한 수 수십 ms), 안 되면 지금처럼 CPU. init 에 cpu: true 면 CPU 만.
     워커: postMessage({ cmd: "init", base, cpu? }) → { ok, backend: "webgpu" | "cpu" } / postMessage({ cmd: "policy", id, pos }) → { id, policy: Float32Array(N*N), pass, ms }
           postMessage({ cmd: "eval", id, poss: [pos …] }) → { id, res: [{ policy, pass, win, loss, lead, own }], ms } (모두 둘 차례 쪽에서 본 값)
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
    const v = desc.value, bias = L => all.slice(L.off, L.off + L.c);
    if (v) this.v = { v1: conv(v.v1), v1norm: bn(v.v1norm), v2: mm(v.v2), v2b: bias(v.v2b), v3: mm(v.v3), v3b: bias(v.v3b), sv3: mm(v.sv3), sv3b: bias(v.sv3b), own: conv(v.own) };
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

  // 가치 머리 풀링: 평균 · 크기 보정 평균 두 가지(KataGo valueHeadPooling)
  function vpool(x, C, N) {
    const HW = N * N, out = new Float32Array(3 * C), d = N - 14;
    for (let c = 0; c < C; c++) {
      let sum = 0; for (let k = c * HW, e = k + HW; k < e; k++) sum += x[k];
      const mean = sum / HW; out[c] = mean; out[C + c] = mean * d * 0.1; out[2 * C + c] = mean * (d * d * 0.01 - 0.1);
    }
    return out;
  }
  // 정책 + 가치: 둘 차례 쪽에서 본 { logits, pass, win, loss, lead, own(+1 = 둘 차례 쪽 땅) }
  Net.prototype.evaluate = function (spatial, global, N) { return this.policy(spatial, global, N, true); };
  Net.prototype.policy = function (spatial, global, N, withValue) { return this.heads(this.trunk(spatial, global, N), N, withValue); };
  // 웹GPU 가 있으면 몸통(trunk)만 GPU 로, 머리는 그대로 CPU — 없거나 실패하면 CPU 만(워커가 씀)
  Net.prototype.run = async function (spatial, global, N, withValue) {
    let x = null;
    if (this.gpu) { try { x = await this.gpu.trunk(spatial, matmul(global, this.ginput), N); } catch (e) { this.gpuError = String(e && e.message || e); this.gpu = null; } }
    return this.heads(x || this.trunk(spatial, global, N), N, withValue);
  };
  Net.prototype.trunk = function (spatial, global, N) {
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
    return bnRelu(x, HW, this.tip);
  };
  Net.prototype.heads = function (x, N, withValue) {
    const HW = N * N, P = this.p;
    const p1 = convolve(x, N, P.p1), g1 = bnRelu(convolve(x, N, P.g1), HW, P.g1norm), gp = gpool(g1, P.g1.oc, N);
    addBias(p1, HW, matmul(gp, P.g2));
    const logits = convolve(bnRelu(p1, HW, P.p1norm), N, P.p2);
    const out = { logits, pass: matmul(gp, P.pass)[0] };
    if (withValue && this.v) {
      const V = this.v, v1 = bnRelu(convolve(x, N, V.v1), HW, V.v1norm);
      const h2 = matmul(vpool(v1, V.v1.oc, N), V.v2); for (let k = 0; k < h2.length; k++) { h2[k] += V.v2b[k]; if (h2[k] < 0) h2[k] = 0; }
      const wl = matmul(h2, V.v3), sc = matmul(h2, V.sv3);
      for (let k = 0; k < 3; k++) wl[k] += V.v3b[k];
      for (let k = 0; k < sc.length; k++) sc[k] += V.sv3b[k];
      const m = Math.max(wl[0], wl[1], wl[2]), e = [0, 1, 2].map(k => Math.exp(wl[k] - m)), z = e[0] + e[1] + e[2];
      out.win = e[0] / z; out.loss = e[1] / z; out.scoreMean = sc[0] * 20; out.lead = sc[2] * 20;
      const own = convolve(v1, N, V.own); for (let k = 0; k < HW; k++) own[k] = Math.tanh(own[k]);
      out.own = own;
    }
    return out;
  };

  // ── 웹GPU 몸통: 합성곱 · BN+ReLU · 전체 풀링 · 행렬-벡터를 한 번에 줄 세워 보내고, 끝(tip 뒤 128×N×N)만 읽어 온다.
  //   무게는 CPU 쪽 Net 이 이미 [oc][ic][ky][kx] 로 바꿔 둔 것을 그대로 올림. 순서가 CPU 와 같아 결과도 같음(더하는 차례만 달라 1e-5 쯤 차이).
  const WGSL_HEAD = `struct P { N: u32, ic: u32, oc: u32, k: u32, woff: u32, voff: u32, aoff: u32, flags: u32 };
@group(0) @binding(0) var<uniform> p: P;
@group(0) @binding(1) var<storage, read> W: array<f32>;
@group(0) @binding(2) var<storage, read> V: array<f32>;
@group(0) @binding(3) var<storage, read> I: array<f32>;
@group(0) @binding(4) var<storage, read_write> O: array<f32>;
@group(0) @binding(5) var<storage, read> A: array<f32>;
`;
  const WGSL = {
    conv: `@compute @workgroup_size(64) fn main(@builtin(global_invocation_id) id: vec3u) {
  let HW = p.N * p.N; let idx = id.x; if (idx >= HW * p.oc) { return; }
  let o = idx / HW; let q = idx % HW; let y = i32(q / p.N); let x = i32(q % p.N); let n = i32(p.N);
  let r = i32(p.k / 2u); let K = p.k * p.k; var s = 0.0;
  for (var i = 0u; i < p.ic; i++) {
    let wb = p.woff + (o * p.ic + i) * K; let ib = i * HW;
    for (var a = 0u; a < p.k; a++) {
      let yy = y + i32(a) - r; if (yy < 0 || yy >= n) { continue; }
      for (var b = 0u; b < p.k; b++) {
        let xx = x + i32(b) - r; if (xx < 0 || xx >= n) { continue; }
        s += W[wb + a * p.k + b] * I[ib + u32(yy) * p.N + u32(xx)];
      }
    }
  }
  if ((p.flags & 1u) != 0u) { s += A[p.aoff + o]; }
  if ((p.flags & 2u) != 0u) { s += O[idx]; }
  O[idx] = s;
}`,
    bnrelu: `@compute @workgroup_size(64) fn main(@builtin(global_invocation_id) id: vec3u) {
  let HW = p.N * p.N; let idx = id.x; if (idx >= HW * p.oc) { return; }
  let c = idx / HW; O[idx] = max(0.0, I[idx] * V[p.voff + c] + V[p.voff + p.oc + c]);
}`,
    gpool: `@compute @workgroup_size(64) fn main(@builtin(global_invocation_id) id: vec3u) {
  let c = id.x; if (c >= p.oc) { return; }
  let HW = p.N * p.N; var s = 0.0; var m = -1e30;
  for (var k = 0u; k < HW; k++) { let v = I[c * HW + k]; s += v; m = max(m, v); }
  let mean = s / f32(HW);
  O[c] = mean; O[p.oc + c] = mean * f32(i32(p.N) - 14) * 0.1; O[2u * p.oc + c] = m;
}`,
    matvec: `@compute @workgroup_size(64) fn main(@builtin(global_invocation_id) id: vec3u) {
  let o = id.x; if (o >= p.oc) { return; }
  var s = 0.0; for (var i = 0u; i < p.ic; i++) { s += I[i] * W[p.woff + i * p.oc + o]; }
  O[o] = s;
}`
  };
  function GpuNet() {}
  GpuNet.create = async function (net) {
    const ad = await navigator.gpu.requestAdapter(); if (!ad) throw new Error("GPU 어댑터 없음");
    const dev = await ad.requestDevice();
    const g = Object.create(GpuNet.prototype);
    g.dev = dev; g.net = net; g.cache = new Map();
    // 무게 · BN 값 한 버퍼에 모으기
    const ws = [], vs = []; let wn = 0, vn = 0;
    const W = a => { const off = wn; ws.push(a); wn += a.length; return off; };
    const Vv = B => { const off = vn; vs.push(B.s, B.t); vn += 2 * B.c; return off; };
    const conv = L => ({ L, w: W(L.w) }), bn = B => ({ B, v: Vv(B) }), mm = M => ({ M, w: W(M.w) });
    g.conv1 = conv(net.conv1);
    g.blocks = net.blocks.map(b => b.type === "ordinary"
      ? { type: b.type, n1: bn(b.norm1), w1: conv(b.w1), n2: bn(b.norm2), w2: conv(b.w2) }
      : { type: b.type, n1: bn(b.norm1), w1a: conv(b.w1a), w1b: conv(b.w1b), n1b: bn(b.norm1b), w1r: mm(b.w1r), n2: bn(b.norm2), w2: conv(b.w2) });
    g.tip = bn(net.tip);
    const cat = (arrs, n) => { const o = new Float32Array(Math.max(4, n)); let k = 0; arrs.forEach(a => { o.set(a, k); k += a.length; }); return o; };
    const S = GPUBufferUsage.STORAGE, CD = GPUBufferUsage.COPY_DST, CS = GPUBufferUsage.COPY_SRC;
    const up = (arr, usage) => { const b = dev.createBuffer({ size: arr.byteLength, usage: usage | CD }); dev.queue.writeBuffer(b, 0, arr); return b; };
    g.W = up(cat(ws, wn), S); g.V = up(cat(vs, vn), S);
    const C = 128, MAXHW = 19 * 19, act = () => dev.createBuffer({ size: C * MAXHW * 4, usage: S | CS | CD });
    g.inp = dev.createBuffer({ size: net.inC * MAXHW * 4, usage: S | CD });
    g.X = act(); g.Am = act(); g.T = act(); g.U = act();
    g.G1 = dev.createBuffer({ size: 3 * C * 4 * 2, usage: S }); g.G2 = dev.createBuffer({ size: C * 4 * 2, usage: S | CD });
    g.dummy = dev.createBuffer({ size: 16, usage: S });
    g.read = dev.createBuffer({ size: C * MAXHW * 4, usage: GPUBufferUsage.MAP_READ | CD });
    const vis = GPUShaderStage.COMPUTE;
    g.layout = dev.createBindGroupLayout({ entries: [
      { binding: 0, visibility: vis, buffer: { type: "uniform" } },
      { binding: 1, visibility: vis, buffer: { type: "read-only-storage" } },
      { binding: 2, visibility: vis, buffer: { type: "read-only-storage" } },
      { binding: 3, visibility: vis, buffer: { type: "read-only-storage" } },
      { binding: 4, visibility: vis, buffer: { type: "storage" } },
      { binding: 5, visibility: vis, buffer: { type: "read-only-storage" } }] });
    const pl = dev.createPipelineLayout({ bindGroupLayouts: [g.layout] });
    g.pipe = {};
    for (const k in WGSL) g.pipe[k] = await dev.createComputePipelineAsync({ layout: pl, compute: { module: dev.createShaderModule({ code: WGSL_HEAD + WGSL[k] }), entryPoint: "main" } });
    return g;
  };
  // 판 크기마다 한 번: 보낼 일 목록(각자 작은 uniform) 만들기
  GpuNet.prototype.plan = function (N) {
    if (this.cache.has(N)) return this.cache.get(N);
    const dev = this.dev, HW = N * N, steps = [];
    const add = (kind, prm, inp, out, aux, count) => {
      const u = dev.createBuffer({ size: 32, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
      dev.queue.writeBuffer(u, 0, new Uint32Array([N, prm.ic || 0, prm.oc, prm.k || 0, prm.woff || 0, prm.voff || 0, prm.aoff || 0, prm.flags || 0]));
      const bg = dev.createBindGroup({ layout: this.layout, entries: [
        { binding: 0, resource: { buffer: u } }, { binding: 1, resource: { buffer: this.W } }, { binding: 2, resource: { buffer: this.V } },
        { binding: 3, resource: { buffer: inp } }, { binding: 4, resource: { buffer: out } }, { binding: 5, resource: { buffer: aux || this.dummy } }] });
      steps.push({ pipe: this.pipe[kind], bg, wg: Math.ceil(count / 64) });
    };
    const conv = (c, inp, out, flags, aux) => add("conv", { ic: c.L.ic, oc: c.L.oc, k: c.L.ky, woff: c.w, flags }, inp, out, aux, HW * c.L.oc);
    const bnr = (b, inp, out) => add("bnrelu", { oc: b.B.c, voff: b.v }, inp, out, null, HW * b.B.c);
    conv(this.conv1, this.inp, this.X, 1, this.G2); // + 전체 입력(덤 등)
    for (const b of this.blocks) {
      bnr(b.n1, this.X, this.Am);
      if (b.type === "ordinary") { conv(b.w1, this.Am, this.T, 0); bnr(b.n2, this.T, this.U); conv(b.w2, this.U, this.X, 2); continue; }
      conv(b.w1b, this.Am, this.T, 0); bnr(b.n1b, this.T, this.U);
      add("gpool", { oc: b.w1b.L.oc }, this.U, this.G1, null, b.w1b.L.oc);
      add("matvec", { ic: b.w1r.M.ic, oc: b.w1r.M.oc, woff: b.w1r.w }, this.G1, this.G2, null, b.w1r.M.oc);
      conv(b.w1a, this.Am, this.T, 1, this.G2); bnr(b.n2, this.T, this.U); conv(b.w2, this.U, this.X, 2);
    }
    bnr(this.tip, this.X, this.Am);
    const pl = { steps, n: 128 * HW };
    this.cache.set(N, pl); return pl;
  };
  GpuNet.prototype.trunk = function (spatial, gbias, N) { // 한 번에 하나씩(버퍼를 같이 쓰므로)
    const r = (this.q || Promise.resolve()).then(() => this.trunk1(spatial, gbias, N));
    this.q = r.catch(() => {}); return r;
  };
  GpuNet.prototype.trunk1 = async function (spatial, gbias, N) {
    const dev = this.dev, pl = this.plan(N);
    dev.queue.writeBuffer(this.inp, 0, spatial); dev.queue.writeBuffer(this.G2, 0, gbias);
    const enc = dev.createCommandEncoder(), pass = enc.beginComputePass();
    for (const s of pl.steps) { pass.setPipeline(s.pipe); pass.setBindGroup(0, s.bg); pass.dispatchWorkgroups(s.wg); }
    pass.end();
    enc.copyBufferToBuffer(this.Am, 0, this.read, 0, pl.n * 4);
    dev.queue.submit([enc.finish()]);
    await this.read.mapAsync(GPUMapMode.READ, 0, pl.n * 4);
    const out = new Float32Array(this.read.getMappedRange(0, pl.n * 4).slice(0));
    this.read.unmap();
    return out;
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
  //   cand = [[자리, 로짓] …] (둘 수 있는 자리만, 쉼은 -1). lv = 세기 이름("9k" … "5d", "full") 또는 { open, t0, slip, k, floor, w }.
  //   ctx = { board, N, c } (지금 판 · 둘 차례) — 주면 「헛수 거르기」를 함.
  //   처음 open 수: 상위 수(최고의 10% 넘는 수) 가운데 온도 t0 로 흔듦(포석을 판마다 다르게).
  //   그 뒤: 보통은 가장 높은 수. slip 확률로 「한눈팔기」 — 가장 높은 수를 빼고 신경망이 둘째 · 셋째로 꼽은 수(위에서 k 개, 최고의 floor 배 넘는 것)
  //   가운데 확률 비례(w=1)로 고름. 그래서 약한 급수도 「사람이 둘 법한 덜 좋은 수」만 두고 아무 데나 두지 않음.
  //   헛수 거르기(한눈팔 때만): 자기 눈 메우기 · 두 점 이상 자충(단수 자초) · 1선 수(최고의 절반 아래)는 후보에서 뺌. 다 빠지면 가장 높은 수.
  //   (12-02 저녁 바꿈 — 그 전엔 floor .012~.05 · 무게 확률^.5 로 신경망이 거의 안 보는 수까지 자주 골라 1급도 헛수를 둠. 작업내역 12-02 「헛수 거르기」.)
  const LEVELS = {
    full: { open: 30, t0: 0.8, slip: 0, k: 1, floor: 0.1, w: 1, area: 1 },
    // area=1(12-06 QA v0.4.16 긴급): 「처음 open 수는 한눈팔기 없음」을 판 넓이에 맞춰 줄임 — 19줄 30수 = 9줄 7수 · 13줄 14수.
    //   그 전엔 9줄에서도 30수(한 판 60수 남짓의 절반)를 거의 최선으로 두어, 9줄 브라우저 9급이 KataGo 1단과 비김(QA 11판 4-7).
    // 값은 같은 급수 KataGo 사람 흉내와 19줄 6판(흑백 번갈아)으로 맞춤(작업내역 12-02 「헛수 거르기」). 앞 승-패 = 브라우저 AI.
    //   잰 것: 1d .55/3/.10 → 3-3 · 1k .45/3/.12 → 5-1, .7/4/.08 → 3-3 · 3k .85/5/.05 → 3-3 · 5k .65/4/.08 → 6-0, .9/6/.04 → 6-0, 1/7/.03 → 2-4
    //   · 9k .85/6/.05 → 5-1, 1/8/.02 → 2-4.
    //   12-03 덧재기(작업내역 12-03): 5d .15/2/.2 → 2-4 · 4d .25/2/.17 → 2-4 · 3d .35/3/.14 → 4-2 · 2d .45/3/.12 → 6-0, .52/3/.105 → 1-5, .48/3/.11 → 3-3
    //   · 2k .78/4/.065 → 3-3 · 4k .9/5/.045 → 0-6, .86/5/.048 → 5-1, .88/5/.046 → 3-3 · 6k 1/7/.03 → 2-4 · 7k 1/7/.025 → 2-4
    //   · 8k 1/8/.022 → 6-0(KataGo 8급 흉내가 145수쯤 자주 던짐 — 9급보다 약하게 할 수 없어 그대로).
    //   · 5k 12판씩: .95/6/.035 → 2-10, .92/6/.038 → 6-6(12-03 미실행분 세션 — 이 값으로 정함).
    "5d": { slip: 0.15, k: 2, floor: 0.2 },
    "4d": { slip: 0.25, k: 2, floor: 0.17 },
    "3d": { slip: 0.35, k: 3, floor: 0.14 },
    "2d": { slip: 0.48, k: 3, floor: 0.11 },
    "1d": { slip: 0.55, k: 3, floor: 0.1 },
    "1k": { slip: 0.7, k: 4, floor: 0.08 },
    "2k": { slip: 0.78, k: 4, floor: 0.065 },
    "3k": { slip: 0.85, k: 5, floor: 0.05 },
    "4k": { slip: 0.88, k: 5, floor: 0.046 },
    "5k": { slip: 0.92, k: 6, floor: 0.038 },
    "6k": { slip: 1, k: 7, floor: 0.03 },
    "7k": { slip: 1, k: 7, floor: 0.025 },
    "8k": { slip: 1, k: 8, floor: 0.022 },
    "9k": { slip: 1, k: 8, floor: 0.02 },
  };
  // 헛수인가 — c 가 i 에 두면: 자기 눈 메우기 · 두 점 이상(또는 확률 낮은 한 점) 자충 · 1선
  function blunder(i, ctx, rel) {
    const { board, N, c } = ctx, o = 3 - c, x = i % N, y = (i / N) | 0;
    const nbrs = j => { const r = [], jx = j % N, jy = (j / N) | 0; if (jx > 0) r.push(j - 1); if (jx < N - 1) r.push(j + 1); if (jy > 0) r.push(j - N); if (jy < N - 1) r.push(j + N); return r; };
    const ns = nbrs(i);
    if (ns.every(j => board[j] === c)) {                       // 눈 — 대각에 상대 돌이 적으면 진짜 눈
      let bad = 0, n = 0;
      for (const [dx, dy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { const X = x + dx, Y = y + dy; if (X < 0 || Y < 0 || X >= N || Y >= N) continue; n++; if (board[Y * N + X] === o) bad++; }
      if (bad === 0 || (n === 4 && bad === 1)) return true;
    }
    const bd = board.slice(); bd[i] = c;
    const group = s => { const seen = new Set([s]), st = [s], libs = new Set(); while (st.length) { const j = st.pop(); for (const k of nbrs(j)) { if (bd[k] === 0) libs.add(k); else if (bd[k] === bd[s] && !seen.has(k)) { seen.add(k); st.push(k); } } } return { stones: seen, libs }; };
    let cap = 0;
    for (const j of ns) if (bd[j] === o) { const gr = group(j); if (!gr.libs.size) { cap += gr.stones.size; gr.stones.forEach(k => { bd[k] = 0; }); } }
    const me = group(i);
    if (me.libs.size === 1 && !cap && (me.stones.size >= 2 || rel < 0.3)) return true;
    if ((x === 0 || y === 0 || x === N - 1 || y === N - 1) && rel < 0.5) return true;
    return false;
  }
  // 판 크기별 덧씀(12-06): 19줄로 맞춘 값이 그 크기에서 같은 급수 KataGo 와 40~60% 밖이면 여기서 고침. { 13: { "5d": { slip: … } } }
  //   12-06 잰 것(area 고침 뒤, 같은 급수 KataGo 사람 흉내와 흑백 번갈아, 앞 = 브라우저 AI 승-패 · 작업내역 12-06 「급수 보정」):
  //   9줄 9k 5-7 · 1d 5-7 · 5d 5-7(12판씩) → 덧씀 없음. 13줄 1d 5-7(12판) → 그대로, 5d .15 → 9-3 · .30 → 5-3 · .38 → 2-10, 3d .46 → 4-4(8판),
  //   4d 는 그 사이(재지 않음). 19줄처럼 13줄도 KataGo 3~5단 흉내끼리 차가 작아 브라우저 단 값을 좁힘.
  const LEVELS_N = {
    // 13줄 5단(12-06 QA 재측정): .30 에서 QA 3-9 · 12-24, 개발 5-3 → 합 20-36(36%) 약함. .15 는 9-3(강함) → 사이 .24. 4단은 5 · 3단 사이로 .34
    13: { "5d": { slip: 0.24, k: 3, floor: 0.14 }, "4d": { slip: 0.34, k: 3, floor: 0.13 }, "3d": { slip: 0.46, k: 3, floor: 0.12 } }
  };
  function pick(cand, moveNo, lv, rnd, ctx) {
    const L = Object.assign({}, LEVELS.full, typeof lv === "string" ? LEVELS[lv] : lv,
      typeof lv === "string" && ctx && LEVELS_N[ctx.N] && LEVELS_N[ctx.N][lv] || {});
    rnd = rnd || Math.random;
    const mx = Math.max(...cand.map(c => c[1]));
    const pr = cand.map(([i, v]) => [i, Math.exp(v - mx)]), sum = pr.reduce((a, b) => a + b[1], 0);
    pr.forEach(p => { p[1] /= sum; });
    pr.sort((a, b) => b[1] - a[1]);
    const top = { i: pr[0][0], p: pr[0][1] };
    if (top.i === -1) return top;
    let pool;
    const open = L.area && ctx && ctx.N ? Math.round(L.open * ctx.N * ctx.N / 361) : L.open;
    if (moveNo < open) pool = pr.filter(p => p[0] >= 0 && p[1] >= top.p * 0.1).map(([i, p]) => [i, Math.pow(p, 1 / L.t0), p]);
    else if (L.slip > 0 && rnd() < L.slip) {
      pool = pr.slice(1, 1 + L.k).filter(p => p[0] >= 0 && p[1] >= top.p * L.floor);
      if (ctx) pool = pool.filter(p => !blunder(p[0], ctx, p[1] / top.p));
      pool = pool.map(([i, p]) => [i, Math.pow(p, L.w), p]);
    }
    if (!pool || !pool.length) return top;
    let r = rnd() * pool.reduce((a, b) => a + b[1], 0);
    for (const [i, w, p] of pool) { r -= w; if (r <= 0) return { i, p, slip: moveNo >= open }; }
    return { i: pool[0][0], p: pool[0][2] };
  }

  const api = { Net, GpuNet, features, ladderCaptured, LB, LEVELS, LEVELS_N, pick, blunder };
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
          let backend = "cpu";
          if (!d.cpu && root.navigator && navigator.gpu) {
            try { net.gpu = await GpuNet.create(net); backend = "webgpu"; } catch (e) { net.gpuError = String(e && e.message || e); }
          }
          root.postMessage({ cmd: "init", ok: true, backend, gpuError: net.gpuError || null });
        } else if (d.cmd === "eval") { // 여러 국면 한꺼번에(조언 · 해설): poss → [{ policy, pass, win, loss, lead, own }]
          const t0 = Date.now(), res = [];
          for (const p of d.poss) { const f = features(p), r = await net.run(f.S, f.G, p.N, true); res.push({ policy: r.logits, pass: r.pass, win: r.win, loss: r.loss, lead: r.lead, own: r.own }); }
          root.postMessage({ cmd: "eval", id: d.id, res, ms: Date.now() - t0, backend: net.gpu ? "webgpu" : "cpu" });
        } else if (d.cmd === "policy") {
          const t0 = Date.now(), f = features(d.pos), r = await net.run(f.S, f.G, d.pos.N, !!d.value);
          root.postMessage({ cmd: "policy", id: d.id, policy: r.logits, pass: r.pass, win: r.win, lead: r.lead, ms: Date.now() - t0, backend: net.gpu ? "webgpu" : "cpu" });
        }
      } catch (err) { root.postMessage({ cmd: d.cmd, id: d.id, error: String(err && err.message || err) }); }
    };
  }
})(typeof self !== "undefined" ? self : globalThis);
