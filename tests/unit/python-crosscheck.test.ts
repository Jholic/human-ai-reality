import { execFileSync } from 'node:child_process';
import { describe, expect, it } from 'vitest';
import { DEFAULT_LEARNING_PARAMS, runLearningExperiment } from '../../src/lib/simulation/linear';

function python(): string | null {
  for (const bin of ['python3', 'python']) {
    try {
      execFileSync(bin, ['--version'], { stdio: 'ignore' });
      return bin;
    } catch {
      /* try next */
    }
  }
  return null;
}

const bin = python();
const rel = (a: number, b: number) => Math.abs(a - b) / Math.max(1e-300, Math.abs(b));

describe.skipIf(!bin)('Independent Python re-implementation (scripts/reproduce_01.py)', () => {
  for (const seed of [42, 0, 4294967295, 123456789]) {
    it(`agrees with TypeScript for seed ${seed} within 1e-12 relative`, () => {
      const out = JSON.parse(execFileSync(bin as string, ['-I', 'scripts/reproduce_01.py', '--seed', String(seed)], { encoding: 'utf8' }));
      const ts = runLearningExperiment({ ...DEFAULT_LEARNING_PARAMS, seed });
      out.z_head.forEach((z: number, i: number) => expect(rel(ts.data.z[i] as number, z)).toBeLessThan(1e-12));
      out.e_head.forEach((e: number, i: number) => expect(rel(ts.data.e[i] as number, e)).toBeLessThan(1e-12));
      expect(rel(ts.old.fit.slope as number, out.old.slope)).toBeLessThan(1e-12);
      expect(rel(ts.new.fit.slope as number, out.new.slope)).toBeLessThan(1e-12);
      expect(rel(ts.new.oracle.se as number, out.new.oracle_se)).toBeLessThan(1e-12);
      expect(rel(ts.comparison.informationRatio as number, out.information_ratio)).toBeLessThan(1e-12);
    });
  }
});
