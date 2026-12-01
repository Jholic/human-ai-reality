/**
 * Serializers for HAR-01 synthetic artifacts. The same functions produce the static files
 * under /knowledge/experiments/01/, the "Download current CSV/JSON" buttons, and the
 * output of `npm run reproduce:01`, so every surface carries identical numbers.
 */
import { sanitize, stableJson } from '../json';
import {
  DEFAULT_LEARNING_PARAMS,
  GENERATOR_VERSION,
  modelInfo,
  runLearningExperiment,
  runSlopeMonteCarlo,
  DEFAULT_SLOPE_MC_REPS,
  type LearningParams,
  type LearningResult,
  type MachineResult,
  type SlopeMonteCarloResult,
} from './linear';
import { largeSampleRatio, requiredSamples } from './sampling';
import {
  DEFAULT_TRANSFER_MC_REPS,
  DEFAULT_TRANSFER_PARAMS,
  deltaGrid,
  poolingBreakEven,
  runTransferMonteCarlo,
  runTransferOnce,
  sweepDelta,
  type TransferParams,
} from './transfer';

export const ARTIFACT_SCHEMA_VERSION = '1.0.0';

const CONSUMPTION_ORDER =
  'mulberry32(seed) → n standard normals z_0..z_{n-1}, then n standard normals e_0..e_{n-1}; each normal consumes two uniforms (u1, u2) and returns sqrt(-2 ln(1-u1))·cos(2πu2). Both machines reuse the same z and e (common random numbers).';

function num(v: number): string {
  // Shortest round-trip representation; never NaN/Infinity in generated data.
  if (!Number.isFinite(v)) return '';
  return String(v);
}

export const LEARNING_CSV_COLUMNS = [
  ['i', 'sample index (0-based)', 'integer'],
  ['z', 'standard normal input draw, shared by both machines', 'dimensionless'],
  ['e', 'standard normal noise draw, shared by both machines', 'dimensionless'],
  ['x_old', 'input of the older virtual machine, s_old·z', 'dimensionless'],
  ['y_old', 'observation of the older virtual machine, a + beta·x_old + sigma·e', 'dimensionless'],
  ['x_new', 'input of the improved virtual machine, s_new·z', 'dimensionless'],
  ['y_new', 'observation of the improved virtual machine, a + beta·x_new + sigma·e', 'dimensionless'],
  ['seed', 'unsigned 32-bit seed', 'integer'],
  ['n', 'samples per machine', 'integer'],
  ['a', 'true intercept', 'dimensionless'],
  ['beta', 'true slope', 'dimensionless'],
  ['sigma', 'noise standard deviation', 'dimensionless'],
  ['s_old', 'input spread, older machine', 'dimensionless'],
  ['s_new', 'input spread, improved machine', 'dimensionless'],
  ['generator_version', 'HAR-01 generator version', 'semver'],
] as const;

export function learningCsv(result: LearningResult): string {
  const p = result.params;
  const header = LEARNING_CSV_COLUMNS.map((c) => c[0]).join(',');
  const lines = [header];
  const { z, e, old, new: neu } = result.data;
  for (let i = 0; i < z.length; i++) {
    lines.push(
      [
        i,
        num(z[i] as number),
        num(e[i] as number),
        num(old.x[i] as number),
        num(old.y[i] as number),
        num(neu.x[i] as number),
        num(neu.y[i] as number),
        p.seed,
        p.n,
        num(p.a),
        num(p.beta),
        num(p.sigma),
        num(p.sOld),
        num(p.sNew),
        GENERATOR_VERSION,
      ].join(','),
    );
  }
  return lines.join('\n') + '\n';
}

function machineJson(m: MachineResult) {
  return {
    status: m.fit.status,
    message: m.fit.message ?? m.oracle.message,
    n: m.fit.n,
    x_mean: m.fit.xMean,
    x_min: m.fit.xMin,
    x_max: m.fit.xMax,
    sxx: m.fit.sxx,
    expected_sxx: m.expectedSxx,
    slope_hat: m.fit.slope,
    intercept_hat: m.fit.intercept,
    oracle: {
      assumption: 'sigma known (true noise standard deviation), normal errors, x fixed',
      se: m.oracle.se,
      ci95: m.oracle.ci,
      fisher_information: m.oracle.information,
      status: m.oracle.status,
    },
    residual_based: {
      assumption: 'sigma estimated from residuals, t distribution with n − 2 degrees of freedom',
      df: m.fit.df,
      residual_sd: m.fit.residualSd,
      se: m.fit.seResidual,
      t_critical: m.fit.tCritical,
      ci95: m.fit.ciResidual,
    },
  };
}

