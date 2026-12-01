/**
 * HAR-01 learning experiment: the smallest transparent model.
 *
 *   y_i = a + beta * x_i + epsilon_i,   x_i = s * z_i
 *   z_i ~ N(0, 1), epsilon_i = sigma * e_i, e_i ~ N(0, 1), all independent
 *
 * Both virtual machines share the same z and e (common random numbers), so the
 * only difference between them is the input spread s. Random-number consumption
 * order for one dataset: mulberry32(seed) → n normals for z, then n normals for e.
 *
 * All outputs are computed from the formulas below; nothing is hard-coded.
 *   Sxx = Σ (x_i − x̄)²
 *   beta_hat = Σ (x_i − x̄)(y_i − ȳ) / Sxx
 *   Var(beta_hat | x) = sigma² / Sxx           (oracle: sigma known)
 *   I_beta|a = Sxx / sigma²                     (conditional Fisher information, intercept as nuisance)
 *   oracle 95% CI = beta_hat ± 1.959964 · sigma / √Sxx
 *   residual 95% CI = beta_hat ± t_{0.975, n−2} · s_e / √Sxx,  s_e² = RSS / (n − 2)
 */
import { deriveSeed, mulberry32, normals, NORMAL_METHOD, PRNG_ID } from './prng';
import { mean, sampleSd, studentTQuantile, Z_975 } from './stats';

export const MODEL_ID = 'har-01-independent-linear-observation';
export const GENERATOR_VERSION = '1.0.0';

export interface LearningParams {
  /** intercept a */
  a: number;
  /** true slope beta */
  beta: number;
  /** observation noise standard deviation sigma */
  sigma: number;
  /** sample size per machine */
  n: number;
  /** input spread of the older virtual machine */
  sOld: number;
  /** input spread of the improved virtual machine */
  sNew: number;
  /** unsigned 32-bit seed */
  seed: number;
}

export const DEFAULT_LEARNING_PARAMS: Readonly<LearningParams> = Object.freeze({
  a: 0.5,
  beta: 1.5,
  sigma: 0.35,
  n: 120,
  sOld: 1,
  sNew: 0.2,
  seed: 42,
});

/** UI ranges from the specification. The library itself accepts wider inputs (tested separately). */
export const PARAM_LIMITS = Object.freeze({
  n: { min: 20, max: 1000, step: 1 },
  sNew: { min: 0.02, max: 1.5, step: 0.01 },
  sigma: { min: 0.05, max: 1, step: 0.01 },
  seed: { min: 0, max: 4294967295, step: 1 },
  delta: { min: -1, max: 1, step: 0.01 },
});

/** Stream labels for deriveSeed(). Changing them changes published synthetic data. */
export const STREAM_LABELS = Object.freeze({
  transferOld: 1,
  transferNew: 2,
  slopeMonteCarloBase: 100_000,
  transferMonteCarloBase: 200_000,
});

export type FitStatus = 'ok' | 'not-identifiable' | 'insufficient-data' | 'invalid-input';

export interface OlsFit {
  status: FitStatus;
  message: string | null;
  n: number;
  xMean: number | null;
  yMean: number | null;
  xMin: number | null;
  xMax: number | null;
  sxx: number | null;
  slope: number | null;
  intercept: number | null;
  rss: number | null;
  /** degrees of freedom for the residual-based interval (n − 2) */
  df: number | null;
  residualSd: number | null;
  seResidual: number | null;
  tCritical: number | null;
  ciResidual: [number, number] | null;
}

export type OracleStatus = 'ok' | 'sigma-zero' | 'not-identifiable' | 'invalid-input';

export interface OracleSummary {
  status: OracleStatus;
  message: string | null;
  se: number | null;
  ci: [number, number] | null;
  /** conditional Fisher information about beta with the intercept as nuisance */
  information: number | null;
}

/** Sxx is treated as numerically zero below this bound (all x equal up to rounding). */
export function isNumericallyZeroSxx(sxx: number, n: number, maxAbsX: number): boolean {
  const scale = 16 * Number.EPSILON * Math.max(1, maxAbsX);
  return !(sxx > n * scale * scale);
}

