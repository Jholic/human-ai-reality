/**
 * npm run reproduce:01 [-- --remote]
 * Regenerates the HAR-01 synthetic artifacts with the same simulation code the site uses,
 * writes them to ./reproduction/, prints the key numbers, and compares SHA-256 hashes with the
 * published copies (./dist by default, or the live site with --remote).
 */
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { allMachineFiles } from '../src/lib/knowledge/export';
import { defaultArtifacts } from '../src/lib/simulation/artifacts';
import { absoluteUrl } from '../src/lib/paths';
import { sig, fmt } from '../src/lib/format';

const remote = process.argv.includes('--remote');
/** Documented tolerance for results computed on different platforms (see docs/REPRODUCTION.md). */
const REL_TOL = 1e-12;

function numbersClose(a: number, b: number) {
  return a === b || Math.abs(a - b) <= REL_TOL * Math.max(Math.abs(a), Math.abs(b), 1e-300);
}

/** Compare two files value by value: numbers within REL_TOL, everything else exactly. Returns max relative diff or null if different. */
function numericCompare(name: string, a: string, b: string): number | null {
  let maxRel = 0;
  const cmp = (x: unknown, y: unknown): boolean => {
    if (typeof x === 'number' && typeof y === 'number') {
      if (!numbersClose(x, y)) return false;
      if (x !== y) maxRel = Math.max(maxRel, Math.abs(x - y) / Math.max(Math.abs(x), Math.abs(y)));
      return true;
    }
    if (Array.isArray(x) && Array.isArray(y)) return x.length === y.length && x.every((v, i) => cmp(v, y[i]));
    if (x && y && typeof x === 'object' && typeof y === 'object') {
      const kx = Object.keys(x);
      return kx.length === Object.keys(y).length && kx.every((k) => cmp((x as Record<string, unknown>)[k], (y as Record<string, unknown>)[k]));
    }
    return x === y;
  };
  if (name.endsWith('.json')) return cmp(JSON.parse(a), JSON.parse(b)) ? maxRel : null;
  if (name.endsWith('.csv')) {
    const ra = a.trim().split('\n');
    const rb = b.trim().split('\n');
    const cell = (u: string) => (u !== '' && Number.isFinite(Number(u)) ? Number(u) : u);
    return cmp(
      ra.map((r) => r.split(',').map(cell)),
      rb.map((r) => r.split(',').map(cell)),
    )
      ? maxRel
      : null;
  }
  return null;
}
const OUT = path.resolve('reproduction');
const sha = (b: Buffer | string) => createHash('sha256').update(b).digest('hex');

const d = defaultArtifacts();
const L = d.learning;
console.log('HAR-01 default synthetic run');
console.log(`  params: ${JSON.stringify(d.params.learning)}`);
console.log(`  slope_hat old/new: ${fmt(L.old.fit.slope, 6)} / ${fmt(L.new.fit.slope, 6)}`);
console.log(`  oracle SE old/new: ${fmt(L.old.oracle.se, 6)} / ${fmt(L.new.oracle.se, 6)}`);
console.log(`  information ratio: ${sig(L.comparison.informationRatio, 12)}   oracle SE ratio: ${sig(L.comparison.seRatio, 12)}`);
console.log(
  `  transfer MC (R=${d.transfer.mc.reps}) MSE A/B/C at delta=0: ${sig(d.transfer.mc.methods.A.mse, 5)} / ${sig(d.transfer.mc.methods.B.mse, 5)} / ${sig(d.transfer.mc.methods.C.mse, 5)}`,
);
console.log(`  pooling break-even delta: ${sig(d.transfer.breakEven.negative, 4)} / ${sig(d.transfer.breakEven.positive, 4)}\n`);

const files = allMachineFiles().filter((f) => f.path.startsWith('knowledge/experiments/01/'));
fs.mkdirSync(OUT, { recursive: true });
let mismatches = 0;
let tolerant = 0;
for (const f of files) {
  const content = f.build();
  const name = path.basename(f.path);
  fs.writeFileSync(path.join(OUT, name), content);
  let published: Buffer | null = null;
  let where = '';
  if (remote) {
    const res = await fetch(absoluteUrl(f.path));
    where = `${res.status} ${absoluteUrl(f.path)}`;
    if (res.ok) published = Buffer.from(await res.arrayBuffer());
  } else {
    const p = path.resolve('dist', f.path);
    where = p;
    if (fs.existsSync(p)) published = fs.readFileSync(p);
  }
  const mine = sha(content);
  let status = 'not found';
  let note = '';
  if (published !== null) {
    if (sha(published) === mine) status = 'match';
    else {
      const rel = numericCompare(name, content, published.toString('utf8'));
      if (rel !== null) {
        status = 'equal±tol';
        note = ` bytes differ; all values equal within ${REL_TOL} (max relative difference ${rel.toExponential(2)})`;
        tolerant++;
      } else status = 'MISMATCH';
    }
  }
  if (status === 'MISMATCH' || status === 'not found') mismatches++;
  console.log(`${status.padEnd(9)} ${name.padEnd(24)} sha256 ${mine.slice(0, 16)}…  (${where})${note}`);
}
console.log(`\nWrote ${files.length} files to ${OUT}`);
if (mismatches) {
  console.error(`${mismatches} file(s) did not match the published copy${remote ? '' : ' (run npm run build first, or use --remote)'}`);
  process.exit(1);
}
console.log(
  tolerant
    ? `✓ reproduction matches: ${files.length - tolerant} file(s) byte for byte, ${tolerant} within the documented floating-point tolerance`
    : '✓ reproduction matches the published files byte for byte',
);
