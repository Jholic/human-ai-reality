import { describe, expect, it } from 'vitest';
import { deriveSeed, mulberry32, normal, normals } from '../../src/lib/simulation/prng';
import { studentTQuantile, studentTCdf, Z_975, logGamma } from '../../src/lib/simulation/stats';
import {
  DEFAULT_LEARNING_PARAMS,
  fitOls,
  generateLearningData,
  oracleSummary,
  runLearningExperiment,
  runSlopeMonteCarlo,
  buildMachine,
  drawShared,
} from '../../src/lib/simulation/linear';
import { requiredSamples, largeSampleRatio, convertCost } from '../../src/lib/simulation/sampling';
import { assertStrictJson, sanitize } from '../../src/lib/json';
import { learningCsv, learningResultsJson, defaultArtifacts } from '../../src/lib/simulation/artifacts';

/** Floating-point tolerance policy (documented in docs/REPRODUCTION.md). */
const REL_TOL = 1e-12;
const rel = (a: number, b: number) => Math.abs(a - b) / Math.max(1e-300, Math.abs(b));

describe('PRNG (mulberry32 + Box–Muller)', () => {
  it('matches the published mulberry32 reference value for seed 42', () => {
    expect(mulberry32(42)()).toBe(0.6011037519201636);
  });

  it('is deterministic for the same seed and differs across seeds', () => {
    const a = normals(mulberry32(7), 50);
    const b = normals(mulberry32(7), 50);
    const c = normals(mulberry32(8), 50);
    expect(Array.from(a)).toEqual(Array.from(b));
    expect(Array.from(a)).not.toEqual(Array.from(c));
  });

  it('each normal consumes exactly two uniforms', () => {
    const r1 = mulberry32(99);
    normal(r1);
    const r2 = mulberry32(99);
    r2();
    r2();
    expect(r1()).toBe(r2());
  });

  it('produces approximately standard normal deviates', () => {
    const v = normals(mulberry32(123), 200_000);
    let m = 0;
    for (const x of v) m += x;
    m /= v.length;
    let s2 = 0;
    for (const x of v) s2 += (x - m) ** 2;
    s2 /= v.length - 1;
    expect(Math.abs(m)).toBeLessThan(0.01);
    expect(Math.abs(s2 - 1)).toBeLessThan(0.015);
  });

  it('accepts the full uint32 seed range and derives distinct streams', () => {
    expect(() => mulberry32(4294967295)()).not.toThrow();
    const seeds = new Set([0, 1, 2, 3, 100_000, 200_000, 200_001].map((l) => deriveSeed(42, l)));
    expect(seeds.size).toBe(7);
  });
});

describe('Student t and normal quantiles', () => {
  it('matches closed forms and reference tables', () => {
    expect(studentTQuantile(0.975, 1)).toBeCloseTo(Math.tan(Math.PI * 0.475), 8);
    expect(studentTQuantile(0.975, 2)).toBeCloseTo(0.95 / Math.sqrt(2 * 0.975 * 0.025), 9);
    expect(studentTQuantile(0.975, 10)).toBeCloseTo(2.228138852, 8);
    expect(studentTQuantile(0.975, 30)).toBeCloseTo(2.042272456, 8);
    expect(studentTQuantile(0.975, 1e7)).toBeCloseTo(Z_975, 5);
    expect(studentTQuantile(0.025, 10)).toBeCloseTo(-2.228138852, 8);
  });
  it('CDF and quantile are inverse', () => {
    for (const df of [3, 7, 58, 118, 998]) {
      const q = studentTQuantile(0.975, df);
      expect(studentTCdf(q, df)).toBeCloseTo(0.975, 10);
    }
  });
  it('logGamma matches factorials', () => {
    expect(logGamma(5)).toBeCloseTo(Math.log(24), 12);
    expect(logGamma(0.5)).toBeCloseTo(Math.log(Math.sqrt(Math.PI)), 12);
  });
});

