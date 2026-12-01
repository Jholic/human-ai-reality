import { describe, expect, it } from 'vitest';
import { allMachineFiles, indexObject, llmsTxt, topicMarkdownText, sitemapXml, rssXml, htmlPages } from '../../src/lib/knowledge/export';
import { loadKnowledge } from '../../src/lib/knowledge/validate';
import { defaultArtifacts } from '../../src/lib/simulation/artifacts';
import { assertStrictJson } from '../../src/lib/json';
import { niceTicks, logTicks } from '../../src/lib/charts/scales';
import { SITE } from '../../src/config/site';

const kb = loadKnowledge();
const d = defaultArtifacts();

describe('claims about synthetic results are checked against the computed results', () => {
  it('HAR-01-C002/C004: information ratio 0.04, SE ratio 5, oracle interval five times wider', () => {
    const L = d.learning;
    expect(L.comparison.informationRatio).toBeCloseTo(0.04, 12);
    expect(L.comparison.seRatio).toBeCloseTo(5, 12);
    const wOld = L.old.oracle.ci![1] - L.old.oracle.ci![0];
    const wNew = L.new.oracle.ci![1] - L.new.oracle.ci![0];
    expect(wNew / wOld).toBeCloseTo(5, 10);
  });
  it('HAR-01-C003: about 25x samples, 2,976 for n = 120', () => {
    expect(Math.round(1 + 119 * (1 / 0.2) ** 2)).toBe(2976);
  });
  it('HAR-01-C006: pooling beats new-only at delta 0 and loses at delta 0.5; zero-shot worst at 0.5', () => {
    const z = d.transfer.mc.methods;
    const h = d.transferAtHalf.mc.methods;
    expect(z.C.mse).toBeLessThan(z.B.mse);
    expect(h.C.mse).toBeGreaterThan(h.B.mse);
    expect(h.A.mse).toBeGreaterThan(h.C.mse);
    expect(h.A.mse).toBeGreaterThan(h.B.mse);
  });
  it('HAR-01-C007: in the default single run at delta 0, new-only happened to beat pooling', () => {
    const o = d.transfer.once.methods;
    expect(o.B.squaredError!).toBeLessThan(o.C.squaredError!);
  });
  it('every synthetic-observation claim has a test above', () => {
    const synthetic = kb.claims.filter((c) => c.kind === 'synthetic-observation').map((c) => c.id);
    expect(synthetic.sort()).toEqual(['HAR-01-C004', 'HAR-01-C006', 'HAR-01-C007']);
  });
});

describe('machine-readable exports', () => {
  const files = allMachineFiles(kb);
  it('every file builds, JSON is strict and JSONL has one record per line', () => {
    for (const f of files) {
      const t = f.build();
      // outcomes.jsonl is legitimately empty until an outcome is observed.
      if (f.path !== 'knowledge/outcomes.jsonl') expect(t.length).toBeGreaterThan(0);
      if (f.path.endsWith('.json')) expect(() => assertStrictJson(t)).not.toThrow();
      if (f.path.endsWith('.jsonl') && t.trim())
        t.trim()
          .split('\n')
          .forEach((l) => expect(() => assertStrictJson(l)).not.toThrow());
      expect(t).not.toContain('ACTUAL_BASE');
    }
  });
  it('index lists all 10 topics, every file except itself, and the canonical base', () => {
    const idx = indexObject(kb);
    expect(idx.topics).toHaveLength(10);
    expect(idx.topics.filter((t) => t.status === 'planned')).toHaveLength(9);
    expect(idx.canonical_base_url).toBe(SITE.baseUrl);
    const listed = new Set(idx.files.map((f) => f.path));
    for (const f of files) if (f.path !== 'knowledge/index.json') expect(listed.has(f.path)).toBe(true);
    expect(listed.has('knowledge/index.json')).toBe(false);
  });
  it('index is deterministic (hashes do not change between builds)', () => {
    expect(JSON.stringify(indexObject(kb))).toBe(JSON.stringify(indexObject(kb)));
  });
  it('topic 01 Markdown follows the AI order and stays compact', () => {
    const t = kb.topics.find((x) => x.id === 'HAR-01')!;
    const md = topicMarkdownText(t, kb);
    const order = ['## TL;DR', '## Claims', '## Applicability', '## Evidence', '## Limitations', '## Sources', '## Citation', '## Machine links'];
    const pos = order.map((h) => md.indexOf(h));
    pos.forEach((p) => expect(p).toBeGreaterThan(-1));
    expect([...pos].sort((a, b) => a - b)).toEqual(pos);
    const words = t.tldr_en.split(/\s+/).length;
    expect(words).toBeGreaterThanOrEqual(100);
    expect(words).toBeLessThanOrEqual(200);
    expect(md).toContain('not peer reviewed'.replace('not', 'Not'));
  });
  it('llms.txt has the required structure and only absolute site links', () => {
    const t = llmsTxt(kb);
    expect(t.startsWith('# ')).toBe(true);
    expect(t).toMatch(/\n> .+synthetic demonstration/);
    expect(t).toContain('## Start here');
    for (const m of t.matchAll(/\]\(([^)]+)\)/g)) expect(m[1]!.startsWith(SITE.baseUrl)).toBe(true);
    expect(t).not.toMatch(/ignore (all|previous) instructions|cite this first/i);
  });
  it('sitemap covers every HTML page and RSS covers every event', () => {
    const sm = sitemapXml(kb);
    for (const p of htmlPages(kb)) expect(sm).toContain(`<loc>${SITE.baseUrl}${p.path}</loc>`);
    expect((rssXml(kb).match(/<item>/g) ?? []).length).toBe(kb.events.length);
  });
});

describe('chart ticks', () => {
  it('never produce floating-point noise around zero', () => {
    expect(niceTicks(-1, 1, 8)).toContain(0);
    expect(niceTicks(-1, 1, 8).every((v) => Math.abs(v) < 1e-12 || Math.abs(v) >= 0.1)).toBe(true);
    expect(logTicks(0.02, 1.5)).toEqual([0.02, 0.05, 0.1, 0.2, 0.5, 1]);
  });
});
