/**
 * Derived views of the public profile. Everything counted here comes from the records in src/data;
 * the About page and /knowledge/profile.{md,json} both use these functions, so people and machines
 * see the same numbers.
 */
import type { KnowledgeBundle } from './validate';
import type { ProfileWork } from './schemas';

export const RELATIONSHIP_LABEL: Record<ProfileWork['relationship'], { ko: string; en: string }> = {
  authored: { ko: '직접 작성', en: 'authored by the owner' },
  'designed-and-directed': { ko: '설계·지휘 (구현은 AI)', en: 'designed and directed by the owner; implemented with an AI agent' },
  planned: { ko: '계획 — 결과 없음', en: 'planned; no results yet' },
};

export const KIND_LABEL: Record<string, { ko: string; en: string }> = {
  background: { ko: '배경 (자기 서술)', en: 'background (self-described)' },
  interest: { ko: '관심 분야', en: 'interest' },
  demonstrated: { ko: '공개 작업물로 일부 확인', en: 'partly shown by public work' },
};

export function workStatus(w: ProfileWork, kb: KnowledgeBundle): string {
  if (w.topic_id) return kb.topics.find((t) => t.id === w.topic_id)?.status ?? 'unknown';
  return 'published';
}

export function workById(kb: KnowledgeBundle, id: string): ProfileWork | undefined {
  return kb.profile.works.find((w) => w.id === id);
}

export interface RecordLink {
  id: string;
  label: string;
  href: string;
}

/** Real records behind each step of the Human → AI → Decision → Action → Reality → Learning loop. */
export function loopRecords(kb: KnowledgeBundle): Record<string, RecordLink[]> {
  const ev = (types: string[]) =>
    kb.events.filter((e) => types.includes(e.event_type)).map((e) => ({ id: e.event_id, label: e.summary.ko, href: `timeline/#${e.event_id.toLowerCase()}` }));
  return {
    human: ev(['problem', 'hypothesis']),
    ai: ev(['ai_proposal', 'disagreement']),
    decision: kb.decisions.map((d) => ({ id: d.decision_id, label: d.question.ko, href: `timeline/#${d.decision_id.toLowerCase()}` })),
    action: kb.actions.filter((a) => a.performed).map((a) => ({ id: a.action_id, label: a.description.ko, href: `timeline/#${a.action_id.toLowerCase()}` })),
    reality: kb.outcomes.map((o) => ({ id: o.outcome_id, label: o.expected_vs_actual ?? o.outcome_id, href: 'timeline/' })),
    learning: ev(['learning', 'correction']),
  };
}

export interface StepCount {
  id: string;
  count: number;
  unit: { ko: string; en: string };
  href: string;
}

/** Counts for Explore / Build / Act / Observe / Revise / Share, straight from the archive. */
export function actingCounts(kb: KnowledgeBundle): Record<string, StepCount> {
  const corrections = kb.events.filter((e) => e.event_type === 'correction').length + kb.claims.filter((c) => c.supersedes).length;
  return {
    explore: {
      id: 'explore',
      count: kb.claims.filter((c) => c.kind === 'question' || c.kind === 'hypothesis').length,
      unit: { ko: '공개한 질문·가설', en: 'published questions and hypotheses' },
      href: 'knowledge/claims.jsonl',
    },
    build: {
      id: 'build',
      count: kb.topics.filter((t) => t.status !== 'planned').length,
      unit: { ko: '동작하는 연구 작업물', en: 'working research artefacts' },
      href: 'research/?status=interactive-demo',
    },
    act: { id: 'act', count: kb.actions.filter((a) => a.performed).length, unit: { ko: '기록된 실행', en: 'recorded actions' }, href: 'timeline/' },
    observe: { id: 'observe', count: kb.outcomes.length, unit: { ko: '관측이 끝난 결과', en: 'observed outcomes' }, href: 'timeline/' },
    revise: { id: 'revise', count: corrections, unit: { ko: '정정·수정 기록', en: 'corrections' }, href: 'method/#corrections' },
    share: { id: 'share', count: kb.topics.filter((t) => t.published_at).length, unit: { ko: '공개한 주제', en: 'published topics' }, href: 'research/' },
  };
}

/** Record types and how they link, with real counts (Why publish). */
export function recordCounts(kb: KnowledgeBundle) {
  return {
    claims: kb.claims.length,
    evidence: kb.evidence.length,
    sources: kb.sources.length,
    decisions: kb.decisions.length,
    actions: kb.actions.filter((a) => a.performed).length,
    outcomes: kb.outcomes.length,
    corrections: kb.events.filter((e) => e.event_type === 'correction').length,
    events: kb.events.length,
  };
}
