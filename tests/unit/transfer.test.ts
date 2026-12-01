import { describe, expect, it } from 'vitest';
import {
  DEFAULT_TRANSFER_PARAMS,
  combine,
  deltaGrid,
  poolingBreakEven,
  runTransferMonteCarlo,
  runTransferOnce,
  simulatePair,
  sweepDelta,
} from '../../src/lib/simulation/transfer';
import { fitOls, oracleSummary, STREAM_LABELS } from '../../src/lib/simulation/linear';
import { deriveSeed } from '../../src/lib/simulation/prng';

const P = { ...DEFAULT_TRANSFER_PARAMS };

describe('Transfer methods A/B/C match their definitions', () => {
  const r = runTransferOnce(P);
  it('A = b_old, B = b_new, C = precision-weighted mean', () => {
    const bOld = r.old.fit.slope as number;
    const bNew = r.new.fit.slope as number;
    const vOld = (oracleSummary(r.old.fit, P.sigma).se as number) ** 2;
    const vNew = (oracleSummary(r.new.fit, P.sigma).se as number) ** 2;
    expect(r.methods.A.estimate).toBe(bOld);
    expect(r.methods.B.estimate).toBe(bNew);
    const pooled = (bOld / vOld + bNew / vNew) / (1 / vOld + 1 / vNew);
    expect(r.methods.C.estimate as number).toBeCloseTo(pooled, 14);
    expect(r.pooledVariance as number).toBeCloseTo(1 / (1 / vOld + 1 / vNew), 16);
    expect(r.weights!.old + r.weights!.new).toBeCloseTo(1, 15);
  });
  it('squared error is measured against beta_new = beta_old + delta', () => {
    const d = runTransferOnce({ ...P, delta: 0.3 });
    expect(d.betaNew).toBeCloseTo(1.8, 15);
    expect(d.methods.A.squaredError as number).toBeCloseTo(((d.methods.A.estimate as number) - 1.8) ** 2, 15);
  });
  it('old and new datasets use independent streams (not common random numbers)', () => {
    const { oldData, newData } = simulatePair(P, deriveSeed(P.seed, STREAM_LABELS.transferOld), deriveSeed(P.seed, STREAM_LABELS.transferNew));
    const zOld = Array.from(oldData.x, (v) => v / P.sOld);
    const zNew = Array.from(newData.x, (v) => v / P.sNew);
    expect(zOld.slice(0, 10)).not.toEqual(zNew.slice(0, 10));
    let c = 0;
    for (let i = 0; i < zOld.length; i++) c += (zOld[i] as number) * (zNew[i] as number);
    expect(Math.abs(c / zOld.length)).toBeLessThan(0.3);
  });
  it('pooling is reported as undefined when sigma = 0 (no NaN)', () => {
    const z = runTransferOnce({ ...P, sigma: 0 });
    expect(z.status).toBe('pooling-undefined');
    expect(z.methods.C.estimate).toBeNull();
    expect(z.methods.A.estimate).toBeCloseTo(1.5, 12);
  });
  it('combine reports not-identifiable when one dataset has constant inputs', () => {
    const bad = fitOls([1, 1, 1, 1], [1, 2, 3, 4]);
    const ok = fitOls([1, 2, 3, 4], [1, 2, 3, 5]);
    expect(combine(bad, ok, 0.35, 0, 1.5).status).toBe('not-identifiable');
  });
});

describe('Monte Carlo: pooling helps when delta = 0 and can hurt under drift', () => {
  it('delta = 0: MSE_C < MSE_B clearly and MSE_C <= MSE_A within tolerance (R = 5000)', () => {
    const mc = runTransferMonteCarlo(P, 5000);
    const { A, B, C } = mc.methods;
    expect(mc.validReps).toBe(5000);
    expect(C.mse).toBeLessThan(B.mse - 5 * Math.hypot(B.mcStandardError, C.mcStandardError));
    expect(C.mse).toBeLessThan(A.mse * 1.05);
    // Monte Carlo mean agrees with the mean conditional MSE (variance + bias^2) within 4 MC standard errors.
    for (const m of [A, B, C]) expect(Math.abs(m.mse - m.meanConditionalMse)).toBeLessThan(4 * m.mcStandardError);
  });
  it('delta = 0.5: pooled estimate is biased and worse than new-only', () => {
    const mc = runTransferMonteCarlo({ ...P, delta: 0.5 }, 1000);
    expect(mc.methods.C.mse).toBeGreaterThan(mc.methods.B.mse * 2);
    expect(mc.methods.A.mse).toBeGreaterThan(0.2);
  });
  it('sweep identity equals a full refit at the same delta', () => {
    const mc0 = runTransferMonteCarlo(P, 200);
    const sweep = sweepDelta(mc0, [0.25]);
    const refit = runTransferMonteCarlo({ ...P, delta: 0.25 }, 200);
    for (const id of ['A', 'B', 'C'] as const) {
      expect(Math.abs(sweep[0]![id] - refit.methods[id].mse) / refit.methods[id].mse).toBeLessThan(1e-9);
    }
  });
  it('finds a finite break-even |delta| on both sides for the default design', () => {
    const mc = runTransferMonteCarlo(P, 300);
    const be = poolingBreakEven(sweepDelta(mc, deltaGrid()));
    expect(be.positive).not.toBeNull();
    expect(be.negative).not.toBeNull();
    expect(be.positive as number).toBeGreaterThan(0.05);
    expect(be.positive as number).toBeLessThan(0.5);
  });
  it('is deterministic for a fixed seed', () => {
    const a = runTransferMonteCarlo(P, 50);
    const b = runTransferMonteCarlo(P, 50);
    expect(a.methods.C.mse).toBe(b.methods.C.mse);
  });
});