export function learningResultsObject(result: LearningResult, mc?: SlopeMonteCarloResult) {
  const p = result.params;
  const ratio = largeSampleRatio(p.sOld, p.sNew);
  return sanitize({
    schema_version: ARTIFACT_SCHEMA_VERSION,
    experiment_id: 'HAR-01-X001',
    data_origin: 'synthetic',
    disclaimer: 'Synthetic data from an explanatory model. Not a measurement of any real machine or process.',
    model: {
      ...modelInfo(),
      equations: [
        'y_i = a + beta * x_i + epsilon_i',
        'x_i = s * z_i',
        'z_i ~ N(0,1), epsilon_i = sigma * e_i, e_i ~ N(0,1), independent',
        'Sxx = sum((x_i - mean(x))^2)',
        'beta_hat = sum((x_i - mean(x))*(y_i - mean(y))) / Sxx',
        'Var(beta_hat | x) = sigma^2 / Sxx',
        'I_beta|a = Sxx / sigma^2',
      ],
      random_number_consumption: CONSUMPTION_ORDER,
    },
    params: {
      seed: p.seed,
      n: p.n,
      a: p.a,
      beta: p.beta,
      sigma: p.sigma,
      s_old: p.sOld,
      s_new: p.sNew,
    },
    results: {
      old_machine: machineJson(result.old),
      new_machine: machineJson(result.new),
      comparison: {
        information_ratio_new_over_old: result.comparison.informationRatio,
        oracle_se_ratio_new_over_old: result.comparison.seRatio,
        spread_ratio_squared: result.comparison.spreadRatioSquared,
        note: 'With common random numbers the realised ratios equal (s_new/s_old)^2 and s_old/s_new up to floating-point rounding.',
      },
      sample_size_approximation: {
        formula: 'n_required(s_new) = 1 + (n − 1)(s_old / s_new)^2, matching E[Sxx] = (n − 1)s^2 of the older design',
        large_sample_ratio: ratio,
        n_required: requiredSamples(p.n, p.sOld, p.sNew),
        caveat: 'Explanatory approximation. E[SE] is not equal to 1/sqrt(E[Sxx]).',
      },
    },
    monte_carlo: mc
      ? {
          reps: mc.reps,
          seed_rule: mc.seedRule,
          old_machine: {
            mean_slope_hat: mc.old.meanSlope,
            sd_slope_hat: mc.old.sdSlope,
            mean_oracle_se: mc.old.meanOracleSe,
            oracle_ci95_coverage: mc.old.oracleCoverage,
            residual_ci95_coverage: mc.old.residualCoverage,
          },
          new_machine: {
            mean_slope_hat: mc.new.meanSlope,
            sd_slope_hat: mc.new.sdSlope,
            mean_oracle_se: mc.new.meanOracleSe,
            oracle_ci95_coverage: mc.new.oracleCoverage,
            residual_ci95_coverage: mc.new.residualCoverage,
          },
        }
      : null,
  });
}

export function learningResultsJson(result: LearningResult, mc?: SlopeMonteCarloResult): string {
  return stableJson(learningResultsObject(result, mc));
}

