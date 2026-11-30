/* 컴퓨터 학원 — 8비트 중앙처리장치(6502 명령 체계) 직접 구현. window.HKCPU (node 에서는 module.exports)
 * 공식 명령 151개 · 플래그 · 십진 모드(NMOS 방식). 비공식 명령은 실행하지 않고 cpu.jam 을 켠다.
 * 검산: docs/hakwon/tools/test_cpu.js
 */
(function (root) {
  "use strict";

  // 명령표: "이름 방식 코드 클럭[p = 쪽 넘으면 +1] …"
  const SRC = [
    "ADC imm 69 2 zp 65 3 zpx 75 4 abs 6D 4 abx 7D 4p aby 79 4p izx 61 6 izy 71 5p",
    "AND imm 29 2 zp 25 3 zpx 35 4 abs 2D 4 abx 3D 4p aby 39 4p izx 21 6 izy 31 5p",
    "ASL acc 0A 2 zp 06 5 zpx 16 6 abs 0E 6 abx 1E 7",
    "BCC rel 90 2", "BCS rel B0 2", "BEQ rel F0 2", "BMI rel 30 2", "BNE rel D0 2", "BPL rel 10 2", "BVC rel 50 2", "BVS rel 70 2",
    "BIT zp 24 3 abs 2C 4", "BRK imp 00 7", "CLC imp 18 2", "CLD imp D8 2", "CLI imp 58 2", "CLV imp B8 2",
    "CMP imm C9 2 zp C5 3 zpx D5 4 abs CD 4 abx DD 4p aby D9 4p izx C1 6 izy D1 5p",
    "CPX imm E0 2 zp E4 3 abs EC 4", "CPY imm C0 2 zp C4 3 abs CC 4",
    "DEC zp C6 5 zpx D6 6 abs CE 6 abx DE 7", "DEX imp CA 2", "DEY imp 88 2",
    "EOR imm 49 2 zp 45 3 zpx 55 4 abs 4D 4 abx 5D 4p aby 59 4p izx 41 6 izy 51 5p",
    "INC zp E6 5 zpx F6 6 abs EE 6 abx FE 7", "INX imp E8 2", "INY imp C8 2",
    "JMP abs 4C 3 ind 6C 5", "JSR abs 20 6",
    "LDA imm A9 2 zp A5 3 zpx B5 4 abs AD 4 abx BD 4p aby B9 4p izx A1 6 izy B1 5p",
    "LDX imm A2 2 zp A6 3 zpy B6 4 abs AE 4 aby BE 4p", "LDY imm A0 2 zp A4 3 zpx B4 4 abs AC 4 abx BC 4p",
    "LSR acc 4A 2 zp 46 5 zpx 56 6 abs 4E 6 abx 5E 7", "NOP imp EA 2",
    "ORA imm 09 2 zp 05 3 zpx 15 4 abs 0D 4 abx 1D 4p aby 19 4p izx 01 6 izy 11 5p",
    "PHA imp 48 3", "PHP imp 08 3", "PLA imp 68 4", "PLP imp 28 4",
    "ROL acc 2A 2 zp 26 5 zpx 36 6 abs 2E 6 abx 3E 7", "ROR acc 6A 2 zp 66 5 zpx 76 6 abs 6E 6 abx 7E 7",
    "RTI imp 40 6", "RTS imp 60 6",
    "SBC imm E9 2 zp E5 3 zpx F5 4 abs ED 4 abx FD 4p aby F9 4p izx E1 6 izy F1 5p",
    "SEC imp 38 2", "SED imp F8 2", "SEI imp 78 2",
    "STA zp 85 3 zpx 95 4 abs 8D 4 abx 9D 5 aby 99 5 izx 81 6 izy 91 6",
    "STX zp 86 3 zpy 96 4 abs 8E 4", "STY zp 84 3 zpx 94 4 abs 8C 4",
    "TAX imp AA 2", "TAY imp A8 2", "TSX imp BA 2", "TXA imp 8A 2", "TXS imp 9A 2", "TYA imp 98 2"
  ];
  const MODES = ["imp", "acc", "imm", "zp", "zpx", "zpy", "abs", "abx", "aby", "ind", "izx", "izy", "rel"];
  const LEN = { imp: 1, acc: 1, imm: 2, zp: 2, zpx: 2, zpy: 2, abs: 3, abx: 3, aby: 3, ind: 3, izx: 2, izy: 2, rel: 2 };
  const OPS = new Array(256).fill(null);   // {name, mode, len, cycles, page}
  const BY_NAME = {};                      // 이름 → {방식: 코드}
  SRC.forEach(line => {
    const t = line.split(" "), name = t[0];
    BY_NAME[name] = {};
    for (let i = 1; i < t.length; i += 3) {
      const mode = t[i], code = parseInt(t[i + 1], 16);
      OPS[code] = { name, mode, len: LEN[mode], cycles: parseInt(t[i + 2], 10), page: /p$/.test(t[i + 2]) };
      BY_NAME[name][mode] = code;
    }
  });
  const NAMES = Object.keys(BY_NAME);
  const MM = new Uint8Array(256), MC = new Uint8Array(256), MP = new Uint8Array(256);
  OPS.forEach((o, c) => { if (!o) return; MM[c] = MODES.indexOf(o.mode); MC[c] = o.cycles; MP[c] = o.page ? 1 : 0; });

  /* 명령별 하는 일. 갈림 명령만 더 쓴 클럭을 돌려준다 */
  const DO = {
    LDA(c, addr, mode) { c.a = c.setNZ(c.read(addr)); },
    LDX(c, addr, mode) { c.x = c.setNZ(c.read(addr)); },
    LDY(c, addr, mode) { c.y = c.setNZ(c.read(addr)); },
    STA(c, addr, mode) { c.write(addr, c.a); },
    STX(c, addr, mode) { c.write(addr, c.x); },
    STY(c, addr, mode) { c.write(addr, c.y); },
    ADC(c, addr, mode) { c.adc(c.read(addr)); },
    SBC(c, addr, mode) { c.sbc(c.read(addr)); },
    AND(c, addr, mode) { c.a = c.setNZ(c.a & c.read(addr)); },
    ORA(c, addr, mode) { c.a = c.setNZ(c.a | c.read(addr)); },
    EOR(c, addr, mode) { c.a = c.setNZ(c.a ^ c.read(addr)); },
    CMP(c, addr, mode) { c.cmp(c.a, c.read(addr)); },
    CPX(c, addr, mode) { c.cmp(c.x, c.read(addr)); },
    CPY(c, addr, mode) { c.cmp(c.y, c.read(addr)); },
    BIT(c, addr, mode) { let v; v = c.read(addr); c.z = (c.a & v) ? 0 : 1; c.n = v >> 7; c.v = v >> 6 & 1; },
    INC(c, addr, mode) { c.write(addr, c.setNZ((c.read(addr) + 1) & 0xff)); },
    DEC(c, addr, mode) { c.write(addr, c.setNZ((c.read(addr) - 1) & 0xff)); },
    INX(c, addr, mode) { c.x = c.setNZ((c.x + 1) & 0xff); },
    INY(c, addr, mode) { c.y = c.setNZ((c.y + 1) & 0xff); },
    DEX(c, addr, mode) { c.x = c.setNZ((c.x - 1) & 0xff); },
    DEY(c, addr, mode) { c.y = c.setNZ((c.y - 1) & 0xff); },
    ASL(c, addr, mode) { if (mode === 1) c.a = c.asl(c.a); else c.write(addr, c.asl(c.read(addr))); },
    LSR(c, addr, mode) { if (mode === 1) c.a = c.lsr(c.a); else c.write(addr, c.lsr(c.read(addr))); },
    ROL(c, addr, mode) { if (mode === 1) c.a = c.rol(c.a); else c.write(addr, c.rol(c.read(addr))); },
    ROR(c, addr, mode) { if (mode === 1) c.a = c.ror(c.a); else c.write(addr, c.ror(c.read(addr))); },
    BCC(c, addr, mode) { return c.branch(!c.c, addr); },
    BCS(c, addr, mode) { return c.branch(c.c, addr); },
    BNE(c, addr, mode) { return c.branch(!c.z, addr); },
    BEQ(c, addr, mode) { return c.branch(c.z, addr); },
    BPL(c, addr, mode) { return c.branch(!c.n, addr); },
    BMI(c, addr, mode) { return c.branch(c.n, addr); },
    BVC(c, addr, mode) { return c.branch(!c.v, addr); },
    BVS(c, addr, mode) { return c.branch(c.v, addr); },
    JMP(c, addr, mode) { c.pc = addr; },
    JSR(c, addr, mode) { let v; v = (c.pc - 1) & 0xffff; c.push(v >> 8); c.push(v & 0xff); c.pc = addr; },
    RTS(c, addr, mode) { let v; v = c.pull(); v |= c.pull() << 8; c.pc = (v + 1) & 0xffff; },
    RTI(c, addr, mode) { let v; c.setP(c.pull()); v = c.pull(); v |= c.pull() << 8; c.pc = v; },
    BRK(c, addr, mode) { c.pc = (c.pc + 1) & 0xffff; c.interrupt(0xfffe, true); },
    PHA(c, addr, mode) { c.push(c.a); },
    PHP(c, addr, mode) { c.push(c.getP(true)); },
    PLA(c, addr, mode) { c.a = c.setNZ(c.pull()); },
    PLP(c, addr, mode) { c.setP(c.pull()); },
    TAX(c, addr, mode) { c.x = c.setNZ(c.a); },
    TAY(c, addr, mode) { c.y = c.setNZ(c.a); },
    TXA(c, addr, mode) { c.a = c.setNZ(c.x); },
    TYA(c, addr, mode) { c.a = c.setNZ(c.y); },
    TSX(c, addr, mode) { c.x = c.setNZ(c.sp); },
    TXS(c, addr, mode) { c.sp = c.x; },
    CLC(c, addr, mode) { c.c = 0; },
    SEC(c, addr, mode) { c.c = 1; },
    CLD(c, addr, mode) { c.d = 0; },
    SED(c, addr, mode) { c.d = 1; },
    CLI(c, addr, mode) { c.i = 0; },
    SEI(c, addr, mode) { c.i = 1; },
    CLV(c) { c.v = 0; },
    NOP(c, addr, mode) {  },
  };
  const FN = OPS.map(o => (o ? DO[o.name] : null));

  /* read(addr) → 0~255, write(addr, value) */
  function CPU(read, write) {
    this.read = read; this.write = write;
    this.a = 0; this.x = 0; this.y = 0; this.sp = 0xff; this.pc = 0;
    this.c = 0; this.z = 0; this.i = 1; this.d = 0; this.v = 0; this.n = 0;
    this.cycles = 0; this.jam = false;
  }
  const P = CPU.prototype;
  P.reset = function () {
    this.a = this.x = this.y = 0; this.sp = 0xff; this.c = this.z = this.d = this.v = this.n = 0; this.i = 1;
    this.jam = false; this.cycles = 0;
    this.pc = this.read(0xfffc) | (this.read(0xfffd) << 8);
  };
  P.getP = function (brk) { return (this.n << 7) | (this.v << 6) | 0x20 | (brk ? 0x10 : 0) | (this.d << 3) | (this.i << 2) | (this.z << 1) | this.c; };
  P.setP = function (p) { this.n = p >> 7 & 1; this.v = p >> 6 & 1; this.d = p >> 3 & 1; this.i = p >> 2 & 1; this.z = p >> 1 & 1; this.c = p & 1; };
  P.push = function (v) { this.write(0x100 + this.sp, v); this.sp = (this.sp - 1) & 0xff; };
  P.pull = function () { this.sp = (this.sp + 1) & 0xff; return this.read(0x100 + this.sp); };
  P.interrupt = function (vector, brk) {
    this.push(this.pc >> 8); this.push(this.pc & 0xff); this.push(this.getP(brk));
    this.i = 1; this.pc = this.read(vector) | (this.read(vector + 1) << 8);
  };
  P.irq = function () { if (!this.i) { this.interrupt(0xfffe, false); this.cycles += 7; } };
  P.nmi = function () { this.interrupt(0xfffa, false); this.cycles += 7; };
  P.setNZ = function (v) { this.n = v >> 7; this.z = v === 0 ? 1 : 0; return v; };

  P.adc = function (m) {
    const a = this.a, c = this.c, bin = a + m + c;
    if (this.d) {
      let lo = (a & 15) + (m & 15) + c;
      if (lo > 9) lo = ((lo + 6) & 15) + 16;
      let r = (a & 0xf0) + (m & 0xf0) + lo;
      this.z = (bin & 0xff) === 0 ? 1 : 0;
      this.n = r >> 7 & 1;
      this.v = (~(a ^ m) & (a ^ r) & 0x80) ? 1 : 0;
      if (r >= 0xa0) r += 0x60;
      this.c = r >= 0x100 ? 1 : 0;
      this.a = r & 0xff;
    } else {
      this.v = (~(a ^ m) & (a ^ bin) & 0x80) ? 1 : 0;
      this.c = bin > 0xff ? 1 : 0;
      this.a = this.setNZ(bin & 0xff);
    }
  };
  P.sbc = function (m) {
    const a = this.a, c = this.c, bin = a - m - (1 - c);
    this.v = ((a ^ m) & (a ^ bin) & 0x80) ? 1 : 0;
    this.c = bin >= 0 ? 1 : 0;
    this.setNZ(bin & 0xff);
    if (this.d) {
      let lo = (a & 15) - (m & 15) - (1 - c);
      if (lo < 0) lo = ((lo - 6) & 15) - 16;
      let r = (a & 0xf0) - (m & 0xf0) + lo;
      if (r < 0) r -= 0x60;
      this.a = r & 0xff;
    } else this.a = bin & 0xff;
  };
  P.cmp = function (r, m) { const t = r - m; this.c = t >= 0 ? 1 : 0; this.setNZ(t & 0xff); };
  P.asl = function (v) { this.c = v >> 7; return this.setNZ((v << 1) & 0xff); };
  P.lsr = function (v) { this.c = v & 1; return this.setNZ(v >> 1); };
  P.rol = function (v) { const r = ((v << 1) | this.c) & 0xff; this.c = v >> 7; return this.setNZ(r); };
  P.ror = function (v) { const r = (v >> 1) | (this.c << 7); this.c = v & 1; return this.setNZ(r); };
  P.branch = function (cond, off) {
    if (!cond) return 0;
    const t = (this.pc + (off < 128 ? off : off - 256)) & 0xffff;
    const extra = (t & 0xff00) !== (this.pc & 0xff00) ? 2 : 1;
    this.pc = t;
    return extra;
  };

  /* 한 명령 실행. 돌려주는 값 = 쓴 클럭(비공식 명령이면 0 이고 jam) */
  P.step = function () {
    const rd = this.read;
    const op = rd(this.pc);
    if (!FN[op]) { this.jam = true; return 0; }
    this.pc = (this.pc + 1) & 0xffff;
    const mode = MM[op];
    let cyc = MC[op], addr = 0, base, z;
    switch (mode) {
      case 2: addr = this.pc; this.pc = (this.pc + 1) & 0xffff; break;                       // imm
      case 3: addr = rd(this.pc); this.pc = (this.pc + 1) & 0xffff; break;                   // zp
      case 4: addr = (rd(this.pc) + this.x) & 0xff; this.pc = (this.pc + 1) & 0xffff; break; // zpx
      case 5: addr = (rd(this.pc) + this.y) & 0xff; this.pc = (this.pc + 1) & 0xffff; break; // zpy
      case 6: case 7: case 8: case 9:
        base = rd(this.pc) | (rd((this.pc + 1) & 0xffff) << 8); this.pc = (this.pc + 2) & 0xffff;
        if (mode === 6) addr = base;
        else if (mode === 9) addr = rd(base) | (rd((base & 0xff00) | ((base + 1) & 0xff)) << 8);   // 쪽 끝 버릇까지
        else { addr = (base + (mode === 7 ? this.x : this.y)) & 0xffff; if (MP[op] && (addr & 0xff00) !== (base & 0xff00)) cyc++; }
        break;
      case 10: z = (rd(this.pc) + this.x) & 0xff; this.pc = (this.pc + 1) & 0xffff; addr = rd(z) | (rd((z + 1) & 0xff) << 8); break; // izx
      case 11: z = rd(this.pc); this.pc = (this.pc + 1) & 0xffff; base = rd(z) | (rd((z + 1) & 0xff) << 8);                        // izy
        addr = (base + this.y) & 0xffff; if (MP[op] && (addr & 0xff00) !== (base & 0xff00)) cyc++; break;
      case 12: addr = rd(this.pc); this.pc = (this.pc + 1) & 0xffff; break;                  // rel
    }
    cyc += FN[op](this, addr, mode) | 0;
    this.cycles += cyc;
    return cyc;
  };

  const api = { CPU, OPS, BY_NAME, NAMES, LEN };
  root.HKCPU = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
