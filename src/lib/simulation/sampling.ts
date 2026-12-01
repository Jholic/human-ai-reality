/**
 * Sample-size approximations for HAR-01 (Scene 04).
 *
 * For independent inputs x ~ N(0, s²): E[Sxx] = (n − 1)s².
 * Matching the *expected* Sxx of a reference design (n_ref, s_ref) with spread s requires
 *   n(s) = 1 + (n_ref − 1)(s_ref / s)²,
 * so for large samples the ratio n(s)/n_ref ≈ (s_ref / s)². This is an explanatory
 * approximation: E[SE] ≠ 1/√E[Sxx], and realised samples are computed exactly elsewhere.
 */

export function expectedSxx(n: number, s: number): number {
  return (n - 1) * s * s;
}

/** Large-sample ratio (s_ref / s)²; null when s ≤ 0 (no information from normal operation). */
export function largeSampleRatio(sRef: number, s: number): number | null {
  if (!(s > 0) || !(sRef > 0)) return null;
  return (sRef / s) ** 2;
}

/** Samples needed to match the expected Sxx of the reference design; null when s ≤ 0. */
export function requiredSamples(nRef: number, sRef: number, s: number): number | null {
  if (!(s > 0) || !(sRef > 0) || !(nRef >= 2)) return null;
  return 1 + (nRef - 1) * (sRef / s) ** 2;
}

/** Relative information per sample of spread s compared with spread sRef: (s / s_ref)². */
export function relativeInformationPerSample(sRef: number, s: number): number | null {
  if (!(sRef > 0) || !(s >= 0)) return null;
  return (s / sRef) ** 2;
}

/** Log-spaced grid, inclusive of both ends. */
export function logGrid(min: number, max: number, count: number): number[] {
  const out: number[] = [];
  const lmin = Math.log10(min);
  const lmax = Math.log10(max);
  for (let i = 0; i < count; i++) out.push(10 ** (lmin + ((lmax - lmin) * i) / (count - 1)));
  return out;
}

export interface CostAssumptions {
  /** user-entered cost per normal-operation sample (any currency); null when not provided */
  costPerNormalSample: number | null;
  /** user-entered cost per deliberate-excitation sample; null when not provided */
  costPerExperimentSample: number | null;
}

/** Converts sample counts to totals only when the user supplied the assumption. */
export function convertCost(samples: number | null, unitCost: number | null): number | null {
  if (samples === null || unitCost === null || !Number.isFinite(unitCost) || unitCost < 0) return null;
  return samples * unitCost;
}