/** Ordinary least squares with an intercept, guarded against degenerate designs. */
export function fitOls(x: ArrayLike<number>, y: ArrayLike<number>): OlsFit {
  const n = x.length;
  const empty: OlsFit = {
    status: 'invalid-input',
    message: null,
    n,
    xMean: null,
    yMean: null,
    xMin: null,
    xMax: null,
    sxx: null,
    slope: null,
    intercept: null,
    rss: null,
    df: null,
    residualSd: null,
    seResidual: null,
    tCritical: null,
    ciResidual: null,
  };
  if (y.length !== n) return { ...empty, message: 'x and y have different lengths' };
  for (let i = 0; i < n; i++) {
    if (!Number.isFinite(x[i] as number) || !Number.isFinite(y[i] as number)) {
      return { ...empty, message: `non-finite value at index ${i}` };
    }
  }
  if (n < 2) return { ...empty, status: 'insufficient-data', message: 'at least 2 observations are required' };

  const xMean = mean(x);
  const yMean = mean(y);
  let sxx = 0;
  let sxy = 0;
  let xMin = Infinity;
  let xMax = -Infinity;
  let maxAbsX = 0;
  for (let i = 0; i < n; i++) {
    const xi = x[i] as number;
    const dx = xi - xMean;
    sxx += dx * dx;
    sxy += dx * ((y[i] as number) - yMean);
    if (xi < xMin) xMin = xi;
    if (xi > xMax) xMax = xi;
    if (Math.abs(xi) > maxAbsX) maxAbsX = Math.abs(xi);
  }
  const base = { ...empty, n, xMean, yMean, xMin, xMax };
  if (isNumericallyZeroSxx(sxx, n, maxAbsX)) {
    return {
      ...base,
      status: 'not-identifiable',
      message: 'inputs are (numerically) constant: Sxx ≈ 0, the slope is not identifiable',
      sxx: 0,
    };
  }
  const slope = sxy / sxx;
  const intercept = yMean - slope * xMean;
  let rss = 0;
  for (let i = 0; i < n; i++) {
    const r = (y[i] as number) - intercept - slope * (x[i] as number);
    rss += r * r;
  }
  if (n < 3) {
    return {
      ...base,
      status: 'insufficient-data',
      message: 'n − 2 = 0 degrees of freedom: residual-based interval undefined',
      sxx,
      slope,
      intercept,
      rss,
    };
  }
  const df = n - 2;
  const residualSd = Math.sqrt(rss / df);
  const seResidual = residualSd / Math.sqrt(sxx);
  const tCritical = studentTQuantile(0.975, df);
  return {
    ...base,
    status: 'ok',
    message: null,
    sxx,
    slope,
    intercept,
    rss,
    df,
    residualSd,
    seResidual,
    tCritical,
    ciResidual: [slope - tCritical * seResidual, slope + tCritical * seResidual],
  };
}

/** Oracle (known sigma) standard error, 95% interval and Fisher information. */
export function oracleSummary(fit: OlsFit, sigma: number): OracleSummary {
  if (!Number.isFinite(sigma) || sigma < 0) {
    return { status: 'invalid-input', message: 'sigma must be a finite non-negative number', se: null, ci: null, information: null };
  }
  if (fit.slope === null || fit.sxx === null || fit.sxx === 0) {
    return { status: 'not-identifiable', message: 'Sxx ≈ 0: information about the slope is zero', se: null, ci: null, information: 0 };
  }
  if (sigma === 0) {
    return {
      status: 'sigma-zero',
      message: 'sigma = 0: Fisher information is unbounded; the oracle interval is not computable',
      se: null,
      ci: null,
      information: null,
    };
  }
  const se = sigma / Math.sqrt(fit.sxx);
  const information = fit.sxx / (sigma * sigma);
  if (!Number.isFinite(se) || !Number.isFinite(information)) {
    return { status: 'invalid-input', message: 'numerical overflow', se: null, ci: null, information: null };
  }
  return { status: 'ok', message: null, se, ci: [fit.slope - Z_975 * se, fit.slope + Z_975 * se], information };
}

export interface MachineData {
  s: number;
  x: Float64Array;
  y: Float64Array;
}

export interface LearningData {
  z: Float64Array;
  e: Float64Array;
  old: MachineData;
  new: MachineData;
}

/** Draw z then e from one mulberry32 stream. */
export function drawShared(seed: number, n: number): { z: Float64Array; e: Float64Array } {
  const rand = mulberry32(seed);
  const z = normals(rand, n);
  const e = normals(rand, n);
  return { z, e };
}

export function buildMachine(z: Float64Array, e: Float64Array, s: number, a: number, beta: number, sigma: number): MachineData {
  const n = z.length;
  const x = new Float64Array(n);
  const y = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    const xi = s * (z[i] as number);
    x[i] = xi;
    y[i] = a + beta * xi + sigma * (e[i] as number);
  }
  return { s, x, y };
}

export function generateLearningData(p: LearningParams): LearningData {
  const { z, e } = drawShared(p.seed, p.n);
  return {
    z,
    e,
    old: buildMachine(z, e, p.sOld, p.a, p.beta, p.sigma),
    new: buildMachine(z, e, p.sNew, p.a, p.beta, p.sigma),
  };
}