describe('OLS and oracle quantities', () => {
  it('recovers intercept and slope exactly from noiseless data', () => {
    const x = [-2, -1, 0, 1, 2, 3.5];
    const y = x.map((v) => 0.5 + 1.5 * v);
    const fit = fitOls(x, y);
    expect(fit.status).toBe('ok');
    expect(fit.slope).toBeCloseTo(1.5, 14);
    expect(fit.intercept).toBeCloseTo(0.5, 14);
    expect(fit.rss).toBeCloseTo(0, 20);
  });

  it('hand-computed small example', () => {
    // x = 1,2,3 ; y = 2,3,5 -> xbar=2, ybar=10/3, Sxx=2, Sxy=3, slope=1.5, intercept=1/3
    const fit = fitOls([1, 2, 3], [2, 3, 5]);
    expect(fit.sxx).toBeCloseTo(2, 14);
    expect(fit.slope).toBeCloseTo(1.5, 14);
    expect(fit.intercept).toBeCloseTo(1 / 3, 14);
    const orc = oracleSummary(fit, 0.5);
    expect(orc.se).toBeCloseTo(0.5 / Math.sqrt(2), 14);
    expect(orc.information).toBeCloseTo(2 / 0.25, 12);
    expect(fit.df).toBe(1);
  });

  it('scaling Sxx by k² scales information by k² and oracle SE by 1/k (other things equal)', () => {
    const { z, e } = drawShared(2024, 200);
    for (const k of [0.1, 0.5, 2, 7]) {
      const base = fitOls(buildMachine(z, e, 1, 0.5, 1.5, 0.35).x, buildMachine(z, e, 1, 0.5, 1.5, 0.35).y);
      const m = buildMachine(z, e, k, 0.5, 1.5, 0.35);
      const scaled = fitOls(m.x, m.y);
      const o0 = oracleSummary(base, 0.35);
      const o1 = oracleSummary(scaled, 0.35);
      expect(rel(scaled.sxx as number, (base.sxx as number) * k * k)).toBeLessThan(REL_TOL);
      expect(rel(o1.information as number, (o0.information as number) * k * k)).toBeLessThan(REL_TOL);
      expect(rel(o1.se as number, (o0.se as number) / k)).toBeLessThan(REL_TOL);
    }
  });

  it('guards sigma = 0, constant inputs, too few samples and non-finite input', () => {
    const fit = fitOls([1, 2, 3, 4], [1, 2, 3, 4]);
    const zero = oracleSummary(fit, 0);
    expect(zero.status).toBe('sigma-zero');
    expect(zero.se).toBeNull();
    expect(zero.information).toBeNull();

    const constant = fitOls([0.3, 0.3, 0.3, 0.3], [1, 2, 3, 4]);
    expect(constant.status).toBe('not-identifiable');
    expect(constant.slope).toBeNull();
    expect(oracleSummary(constant, 0.35).status).toBe('not-identifiable');

    const tiny = fitOls([1, 2], [1, 3]);
    expect(tiny.status).toBe('insufficient-data');
    expect(tiny.slope).toBeCloseTo(2, 14);
    expect(tiny.ciResidual).toBeNull();

    expect(fitOls([1], [1]).status).toBe('insufficient-data');
    expect(fitOls([1, Number.NaN, 3], [1, 2, 3]).status).toBe('invalid-input');
    expect(fitOls([1, 2, 3], [1, 2]).status).toBe('invalid-input');
    expect(oracleSummary(fit, -1).status).toBe('invalid-input');
  });

  it('approaches non-identifiability as the spread shrinks below the UI limit (beyond slider range)', () => {
    const p = { ...DEFAULT_LEARNING_PARAMS };
    const results = [1e-2, 1e-4, 1e-8, 1e-12].map((s) => runLearningExperiment({ ...p, sNew: s }));
    // Oracle SE grows exactly as 1/s (common random numbers) while still identifiable.
    const se0 = results[0]!.new.oracle.se as number;
    results.forEach((r, i) => {
      const s = [1e-2, 1e-4, 1e-8, 1e-12][i] as number;
      expect(r.new.fit.status).toBe('ok');
      expect(rel(r.new.oracle.se as number, (se0 * 1e-2) / s)).toBeLessThan(1e-9);
    });
    const exactZero = runLearningExperiment({ ...p, sNew: 0 });
    expect(exactZero.new.fit.status).toBe('not-identifiable');
    expect(exactZero.new.oracle.se).toBeNull();
    expect(exactZero.comparison.seRatio).toBeNull();
    expect(exactZero.comparison.informationRatio).toBe(0);
    const json = learningResultsJson(exactZero);
    expect(() => assertStrictJson(json)).not.toThrow();
  });
});

