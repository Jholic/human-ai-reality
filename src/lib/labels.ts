/** Human-readable labels and definitions for every enum in the schema (used by pages and the For AI dictionary). */
import type { LocalizedText } from './knowledge/schemas';

type Dict = Record<string, { label: LocalizedText; definition: LocalizedText }>;

export const STATUS: Dict = {
  planned: {
    label: { ko: '계획됨', en: 'Planned' },
    definition: { ko: '질문과 기록 계획만 공개됨. 데이터·실행·결과 없음.', en: 'Question and recording plan only. No data, actions or results.' },
  },
  draft: {
    label: { ko: '초안', en: 'Draft' },
    definition: { ko: '본문 초안이 있으나 근거 연결이 완성되지 않음.', en: 'A draft exists but evidence links are incomplete.' },
  },
  'interactive-demo': {
    label: { ko: '인터랙티브 데모', en: 'Interactive demo' },
    definition: {
      ko: '수식과 합성 데이터로 원리를 시연함. 실제 관측 근거 아님.',
      en: 'Demonstrates a principle with formulas and synthetic data. Not observational evidence.',
    },
  },
  'evidence-collected': {
    label: { ko: '근거 수집됨', en: 'Evidence collected' },
    definition: {
      ko: '공개 승인된 실제 관측 또는 공개 자료가 연결됨. 독립 검토 전.',
      en: 'Approved real observations or public data are linked. Not yet independently reviewed.',
    },
  },
  'independently-reviewed': {
    label: { ko: '독립 검토됨', en: 'Independently reviewed' },
    definition: { ko: '외부 검토 기록이 근거로 연결됨.', en: 'An external review record is linked as evidence.' },
  },
  archived: {
    label: { ko: '보관됨', en: 'Archived' },
    definition: { ko: '더 이상 갱신하지 않음. 기록은 유지.', en: 'No longer updated; records are kept.' },
  },
};

export const CLAIM_KIND: Dict = {
  question: { label: { ko: '질문', en: 'Question' }, definition: { ko: '답이 아직 없는 연구 질문.', en: 'An open research question.' } },
  hypothesis: { label: { ko: '가설', en: 'Hypothesis' }, definition: { ko: '검증 전의 주장.', en: 'A claim not yet tested.' } },
  'derived-result': {
    label: { ko: '유도 결과', en: 'Derived result' },
    definition: { ko: '명시한 가정 아래 수학적으로 유도된 결과.', en: 'Follows mathematically from stated assumptions.' },
  },
  'synthetic-observation': {
    label: { ko: '합성 관측', en: 'Synthetic observation' },
    definition: { ko: '합성 데이터 시뮬레이션에서 관찰된 결과. 현실 근거 아님.', en: 'Observed in a synthetic simulation. Not evidence about reality.' },
  },
  'empirical-observation': {
    label: { ko: '실제 관측', en: 'Empirical observation' },
    definition: { ko: '공개 승인된 실제 데이터에서 관측된 결과.', en: 'Observed in approved real data.' },
  },
  interpretation: { label: { ko: '해석', en: 'Interpretation' }, definition: { ko: '편집적 해석.', en: 'An editorial interpretation.' } },
};

export const EPISTEMIC: Dict = {
  proposed: { label: { ko: '제안됨', en: 'Proposed' }, definition: { ko: '근거 없이 제안된 상태.', en: 'Put forward without supporting evidence.' } },
  'derived-under-assumptions': {
    label: { ko: '가정하 유도', en: 'Derived under assumptions' },
    definition: { ko: '가정이 성립할 때만 참.', en: 'True only if the assumptions hold.' },
  },
  'illustrated-by-simulation': {
    label: { ko: '시뮬레이션 예시', en: 'Illustrated by simulation' },
    definition: { ko: '합성 데이터로 보여준 예시.', en: 'Shown with synthetic data.' },
  },
  'observed-unreviewed': {
    label: { ko: '관측·미검토', en: 'Observed, unreviewed' },
    definition: { ko: '실제 관측되었으나 독립 검토 전.', en: 'Observed in reality, not independently reviewed.' },
  },
  'independently-verified': {
    label: { ko: '독립 검증됨', en: 'Independently verified' },
    definition: { ko: '독립 검토 근거가 있음.', en: 'Backed by an independent review record.' },
  },
  contradicted: { label: { ko: '반박됨', en: 'Contradicted' }, definition: { ko: '반례나 새 근거로 반박됨.', en: 'Contradicted by counter-evidence.' } },
  withdrawn: { label: { ko: '철회됨', en: 'Withdrawn' }, definition: { ko: '저자가 철회함. 기록은 유지.', en: 'Withdrawn by the author; record kept.' } },
};

export const EVIDENCE_TYPE: Dict = {
  derivation: { label: { ko: '유도', en: 'Derivation' }, definition: { ko: '수식 유도와 그 가정.', en: 'Mathematical derivation and its assumptions.' } },
  synthetic: {
    label: { ko: '합성 데이터', en: 'Synthetic' },
    definition: { ko: 'seed·PRNG·생성기 버전이 명시된 합성 데이터.', en: 'Synthetic data with seed, PRNG and generator version.' },
  },
  'public-literature': {
    label: { ko: '공개 문헌', en: 'Public literature' },
    definition: { ko: '검증된 메타데이터가 있는 외부 문헌.', en: 'External literature with verified metadata.' },
  },
  'real-observation': { label: { ko: '실제 관측', en: 'Real observation' }, definition: { ko: '공개 승인된 실제 데이터.', en: 'Approved real-world data.' } },
  'independent-review': { label: { ko: '독립 검토', en: 'Independent review' }, definition: { ko: '외부 검토 기록.', en: 'A record of external review.' } },
};

export const EVENT_TYPE: Record<string, LocalizedText> = {
  problem: { ko: '문제', en: 'Problem' },
  hypothesis: { ko: '가설', en: 'Hypothesis' },
  ai_proposal: { ko: 'AI 제안', en: 'AI proposal' },
  disagreement: { ko: '의견 충돌', en: 'Disagreement' },
  decision: { ko: '결정', en: 'Decision' },
  action: { ko: '실행', en: 'Action' },
  outcome: { ko: '결과', en: 'Outcome' },
  learning: { ko: '학습', en: 'Learning' },
  correction: { ko: '정정', en: 'Correction' },
  publication: { ko: '공개', en: 'Publication' },
};

export const CATEGORY: Record<string, LocalizedText> = {
  'industrial-learning': { ko: '산업 학습', en: 'Industrial learning' },
  'ai-economics': { ko: 'AI 경제성', en: 'AI economics' },
  'human-cognition': { ko: '인간 인지', en: 'Human cognition' },
  'field-experiments': { ko: '현장 실험', en: 'Field experiments' },
  markets: { ko: '시장', en: 'Markets' },
  'decision-science': { ko: '의사결정', en: 'Decision science' },
};

export const ACTOR: Record<string, LocalizedText> = {
  human: { ko: '사람', en: 'Human' },
  ai: { ko: 'AI', en: 'AI' },
  'human-with-ai': { ko: '사람+AI', en: 'Human with AI' },
  automation: { ko: '자동화', en: 'Automation' },
};

export function statusBadgeClass(status: string): string {
  if (status === 'interactive-demo') return 'badge badge-demo';
  if (status === 'planned') return 'badge badge-planned';
  if (status === 'independently-reviewed' || status === 'evidence-collected') return 'badge badge-human';
  return 'badge';
}
