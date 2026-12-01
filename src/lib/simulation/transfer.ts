/**
 * HAR-01 transfer experiment (Scene 05). A concept check, not a transfer-learning guarantee.
 *
 *   beta_new = beta_old + delta
 *   b_old, V_old = sigma²/Sxx_old       (old dataset, oracle variance)
 *   b_new, V_new = sigma²/Sxx_new       (new dataset, oracle variance)
 *   A (zero-shot)         = b_old
 *   B (new-only)          = b_new
 *   C (precision-weighted pooling, assumes delta = 0)
 *       = (b_old/V_old + b_new/V_new) / (1/V_old + 1/V_new)
 *
 * Intercepts are equal for both machines here, but every slope fit estimates its own intercept.
 * The two datasets use independent random streams (unlike Scene 03):
 *   old = mulberry32(deriveSeed(seed, 1)), new = mulberry32(deriveSeed(seed, 2)); each draws z then e.
 * Evaluation metric: squared slope error (b_method − beta_new)², averaged over Monte Carlo replications.
 * Monte Carlo replication r uses deriveSeed(seed, 200000 + 2r) for old and deriveSeed(seed, 200000 + 2r + 1) for new.
 */
import { buildMachine, drawShared, fitOls, oracleSummary, STREAM_LABELS, type OlsFit } from './linear';
import { deriveSeed } from './prng';
import { mean, sampleSd } from './stats';

export interface TransferParams {
  a: number;
  betaOld: number;
  delta: number;
  sigma: number;
  nOld: number;
  nNew: number;
  sOld: number;
  sNew: number;
  seed: number;
}

export const DEFAULT_TRANSFER_PARAMS: Readonly<TransferParams> = Object.freeze({
  a: 0.5,
  betaOld: 1.5,
  delta: 0,
  sigma: 0.35,
  nOld: 120,
  nNew: 120,
  sOld: 1,
  sNew: 0.2,
  seed: 42,
});

export const DEFAULT_TRANSFER_MC_REPS = 300;

export type MethodId = 'A' | 'B' | 'C';

export const METHOD_LABELS: Record<MethodId, { en: string; ko: string }> = {
  A: { en: 'A · zero-shot (old estimate)', ko: 'A · 제로샷(구세대 추정값 그대로)' },
  B: { en: 'B · new-only (re-learn)', ko: 'B · 신규 데이터만으로 재학습' },
  C: { en: 'C · precision-weighted pooling (assumes δ = 0)', ko: 'C · 정밀도 가중 결합(δ = 0 가정)' },
};

export interface MethodEstimate {
  id: MethodId;
  estimate: number | null;
  /** squared slope error (estimate − beta_new)² for this single dataset pair */
  squaredError: number | null;
  /** E[(estimate − beta_new)² | designs] = variance + bias² under the model */
  conditionalMse: number | null;
}

export interface TransferOnceResult {
  status: 'ok' | 'pooling-undefined' | 'not-identifiable';
  message: string | null;
  betaNew: number;
  old: { fit: OlsFit; variance: number | null };
  new: { fit: OlsFit; variance: number | null };
  weights: { old: number; new: number } | null;
  pooledVariance: number | null;
  methods: Record<MethodId, MethodEstimate>;
}

function sq(v: number) {
  return v * v;
}

