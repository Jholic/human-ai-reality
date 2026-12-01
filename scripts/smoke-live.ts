/**
 * npm run smoke:live — HTTP smoke test of the deployed site (or E2E_BASE_URL).
 * Prints status and the Content-Type header actually returned by the host for each URL.
 */
import { SITE } from '../src/config/site';

const base = process.env['E2E_BASE_URL'] ?? SITE.baseUrl;
const checks: { path: string; expect: number; contains?: string }[] = [
  { path: '', expect: 200, contains: 'HUMAN' },
  { path: 'research/', expect: 200, contains: '연구 주제' },
  { path: 'research/01-learning-paradox/', expect: 200, contains: 'data-testid="info-ratio">0.04' },
  { path: 'research/01-learning-paradox/#claim-har-01-c003', expect: 200 },
  { path: 'research/10-when-to-reject-ai/', expect: 200, contains: 'planned' },
  { path: 'timeline/', expect: 200 },
  { path: 'method/', expect: 200 },
  { path: 'about/', expect: 200 },
  { path: 'for-ai/', expect: 200 },
  { path: 'llms.txt', expect: 200, contains: '# Human × AI × Reality' },
  { path: 'knowledge/index.json', expect: 200, contains: '"canonical_base_url"' },
  { path: 'knowledge/graph.json', expect: 200 },
  { path: 'knowledge/claims.jsonl', expect: 200, contains: 'HAR-01-C001' },
  { path: 'knowledge/events.jsonl', expect: 200 },
  { path: 'knowledge/outcomes.jsonl', expect: 200 },
  { path: 'knowledge/topics/01-learning-paradox.md', expect: 200, contains: '## TL;DR' },
  { path: 'knowledge/topics/01-learning-paradox.json', expect: 200 },
  { path: 'knowledge/experiments/01/', expect: 200 },
  { path: 'knowledge/experiments/01/default-data.csv', expect: 200, contains: 'i,z,e,x_old' },
  { path: 'knowledge/experiments/01/default-results.json', expect: 200 },
  { path: 'knowledge/schema/claim.schema.json', expect: 200 },
  { path: 'sitemap.xml', expect: 200, contains: '<urlset' },
  { path: 'rss.xml', expect: 200, contains: '<rss' },
  { path: 'og/har-og.png', expect: 200 },
  { path: 'research/99-does-not-exist/', expect: 404 },
];

let failed = 0;
for (const c of checks) {
  const url = base + c.path;
  const res = await fetch(url, { redirect: 'follow' });
  const body = c.contains ? await res.text() : '';
  const ok = res.status === c.expect && (!c.contains || body.includes(c.contains));
  if (!ok) failed++;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${res.status} ${(res.headers.get('content-type') ?? '-').padEnd(34)} ${url}`);
}
if (failed) {
  console.error(`\n${failed} check(s) failed`);
  process.exit(1);
}
console.log(`\n✓ ${checks.length} live checks passed for ${base}`);
