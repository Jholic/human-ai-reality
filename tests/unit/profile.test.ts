import { describe, expect, it } from 'vitest';
import { readRaw, type RawBundle } from '../../src/lib/knowledge/load';
import { validateRaw, loadKnowledge } from '../../src/lib/knowledge/validate';
import { profileJsonObject, profileMarkdownText, allMachineFiles } from '../../src/lib/knowledge/export';
import { actingCounts, loopRecords, workStatus } from '../../src/lib/knowledge/profile';
import { assertStrictJson } from '../../src/lib/json';

const base = readRaw();
type Rec = Record<string, unknown>;
const prof = (raw: RawBundle) => raw.profile as Rec;
const codes = (mutate: (r: RawBundle) => void) => {
  const raw = structuredClone(base);
  mutate(raw);
  return validateRaw(raw, '2026-12-01').issues.map((i) => i.code);
};

describe('profile validation', () => {
  it('accepts the repository profile', () => {
    expect(validateRaw(base, '2026-12-01').issues).toEqual([]);
  });
  it('rejects a published name while the name is marked not published', () => {
    expect(codes((r) => (prof(r)['display_name'] = 'Someone'))).toContain('profile-privacy');
  });
  it('rejects unknown fields such as an employer name', () => {
    expect(codes((r) => (prof(r)['employer_name'] = 'ACME'))).toContain('schema');
  });
  it('rejects a planned work that points to a non-planned topic and vice versa', () => {
    expect(
      codes((r) => {
        const w = (prof(r)['works'] as Rec[]).find((x) => x['topic_id'] === 'HAR-01')!;
        w['relationship'] = 'planned';
      }),
    ).toContain('profile-status');
    expect(
      codes((r) => {
        const w = (prof(r)['works'] as Rec[]).find((x) => x['topic_id'] === 'HAR-02')!;
        w['relationship'] = 'authored';
      }),
    ).toContain('profile-status');
  });
  it('rejects "demonstrated" without a work the owner authored', () => {
    expect(codes((r) => ((prof(r)['domains'] as Rec[])[0]!['kinds'] = ['demonstrated']))).toContain('profile-claim');
  });
  it('rejects publicly_verified without a source and dangling work references', () => {
    expect(codes((r) => ((prof(r)['principles'] as Rec[])[0]!['assertion_type'] = 'publicly_verified'))).toContain('profile-claim');
    expect(
      codes((r) => {
        ((prof(r)['domains'] as Rec[])[0]!['work_refs'] as Rec[])[0]!['work_id'] = 'har:work:missing';
      }),
    ).toContain('dangling-ref');
  });
  it('requires a review date once owner-approved', () => {
    expect(
      codes((r) => {
        prof(r)['review_status'] = 'owner-approved';
        prof(r)['last_reviewed'] = null;
      }),
    ).toContain('profile-review');
  });
});

describe('profile exports and derived counts', () => {
  const kb = loadKnowledge();
  it('profile.json is strict, omits a null name and matches topic statuses', () => {
    const o = profileJsonObject(kb) as Record<string, unknown>;
    expect('display_name' in o).toBe(false);
    expect(() => assertStrictJson(JSON.stringify(o))).not.toThrow();
    for (const w of kb.profile.works) {
      if (w.topic_id) expect(workStatus(w, kb)).toBe(kb.topics.find((t) => t.id === w.topic_id)!.status);
    }
    expect((o['disclosure'] as Record<string, string>)['employer']).toBe('not-published');
  });
  it('profile.md labels statements as self-described and is listed in the manifest', () => {
    const md = profileMarkdownText(kb);
    expect(md).toMatch(/Self-described profile/);
    expect(md).toContain('not verified credentials');
    expect(allMachineFiles(kb).map((f) => f.path)).toEqual(expect.arrayContaining(['knowledge/profile.md', 'knowledge/profile.json']));
  });
  it('loop and acting counts come from the records', () => {
    const loop = loopRecords(kb);
    expect(loop['decision']!.map((r) => r.id)).toEqual(kb.decisions.map((d) => d.decision_id));
    expect(loop['reality']).toHaveLength(kb.outcomes.length);
    const c = actingCounts(kb);
    expect(c['act']!.count).toBe(kb.actions.filter((a) => a.performed).length);
    expect(c['observe']!.count).toBe(0);
    expect(c['share']!.count).toBe(10);
  });
  it('graph edges from the person to planned topics are "plans", never evidence', () => {
    const g = JSON.parse(
      allMachineFiles(kb)
        .find((f) => f.path === 'knowledge/graph.json')!
        .build(),
    );
    const planned = new Set(kb.topics.filter((t) => t.status === 'planned').map((t) => t.id));
    for (const e of g.edges.filter((x: Record<string, string>) => x['from'] === 'har:person:author' && planned.has(x['to']!))) {
      expect(e.relation).toBe('plans');
    }
  });
});
