#!/usr/bin/env python3
"""Independent stdlib-only re-implementation of the HAR-01 synthetic data generator.

Usage:  python3 reproduce_01.py [--seed 42] [--n 120] [--sigma 0.35] [--s-new 0.2]
Prints a JSON object with the first rows and OLS/oracle results so that the
TypeScript implementation can be cross-checked (tests/unit/python-crosscheck.test.ts).

Model: y = a + beta*x + sigma*e, x = s*z; z, e ~ N(0,1) via mulberry32 + Box-Muller (cosine branch).
Consumption order: n normals for z, then n normals for e; each normal uses two uniforms.
"""
import argparse
import json
import math

MASK = 0xFFFFFFFF


def imul(a, b):
    return ((a & MASK) * (b & MASK)) & MASK


def mulberry32(seed):
    state = seed & MASK

    def rand():
        nonlocal state
        state = (state + 0x6D2B79F5) & MASK
        t = state
        t = imul(t ^ (t >> 15), t | 1)
        t ^= (t + imul(t ^ (t >> 7), t | 61)) & MASK
        t &= MASK
        return ((t ^ (t >> 14)) & MASK) / 4294967296.0

    return rand


def normal(rand):
    u1 = rand()
    u2 = rand()
    return math.sqrt(-2.0 * math.log(1.0 - u1)) * math.cos(2.0 * math.pi * u2)


def ols(x, y):
    n = len(x)
    xm = sum(x) / n
    ym = sum(y) / n
    sxx = sum((xi - xm) ** 2 for xi in x)
    sxy = sum((xi - xm) * (yi - ym) for xi, yi in zip(x, y))
    slope = sxy / sxx
    return {"sxx": sxx, "slope": slope, "intercept": ym - slope * xm}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--seed", type=int, default=42)
    ap.add_argument("--n", type=int, default=120)
    ap.add_argument("--a", type=float, default=0.5)
    ap.add_argument("--beta", type=float, default=1.5)
    ap.add_argument("--sigma", type=float, default=0.35)
    ap.add_argument("--s-old", type=float, default=1.0)
    ap.add_argument("--s-new", type=float, default=0.2)
    args = ap.parse_args()

    rand = mulberry32(args.seed)
    uniforms_probe = [mulberry32(args.seed)() for _ in range(1)]
    z = [normal(rand) for _ in range(args.n)]
    e = [normal(rand) for _ in range(args.n)]
    out = {"seed": args.seed, "n": args.n, "first_uniform": uniforms_probe[0], "z_head": z[:5], "e_head": e[:5]}
    for name, s in (("old", args.s_old), ("new", args.s_new)):
        x = [s * zi for zi in z]
        y = [args.a + args.beta * xi + args.sigma * ei for xi, ei in zip(x, e)]
        fit = ols(x, y)
        fit["oracle_se"] = args.sigma / math.sqrt(fit["sxx"])
        fit["information"] = fit["sxx"] / args.sigma ** 2
        out[name] = fit
    out["information_ratio"] = out["new"]["information"] / out["old"]["information"]
    print(json.dumps(out))


if __name__ == "__main__":
    main()