describe('Learning experiment (Scene 03) with default parameters', () => {
  const r = runLearningExperiment({ ...DEFAULT_LEARNING_PARAMS });

  it('is reproducible for the same seed and settings', () => {
    const again = runLearningExperiment({ ...DEFAULT_LEARNING_PARAMS });
    expect(Array.from(again.data.new.y)).toEqual(Array.from(r.data.new.y));
    expect(again.new.fit.slope).toBe(r.new.fit.slope);
  });

  it('uses common random numbers: x_new = (s_new/s_old) x_old and identical noise', () => {
    const d = generateLearningData({ ...DEFAULT_LEARNING_PARAMS });
    for (let i = 0; i < d.z.length; i++) {
      expect(d.new.x[i]).toBeCloseTo((d.old.x[i] as number) * 0.2, 14);
    }
  });

  it('s_old = 1, s_new = 0.2 gives relative information 0.04 and oracle SE ratio 5', () => {
    expect(rel(r.comparison.informationRatio as number, 0.04)).toBeLessThan(REL_TOL);
    expect(rel(r.comparison.seRatio as number, 5)).toBeLessThan(REL_TOL);
    expect(rel(r.new.fit.sxx as number, (r.old.fit.sxx as number) * 0.04)).toBeLessThan(REL_TOL);
  });

  it('sample-size approximation gives ~25x for a 5x spread reduction', () => {
    expect(largeSampleRatio(1, 0.2)).toBeCloseTo(25, 12);
    expect(requiredSamples(120, 1, 0.2)).toBeCloseTo(1 + 119 * 25, 9);
    expect(requiredSamples(120, 1, 0)).toBeNull();
    expect(convertCost(100, null)).toBeNull();
    expect(convertCost(100, 2.5)).toBe(250);
  });

  it('oracle 95% interval uses z = 1.959964 and residual interval uses t(n−2)', () => {
    const o = r.old;
    const half = (o.oracle.ci![1] - o.oracle.ci![0]) / 2;
    expect(half / (o.oracle.se as number)).toBeCloseTo(1.959963984540054, 12);
    expect(o.fit.df).toBe(118);
    expect(o.fit.tCritical as number).toBeGreaterThan(Z_975);
  });

  it('serializes to CSV whose rows reproduce the fitted slope', () => {
    const csv = learningCsv(r);
    const rows = csv.trim().split('\n');
    expect(rows.length).toBe(DEFAULT_LEARNING_PARAMS.n + 1);
    const header = rows[0]!.split(',');
    const xi = header.indexOf('x_new');
    const yi = header.indexOf('y_new');
    const x = rows.slice(1).map((l) => Number(l.split(',')[xi]));
    const y = rows.slice(1).map((l) => Number(l.split(',')[yi]));
    expect(fitOls(x, y).slope).toBe(r.new.fit.slope);
    expect(csv).not.toMatch(/NaN|Infinity/);
  });
});

describe('Slope Monte Carlo (coverage and spread)', () => {
  it('oracle intervals cover near 95% and the slope spread scales with 1/s', () => {
    const mc = runSlopeMonteCarlo({ ...DEFAULT_LEARNING_PARAMS }, 2000);
    expect(mc.old.oracleCoverage).toBeGreaterThan(0.93);
    expect(mc.old.oracleCoverage).toBeLessThan(0.97);
    expect(mc.new.oracleCoverage).toBeCloseTo(mc.old.oracleCoverage, 12); // identical events under CRN
    expect(mc.new.sdSlope / mc.old.sdSlope).toBeCloseTo(5, 10);
    expect(Math.abs(mc.old.meanSlope - 1.5)).toBeLessThan(4 * (mc.old.sdSlope / Math.sqrt(2000)));
  });
  it('is deterministic', () => {
    const a = runSlopeMonteCarlo({ ...DEFAULT_LEARNING_PARAMS, n: 30 }, 50);
    const b = runSlopeMonteCarlo({ ...DEFAULT_LEARNING_PARAMS, n: 30 }, 50);
    expect(Array.from(a.new.slopes)).toEqual(Array.from(b.new.slopes));
  });
});

describe('JSON safety', () => {
  it('sanitize replaces non-finite numbers and typed arrays', () => {
    const s = sanitize({ a: Number.NaN, b: [Infinity, 1], c: new Float64Array([1, Number.NaN]) });
    expect(s).toEqual({ a: null, b: [null, 1], c: [1, null] });
    expect(() => assertStrictJson('{"a": NaN}')).toThrow();
  });
  it('default artifacts are strict JSON', () => {
    const d = defaultArtifacts();
    expect(() => assertStrictJson(d.learningJson)).not.toThrow();
    expect(() => assertStrictJson(d.transferJson)).not.toThrow();
  });
});
