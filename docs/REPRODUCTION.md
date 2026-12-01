# Reproducing HAR-01

## Quick start
```sh
npm ci
npm run reproduce:01            # regenerate experiment files into ./reproduction/ and compare SHA-256 with ./dist
npm run reproduce:01 -- --remote   # compare with the files served by the live site instead
python3 scripts/reproduce_01.py --seed 42   # independent re-implementation (stdlib only)
npm run test                    # unit tests incl. the Python cross-check
```

## Random numbers
- **PRNG:** mulberry32, 32-bit state. `t = state += 0x6D2B79F5; t = imul(t ^ t>>>15, t|1); t ^= t + imul(t ^ t>>>7, t|61); return ((t ^ t>>>14)>>>0) / 2^32`.
- **Normal deviates:** Box–Muller, cosine branch only. Each normal consumes two uniforms `u1`, `u2` in that order and
  returns `sqrt(-2 ln(1 − u1)) · cos(2π u2)`; the sine branch is discarded so the consumption order is trivial.
- **Learning dataset (Scene 02/03):** `mulberry32(seed)` → `n` normals for `z`, then `n` normals for `e`.
  Both machines use the same `z` and `e` (common random numbers): `x = s·z`, `y = a + β·x + σ·e`.
- **Stream derivation:** `deriveSeed(seed, label) = fmix32(seed XOR fmix32(label + 0x9E3779B9))` with the MurmurHash3
  finalizer `fmix32`. Labels: transfer old = 1, transfer new = 2; slope Monte Carlo replication r = 100000 + r;
  transfer Monte Carlo replication r = 200000 + 2r (old) and 200000 + 2r + 1 (new).

## Floating-point tolerance
- Uniforms are bit-identical in every language (pure 32-bit integer arithmetic; first value for seed 42 is `0.6011037519201636`).
- Normals use `log`, `cos` and `sqrt`, which are not required to be correctly rounded. Different JavaScript engines or
  languages may differ by a few ULPs. Cross-implementation tests use a relative tolerance of **1e-12**.
- Within one JavaScript engine build on one platform, identical seeds and settings give identical data and results (tested).
- **Observed across platforms (2026-12-01):** files generated on macOS arm64 (Node 24.22.3) and on the GitHub Actions
  Linux x86-64 runner (Node 24) were compared with `npm run reproduce:01 -- --remote`. The raw synthetic dataset
  (`default-data.csv`), `model.md`, `data-dictionary.json` and `reproduce_01.py` were byte-identical. The three files with
  Monte Carlo aggregates (`default-results.json`, `transfer-results.json`, `transfer-sweep.csv`) differed only in the last
  digit of some values: maximum relative difference 3.4 × 10⁻¹⁶. The likely cause is last-bit (ULP) differences of
  `Math.log`/`Math.cos` for some inputs between engine builds; this was not investigated further. `reproduce:01` therefore
  reports `match` (bytes) or `equal±tol` (every value within 1e-12 relative) and fails only on a real mismatch.
- Identities of the model (information ratio = (s_new/s_old)², SE ratio = s_old/s_new under common random numbers) are
  tested at a relative tolerance of 1e-12.

## Monte Carlo
- Scene 03: 400 replications by default; coverage has a binomial standard error of about 1.1 percentage points.
- Scene 05: 300 replications; MSE is reported with its Monte Carlo standard error. The δ sweep reuses the same replications
  and the identity `b_new(δ) = b_new(0) + δ` (OLS is linear in y); a unit test checks it against full refits (1e-9 relative).

## What is not reproduced here
Nothing in HAR-01 comes from a real machine. There is no confidential or field data to reproduce.
