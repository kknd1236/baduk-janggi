"""브라우저 AI 용 작은 신경망 바꾸기 — KataGo 텍스트 모델(.txt.gz, 모델 판 8)을 화면이 읽기 쉬운 두 파일로.

    python -I docs/baduk/tools/katago_small_convert.py engine/katago-small/g170e-b10c128-s1141046784-d204142634.txt.gz

→ docs/hall/play_net.bin  (모든 수를 float16 으로, 파일에 나온 차례 그대로)
  docs/hall/play_net.json (층 모양 · 위치)

몸통(trunk) · 정책 머리(policy head) · 가치 머리(value head: 승률 · 집 차이 · 영역)를 모두 싣는다.
(11-28 가치 머리 더함 — 대국실 형세판단 · AI 조언 · 해설을 KataGo 없이도 하려고.)
합성곱 수의 차례는 KataGo 텍스트 꼴 그대로 [y][x][입력][출력], 행렬곱은 [입력][출력].
"""
import gzip
import json
import os
import struct
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.abspath(os.path.join(HERE, "..", "..", "hall"))


class Reader:
    def __init__(self, path):
        self.lines = [l.strip() for l in gzip.open(path, "rt").read().split("\n")]
        self.i = 0
        self.vals = []

    def line(self):
        while self.lines[self.i] == "":
            self.i += 1
        s = self.lines[self.i]
        self.i += 1
        return s

    def word(self):
        return self.line()

    def num(self):
        return float(self.line())

    def int(self):
        return int(self.line())

    def floats(self, n):
        out = []
        while len(out) < n:
            out.extend(float(x) for x in self.line().split())
        if len(out) != n:
            raise ValueError("수 개수가 맞지 않음 %d != %d (줄 %d)" % (len(out), n, self.i))
        off = len(self.vals)
        self.vals.extend(out)
        return off

    def expect(self, suffix):
        w = self.word()
        if not w.endswith(suffix):
            raise ValueError("%s 를 기대했는데 %s (줄 %d)" % (suffix, w, self.i))
        return w

    def conv(self, suffix):
        name = self.expect(suffix)
        ky, kx, ic, oc, dy, dx = (self.int() for _ in range(6))
        return {"name": name, "ky": ky, "kx": kx, "ic": ic, "oc": oc, "off": self.floats(ky * kx * ic * oc)}

    def bn(self, suffix):
        name = self.expect(suffix)
        c = self.int()
        eps = self.num()
        has_scale = self.int()
        has_bias = self.int()
        d = {"name": name, "c": c, "eps": eps, "mean": self.floats(c), "var": self.floats(c)}
        d["scale"] = self.floats(c) if has_scale else None
        d["bias"] = self.floats(c) if has_bias else None
        return d

    def act(self, suffix):
        self.expect(suffix)

    def matmul(self, suffix):
        name = self.expect(suffix)
        ic, oc = self.int(), self.int()
        return {"name": name, "ic": ic, "oc": oc, "off": self.floats(ic * oc)}

    def bias(self, suffix):
        name = self.expect(suffix)
        c = self.int()
        return {"name": name, "c": c, "off": self.floats(c)}


def main():
    src = sys.argv[1]
    r = Reader(src)
    name = r.word()
    version = r.int()
    in_c, g_c = r.int(), r.int()
    if version != 8:
        raise SystemExit("모델 판 8 만 압니다(이 모델은 %d)" % version)
    r.expect("trunk")
    nblocks = r.int()
    trunk_c, mid_c, reg_c, dil_c, gp_c = (r.int() for _ in range(5))
    model = {"name": name, "version": version, "inC": in_c, "gC": g_c, "trunkC": trunk_c,
             "conv1": r.conv("conv1"), "ginput": r.matmul("ginputw"), "blocks": []}
    for _ in range(nblocks):
        kind = r.word()
        r.word()  # 블록 이름
        if kind == "ordinary_block":
            b = {"type": "ordinary", "norm1": r.bn("/norm1")}
            r.act("/actv1")
            b["w1"] = r.conv("/w1")
            b["norm2"] = r.bn("/norm2")
            r.act("/actv2")
            b["w2"] = r.conv("/w2")
        elif kind == "gpool_block":
            b = {"type": "gpool", "norm1": r.bn("/norm1")}
            r.act("/actv1")
            b["w1a"] = r.conv("/w1a")
            b["w1b"] = r.conv("/w1b")
            b["norm1b"] = r.bn("/norm1b")
            r.act("/actv1b")
            b["w1r"] = r.matmul("/w1r")
            b["norm2"] = r.bn("/norm2")
            r.act("/actv2")
            b["w2"] = r.conv("/w2")
        else:
            raise SystemExit("모르는 블록: " + kind)
        model["blocks"].append(b)
    model["tipNorm"] = r.bn("trunk/norm")
    r.act("trunk/actv")
    r.expect("policyhead")
    p = {"p1": r.conv("p1/intermediate_conv/w"), "g1": r.conv("g1/w"), "g1norm": r.bn("g1/norm")}
    r.act("g1/actv")
    p["g2"] = r.matmul("matmulg2w")
    p["p1norm"] = r.bn("p1/norm")
    r.act("p1/actv")
    p["p2"] = r.conv("p2/w")
    p["pass"] = r.matmul("matmulpass")
    model["policy"] = p
    r.expect("valuehead")
    v = {"v1": r.conv("v1/w"), "v1norm": r.bn("v1/norm")}
    r.act("v1/actv")
    v["v2"] = r.matmul("v2/w")
    v["v2b"] = r.bias("v2/b")
    r.act("v2/actv")
    v["v3"] = r.matmul("v3/w")
    v["v3b"] = r.bias("v3/b")
    v["sv3"] = r.matmul("sv3/w")
    v["sv3b"] = r.bias("sv3/b")
    v["own"] = r.conv("vownership/w")
    model["value"] = v
    model["count"] = len(r.vals)

    with open(os.path.join(OUT, "play_net.bin"), "wb") as f:
        step = 1 << 16
        for k in range(0, len(r.vals), step):
            chunk = r.vals[k:k + step]
            f.write(struct.pack("<%de" % len(chunk), *chunk))
    with open(os.path.join(OUT, "play_net.json"), "w", encoding="utf-8") as f:
        json.dump(model, f, ensure_ascii=False, separators=(",", ":"))
    print("%s: 수 %d 개 → play_net.bin %.1fMB" % (name, len(r.vals), len(r.vals) * 2 / 1048576))


if __name__ == "__main__":
    main()