export function transferResultsObject(p: TransferParams, reps = DEFAULT_TRANSFER_MC_REPS) {
  const once = runTransferOnce(p);
  const mc = runTransferMonteCarlo(p, reps);
  const grid = deltaGrid();
  const sweep = sweepDelta(mc, grid);
  const breakEven = poolingBreakEven(sweep);
  return {
    once,
    mc,
    sweep,
    breakEven,
    object: sanitize({
      schema_version: ARTIFACT_SCHEMA_VERSION,
      experiment_id: 'HAR-01-X002',
      data_origin: 'synthetic',
      disclaimer:
        'Concept check under an explicitly assumed relation beta_new = beta_old + delta. Not a general transfer-learning guarantee and not an industrial control result.',
      model: {
        ...modelInfo(),
        methods: {
          A: 'zero-shot: b_old',
          B: 'new-only: b_new',
          C: 'precision-weighted pooling assuming delta = 0: (b_old/V_old + b_new/V_new)/(1/V_old + 1/V_new)',
        },
        metric: 'squared slope error (b_method − beta_new)^2; Monte Carlo mean over replications',
        streams: 'single run: old = mulberry32(deriveSeed(seed, 1)), new = mulberry32(deriveSeed(seed, 2)); each draws z then e',
      },
      params: {
        seed: p.seed,
        a: p.a,
        beta_old: p.betaOld,
        delta: p.delta,
        beta_new: p.betaOld + p.delta,
        sigma: p.sigma,
        n_old: p.nOld,
        n_new: p.nNew,
        s_old: p.sOld,
        s_new: p.sNew,
      },
      single_run: {
        status: once.status,
        b_old: once.old.fit.slope,
        v_old: once.old.variance,
        b_new: once.new.fit.slope,
        v_new: once.new.variance,
        weights: once.weights,
        pooled_variance: once.pooledVariance,
        estimates: {
          A: once.methods.A.estimate,
          B: once.methods.B.estimate,
          C: once.methods.C.estimate,
        },
        squared_error: {
          A: once.methods.A.squaredError,
          B: once.methods.B.squaredError,
          C: once.methods.C.squaredError,
        },
        conditional_mse: {
          A: once.methods.A.conditionalMse,
          B: once.methods.B.conditionalMse,
          C: once.methods.C.conditionalMse,
        },
      },
      monte_carlo: {
        reps: mc.reps,
        valid_reps: mc.validReps,
        seed_rule: mc.seedRule,
        mse: { A: mc.methods.A.mse, B: mc.methods.B.mse, C: mc.methods.C.mse },
        mc_standard_error: {
          A: mc.methods.A.mcStandardError,
          B: mc.methods.B.mcStandardError,
          C: mc.methods.C.mcStandardError,
        },
        mean_conditional_mse: {
          A: mc.methods.A.meanConditionalMse,
          B: mc.methods.B.meanConditionalMse,
          C: mc.methods.C.meanConditionalMse,
        },
        pooling_break_even_delta: breakEven,
        delta_sweep: sweep,
      },
    }),
  };
}

export function transferSweepCsv(sweep: { delta: number; A: number; B: number; C: number }[], p: TransferParams, reps: number): string {
  const lines = ['delta,mse_A_zero_shot,mse_B_new_only,mse_C_pooled,reps,seed,sigma,n_old,n_new,s_old,s_new,beta_old,generator_version'];
  for (const s of sweep) {
    lines.push(
      [
        num(s.delta),
        num(s.A),
        num(s.B),
        num(s.C),
        reps,
        p.seed,
        num(p.sigma),
        p.nOld,
        p.nNew,
        num(p.sOld),
        num(p.sNew),
        num(p.betaOld),
        GENERATOR_VERSION,
      ].join(','),
    );
  }
  return lines.join('\n') + '\n';
}

export interface DefaultArtifacts {
  learning: LearningResult;
  learningMc: SlopeMonteCarloResult;
  learningCsv: string;
  learningJson: string;
  transfer: ReturnType<typeof transferResultsObject>;
  transferJson: string;
  transferSweepCsv: string;
  transferAtHalf: ReturnType<typeof transferResultsObject>;
  params: { learning: LearningParams; transfer: TransferParams };
}

let cache: DefaultArtifacts | null = null;

/** Build-time default results (seed 42 etc.). Memoized; deterministic. */
export function defaultArtifacts(): DefaultArtifacts {
  if (cache) return cache;
  const learning = runLearningExperiment({ ...DEFAULT_LEARNING_PARAMS });
  const learningMc = runSlopeMonteCarlo({ ...DEFAULT_LEARNING_PARAMS }, DEFAULT_SLOPE_MC_REPS);
  const transfer = transferResultsObject({ ...DEFAULT_TRANSFER_PARAMS });
  const transferAtHalf = transferResultsObject({ ...DEFAULT_TRANSFER_PARAMS, delta: 0.5 });
  cache = {
    learning,
    learningMc,
    learningCsv: learningCsv(learning),
    learningJson: learningResultsJson(learning, learningMc),
    transfer,
    transferJson: stableJson({
      ...(transfer.object as object),
      comparison_case_delta_0_5: (transferAtHalf.object as Record<string, unknown>)['monte_carlo'],
    }),
    transferSweepCsv: transferSweepCsv(transfer.sweep, DEFAULT_TRANSFER_PARAMS, transfer.mc.reps),
    transferAtHalf,
    params: { learning: { ...DEFAULT_LEARNING_PARAMS }, transfer: { ...DEFAULT_TRANSFER_PARAMS } },
  };
  return cache;
}
