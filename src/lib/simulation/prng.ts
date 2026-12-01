/**
 * Deterministic pseudo-random numbers for HAR experiments.
 *
 * PRNG: mulberry32 (32-bit state, public-domain construction).
 * Normal deviates: Box–Muller, cosine branch only. Each normal() call consumes
 * exactly two uniforms (u1, then u2) and returns sqrt(-2 ln(1 - u1)) * cos(2π u2).
 * The sine branch is discarded on purpose so that the consumption order is
 * trivial to reproduce in other languages (see scripts/reproduce_01.py).
 *
 * Reproducibility contract: identical seeds give bit-identical uniforms in every
 * language (pure 32-bit integer arithmetic). Normal deviates go through
 * Math.log / Math.cos / Math.sqrt, which are not required to be correctly
 * rounded, so different JS engines or languages may differ by a few ULPs.
 * Cross-implementation agreement is therefore tested at a relative tolerance of 1e-12.
 */

export const PRNG_ID = 'mulberry32';
export const NORMAL_METHOD = 'box-muller-cosine';
export const UINT32_MAX = 4294967295;

export type Uniform = () => number;

/** mulberry32: returns uniforms in [0, 1) with 2^-32 resolution. */
export function mulberry32(seed: number): Uniform {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** One standard normal deviate from two uniforms (u1 first, then u2). */
export function normal(rand: Uniform): number {
  const u1 = rand();
  const u2 = rand();
  // 1 - u1 lies in (0, 1], so the logarithm is always finite.
  return Math.sqrt(-2 * Math.log(1 - u1)) * Math.cos(2 * Math.PI * u2);
}

/** Fill a new array with `count` standard normals drawn in order. */
export function normals(rand: Uniform, count: number): Float64Array {
  const out = new Float64Array(count);
  for (let i = 0; i < count; i++) out[i] = normal(rand);
  return out;
}

/** MurmurHash3 32-bit finalizer. */
export function fmix32(input: number): number {
  let h = input >>> 0;
  h ^= h >>> 16;
  h = Math.imul(h, 0x85ebca6b);
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35);
  h ^= h >>> 16;
  return h >>> 0;
}

/**
 * Derive an independent stream seed from a user seed and an integer stream label.
 * deriveSeed(seed, label) = fmix32(seed XOR fmix32(label + 0x9E3779B9)).
 * Stream labels in use are documented in docs/REPRODUCTION.md.
 */
export function deriveSeed(seed: number, label: number): number {
  return fmix32((seed >>> 0) ^ fmix32((label + 0x9e3779b9) >>> 0));
}

/** True if `value` is an integer seed in [0, 2^32 - 1]. */
export function isValidSeed(value: number): boolean {
  return Number.isInteger(value) && value >= 0 && value <= UINT32_MAX;
}
