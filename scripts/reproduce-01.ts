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
  const status = published === null ? 'not found' : sha(published) === mine ? 'match' : 'MISMATCH';
  if (status !== 'match') mismatches++;
  console.log(`${status.padEnd(9)} ${name.padEnd(24)} sha256 ${mine.slice(0, 16)}…  (${where})`);
}
console.log(`\nWrote ${files.length} files to ${OUT}`);
if (mismatches) {
  console.error(`${mismatches} file(s) did not match the published copy${remote ? '' : ' (run npm run build first, or use --remote)'}`);
  process.exit(1);
}
console.log('✓ reproduction matches the published files byte for byte');