export interface MachineResult {
  fit: OlsFit;
  oracle: OracleSummary;
  /** E[Sxx] = (n − 1)s² for independent N(0, s²) inputs */
  expectedSxx: number;
}

export interface LearningResult {
  model: { id: string; generatorVersion: string; prng: string; normal: string };
  params: LearningParams;
  data: LearningData;
  old: MachineResult;
  new: MachineResult;
  comparison: {
    /** I_new / I_old from the realised samples */
    informationRatio: number | null;
    /** SE_new / SE_old (oracle) from the realised samples */
    seRatio: number | null;
    /** (s_new / s_old)² — the value the ratio takes under common random numbers */
    spreadRatioSquared: number | null;
  };
}

export function modelInfo() {
  return { id: MODEL_ID, generatorVersion: GENERATOR_VERSION, prng: PRNG_ID, normal: NORMAL_METHOD };
}

export function runLearningExperiment(params: LearningParams): LearningResult {
  const data = generateLearningData(params);
  const make = (m: MachineData): MachineResult => {
    const fit = fitOls(m.x, m.y);
    return { fit, oracle: oracleSummary(fit, params.sigma), expectedSxx: (params.n - 1) * m.s * m.s };
  };
  const old = make(data.old);
  const neu = make(data.new);
  const iOld = old.oracle.information;
  const iNew = neu.oracle.information;
  const informationRatio = iOld !== null && iNew !== null && iOld > 0 ? iNew / iOld : null;
  const seRatio = old.oracle.se !== null && neu.oracle.se !== null && old.oracle.se > 0 ? neu.oracle.se / old.oracle.se : null;
  const spreadRatioSquared = params.sOld !== 0 ? (params.sNew / params.sOld) ** 2 : null;
  return {
    model: modelInfo(),
    params: { ...params },
    data,
    old,
    new: neu,
    comparison: { informationRatio, seRatio, spreadRatioSquared },
  };
}

export interface SlopeMonteCarloMachine {
  slopes: Float64Array;
  meanSlope: number;
  sdSlope: number;
  /** mean of the per-replication oracle SE σ/√Sxx */
  meanOracleSe: number;
  oracleCoverage: number;
  residualCoverage: number;
  validReplications: number;
}

export interface SlopeMonteCarloResult {
  reps: number;
  seedRule: string;
  old: SlopeMonteCarloMachine;
  new: SlopeMonteCarloMachine;
}

export const DEFAULT_SLOPE_MC_REPS = 400;

/**
 * Monte Carlo over designs and noise. Replication r uses
 * mulberry32(deriveSeed(seed, 100000 + r)), drawing z then e, shared by both machines.
 */
export function runSlopeMonteCarlo(params: LearningParams, reps = DEFAULT_SLOPE_MC_REPS): SlopeMonteCarloResult {
  const acc = () => ({ slopes: new Float64Array(reps), se: 0, oracleHit: 0, residHit: 0, valid: 0 });
  const o = acc();
  const w = acc();
  for (let r = 0; r < reps; r++) {
    const { z, e } = drawShared(deriveSeed(params.seed, STREAM_LABELS.slopeMonteCarloBase + r), params.n);
    for (const [m, s] of [
      [o, params.sOld],
      [w, params.sNew],
    ] as const) {
      const d = buildMachine(z, e, s, params.a, params.beta, params.sigma);
      const fit = fitOls(d.x, d.y);
      const orc = oracleSummary(fit, params.sigma);
      m.slopes[r] = fit.slope ?? Number.NaN;
      if (fit.slope !== null && orc.se !== null && orc.ci) {
        m.valid++;
        m.se += orc.se;
        if (orc.ci[0] <= params.beta && params.beta <= orc.ci[1]) m.oracleHit++;
        if (fit.ciResidual && fit.ciResidual[0] <= params.beta && params.beta <= fit.ciResidual[1]) m.residHit++;
      }
    }
  }
  const finish = (m: ReturnType<typeof acc>): SlopeMonteCarloMachine => {
    const finite = m.slopes.filter((v) => Number.isFinite(v));
    return {
      slopes: m.slopes,
      meanSlope: finite.length ? mean(finite) : Number.NaN,
      sdSlope: finite.length > 1 ? sampleSd(finite) : Number.NaN,
      meanOracleSe: m.valid ? m.se / m.valid : Number.NaN,
      oracleCoverage: m.valid ? m.oracleHit / m.valid : Number.NaN,
      residualCoverage: m.valid ? m.residHit / m.valid : Number.NaN,
      validReplications: m.valid,
    };
  };
  return {
    reps,
    seedRule: `replication r (0-based) uses mulberry32(deriveSeed(${params.seed}, ${STREAM_LABELS.slopeMonteCarloBase} + r)); z then e; shared by both machines`,
    old: finish(o),
    new: finish(w),
  };
}
