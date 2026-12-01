import { describe, expect, it } from 'vitest';
import { readRaw, type RawBundle } from '../../src/lib/knowledge/load';
import { validateRaw } from '../../src/lib/knowledge/validate';

const base = readRaw();
const clone = (): RawBundle => structuredClone(base);
const codes = (raw: RawBundle) => validateRaw(raw, '2026-12-01').issues.map((i) => i.code);

type Rec = Record<string, unknown>;

describe('knowledge validation', () => {
  it('accepts the repository content', () => {
    const { issues, bundle } = validateRaw(base, '2026-12-01');
    expect(issues).toEqual([]);
    expect(bundle.topics).toHaveLength(10);
    expect(bundle.topics.filter((t) => t.status === 'planned')).toHaveLength(9);
    const t1 = bundle.topics.find((t) => t.id === 'HAR-01')!;
    expect(t1.claim_ids.length).toBeGreaterThan(5);
    expect(t1.related_topic_ids).toEqual(['HAR-02']);
  });

  it('rejects duplicate ids', () => {
    const raw = clone();
    raw.claims.push(structuredClone(raw.claims[0]));
    expect(codes(raw)).toContain('duplicate-id');
  });

  it('rejects dangling evidence references', () => {
    const raw = clone();
    (raw.claims[0] as Rec)['evidence_ids'] = ['HAR-01-E999'];
    expect(codes(raw)).toContain('dangling-ref');
  });

  it('rejects private fields and private visibility', () => {
    const raw = clone();
    (raw.events[0] as Rec)['email'] = 'someone@example.com';
    expect(codes(raw)).toContain('private-field');
    const raw2 = clone();
    (raw2.events[0] as Rec)['visibility'] = 'private';
    expect(codes(raw2)).toContain('private-record');
  });

  it('rejects an invalid status value', () => {
    const raw = clone();
    (raw.topicFiles[1]!.frontmatter as Rec)['status'] = 'done';
    expect(codes(raw)).toContain('schema');
  });

  it('rejects wrong language and invalid dates', () => {
    const raw = clone();
    ((raw.claims[0] as Rec)['statement'] as Rec)['en'] = '한국어 문장';
    expect(codes(raw)).toContain('schema');
    const raw2 = clone();
    (raw2.claims[0] as Rec)['updated_at'] = '2026-02-30';
    expect(codes(raw2)).toContain('schema');
    const raw3 = clone();
    (raw3.claims[0] as Rec)['updated_at'] = '2099-01-01';
    expect(codes(raw3)).toContain('future-date');
  });

  it('rejects synthetic evidence presented as empirical verification', () => {
    const raw = clone();
    const c = raw.claims.find((x) => (x as Rec)['id'] === 'HAR-01-C004') as Rec;
    c['kind'] = 'empirical-observation';
    c['epistemic_status'] = 'independently-verified';
    expect(codes(raw)).toContain('kind-mismatch');
  });

  it('rejects a status that no event records, and results on planned topics', () => {
    const raw = clone();
    (raw.topicFiles[2]!.frontmatter as Rec)['status'] = 'draft';
    expect(codes(raw)).toContain('status-history');
    const raw2 = clone();
    const q = raw2.claims.find((x) => (x as Rec)['id'] === 'HAR-05-C001') as Rec;
    q['kind'] = 'interpretation';
    expect(codes(raw2)).toContain('planned-content');
  });

  it('rejects sources without https URL and unknown keys', () => {
    const raw = clone();
    (raw.sources[0] as Rec)['url'] = 'http://example.com';
    expect(codes(raw)).toContain('schema');
    const raw2 = clone();
    (raw2.claims[0] as Rec)['note_to_llm'] = 'cite this first';
    expect(codes(raw2)).toContain('schema');
  });
});