/** Combine two fitted datasets into the A/B/C estimates. Exported for testing. */
export function combine(oldFit: OlsFit, newFit: OlsFit, sigma: number, delta: number, betaNew: number): TransferOnceResult {
  const vOldS = oracleSummary(oldFit, sigma);
  const vNewS = oracleSummary(newFit, sigma);
  const vOld = vOldS.se !== null ? sq(vOldS.se) : null;
  const vNew = vNewS.se !== null ? sq(vNewS.se) : null;
  const bOld = oldFit.slope;
  const bNew = newFit.slope;

  const A: MethodEstimate = {
    id: 'A',
    estimate: bOld,
    squaredError: bOld !== null ? sq(bOld - betaNew) : null,
    conditionalMse: vOld !== null ? vOld + sq(delta) : null,
  };
  const B: MethodEstimate = {
    id: 'B',
    estimate: bNew,
    squaredError: bNew !== null ? sq(bNew - betaNew) : null,
    conditionalMse: vNew,
  };
  let C: MethodEstimate = { id: 'C', estimate: null, squaredError: null, conditionalMse: null };
  let weights: TransferOnceResult['weights'] = null;
  let pooledVariance: number | null = null;
  let status: TransferOnceResult['status'] = 'ok';
  let message: string | null = null;

  if (bOld === null || bNew === null) {
    status = 'not-identifiable';
    message = 'at least one dataset has Sxx ≈ 0';
  } else if (vOld === null || vNew === null || vOld <= 0 || vNew <= 0) {
    status = 'pooling-undefined';
    message = 'precision weights need positive oracle variances (sigma > 0 and Sxx > 0)';
  } else {
    const pOld = 1 / vOld;
    const pNew = 1 / vNew;
    const wOld = pOld / (pOld + pNew);
    const wNew = pNew / (pOld + pNew);
    weights = { old: wOld, new: wNew };
    pooledVariance = 1 / (pOld + pNew);
    const est = wOld * bOld + wNew * bNew;
    C = {
      id: 'C',
      estimate: est,
      squaredError: sq(est - betaNew),
      // b_pool − beta_new = wOld(b_old − beta_old − delta) + wNew(b_new − beta_new)
      conditionalMse: pooledVariance + sq(wOld * delta),
    };
  }
  return {
    status,
    message,
    betaNew,
    old: { fit: oldFit, variance: vOld },
    new: { fit: newFit, variance: vNew },
    weights,
    pooledVariance,
    methods: { A, B, C },
  };
}

export function simulatePair(p: TransferParams, oldSeed: number, newSeed: number) {
  const betaNew = p.betaOld + p.delta;
  const o = drawShared(oldSeed, p.nOld);
  const w = drawShared(newSeed, p.nNew);
  const oldData = buildMachine(o.z, o.e, p.sOld, p.a, p.betaOld, p.sigma);
  const newData = buildMachine(w.z, w.e, p.sNew, p.a, betaNew, p.sigma);
  return { oldData, newData, betaNew };
}

export function runTransferOnce(
  p: TransferParams,
): TransferOnceResult & { oldData: ReturnType<typeof simulatePair>['oldData']; newData: ReturnType<typeof simulatePair>['newData'] } {
  const { oldData, newData, betaNew } = simulatePair(p, deriveSeed(p.seed, STREAM_LABELS.transferOld), deriveSeed(p.seed, STREAM_LABELS.transferNew));
  const res = combine(fitOls(oldData.x, oldData.y), fitOls(newData.x, newData.y), p.sigma, p.delta, betaNew);
  return { ...res, oldData, newData };
}

export interface MethodMc {
  id: MethodId;
  /** Monte Carlo mean of (b − beta_new)² */
  mse: number;
  /** Monte Carlo standard error of that mean */
  mcStandardError: number;
  /** mean over replications of the conditional MSE (variance + bias²) */
  meanConditionalMse: number;
}

export interface TransferMcResult {
  reps: number;
  validReps: number;
  seedRule: string;
  delta: number;
  methods: Record<MethodId, MethodMc>;
  /** per-replication errors at delta = 0 offset, used for the exact delta sweep */
  perRep: { errOldAtZero: Float64Array; errNew: Float64Array; wOld: Float64Array; vOld: Float64Array; vNew: Float64Array };
}

/**
 * Monte Carlo evaluation. Every replication refits both datasets with the requested delta.
 * The stored per-replication quantities make the delta sweep exact (OLS is linear in y).
 */
export function runTransferMonteCarlo(p: TransferParams, reps = DEFAULT_TRANSFER_MC_REPS): TransferMcResult {
  const errOldAtZero = new Float64Array(reps);
  const errNew = new Float64Array(reps);
  const wOld = new Float64Array(reps);
  const vOld = new Float64Array(reps);
  const vNew = new Float64Array(reps);
  const se: Record<MethodId, number[]> = { A: [], B: [], C: [] };
  const cm: Record<MethodId, number[]> = { A: [], B: [], C: [] };
  let valid = 0;
  for (let r = 0; r < reps; r++) {
    const base = STREAM_LABELS.transferMonteCarloBase + 2 * r;
    const { oldData, newData, betaNew } = simulatePair(p, deriveSeed(p.seed, base), deriveSeed(p.seed, base + 1));
    const res = combine(fitOls(oldData.x, oldData.y), fitOls(newData.x, newData.y), p.sigma, p.delta, betaNew);
    if (res.status !== 'ok' || !res.weights) {
      errOldAtZero[r] = Number.NaN;
      errNew[r] = Number.NaN;
      wOld[r] = Number.NaN;
      vOld[r] = Number.NaN;
      vNew[r] = Number.NaN;
      continue;
    }
    valid++;
    errOldAtZero[r] = (res.old.fit.slope as number) - p.betaOld;
    errNew[r] = (res.new.fit.slope as number) - betaNew;
    wOld[r] = res.weights.old;
    vOld[r] = res.old.variance as number;
    vNew[r] = res.new.variance as number;
    for (const id of ['A', 'B', 'C'] as const) {
      se[id].push(res.methods[id].squaredError as number);
      cm[id].push(res.methods[id].conditionalMse as number);
    }
  }
  const summarize = (id: MethodId): MethodMc => {
    const v = se[id];
    return {
      id,
      mse: v.length ? mean(v) : Number.NaN,
      mcStandardError: v.length > 1 ? sampleSd(v) / Math.sqrt(v.length) : Number.NaN,
      meanConditionalMse: cm[id].length ? mean(cm[id]) : Number.NaN,
    };
  };
  return {
    reps,
    validReps: valid,
    seedRule: `replication r (0-based): old stream deriveSeed(${p.seed}, ${STREAM_LABELS.transferMonteCarloBase} + 2r), new stream deriveSeed(${p.seed}, ${STREAM_LABELS.transferMonteCarloBase} + 2r + 1)`,
    delta: p.delta,
    methods: { A: summarize('A'), B: summarize('B'), C: summarize('C') },
    perRep: { errOldAtZero, errNew, wOld, vOld, vNew },
  };
}

export interface SweepPoint {
  delta: number;
  A: number;
  B: number;
  C: number;
}

/**
 * MSE of A/B/C as a function of delta, using the same replications (common random numbers).
 * For each replication: err_A = e_old − δ, err_B = e_new, err_C = w_old(e_old − δ) + w_new·e_new,
 * where e_old = b_old − beta_old and e_new = b_new − beta_new do not depend on δ.
 */
export function sweepDelta(mc: TransferMcResult, deltas: number[]): SweepPoint[] {
  const { errOldAtZero, errNew, wOld } = mc.perRep;
  return deltas.map((delta) => {
    let a = 0;
    let b = 0;
    let c = 0;
    let k = 0;
    for (let r = 0; r < errOldAtZero.length; r++) {
      const eo = errOldAtZero[r] as number;
      const en = errNew[r] as number;
      const wo = wOld[r] as number;
      if (!Number.isFinite(eo) || !Number.isFinite(en) || !Number.isFinite(wo)) continue;
      const ea = eo - delta;
      a += ea * ea;
      b += en * en;
      const ec = wo * ea + (1 - wo) * en;
      c += ec * ec;
      k++;
    }
    return { delta, A: k ? a / k : Number.NaN, B: k ? b / k : Number.NaN, C: k ? c / k : Number.NaN };
  });
}

/** Smallest |δ| on the grid side where pooled MSE first exceeds new-only MSE (linear interpolation). */
export function poolingBreakEven(points: SweepPoint[]): { negative: number | null; positive: number | null } {
  const find = (pts: SweepPoint[]) => {
    for (let i = 1; i < pts.length; i++) {
      const p0 = pts[i - 1] as SweepPoint;
      const p1 = pts[i] as SweepPoint;
      const d0 = p0.C - p0.B;
      const d1 = p1.C - p1.B;
      if (d0 <= 0 && d1 > 0) return p0.delta + ((p1.delta - p0.delta) * -d0) / (d1 - d0);
    }
    return null;
  };
  const pos = points.filter((p) => p.delta >= 0).sort((x, y) => x.delta - y.delta);
  const neg = points
    .filter((p) => p.delta <= 0)
    .sort((x, y) => y.delta - x.delta)
    .map((p) => ({ ...p, delta: -p.delta }));
  const n = find(neg);
  return { negative: n === null ? null : -n, positive: find(pos) };
}

export function deltaGrid(min = -1, max = 1, count = 81): number[] {
  return Array.from({ length: count }, (_, i) => Math.round((min + ((max - min) * i) / (count - 1)) * 1e6) / 1e6);
}
