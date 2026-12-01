/**
 * Storage schemas for the HAR knowledge base (schema_version 1.0.0).
 * Used by: the Astro content collection, scripts/validate-content.ts, the knowledge exporters,
 * and the published JSON Schemas under /knowledge/schema/.
 * Every object is strict: unknown keys fail validation so private fields cannot slip into exports.
 */
import { z } from 'zod';

export const SCHEMA_VERSION = '1.0.0';

const HANGUL = /[ㄱ-ㆎ가-힣]/;

export const LocalizedText = z
  .object({
    ko: z
      .string()
      .min(1)
      .refine((s) => HANGUL.test(s), { message: 'ko text must contain Hangul' }),
    en: z
      .string()
      .min(1)
      .refine((s) => !HANGUL.test(s), { message: 'en text must not contain Hangul' }),
  })
  .strict();
export type LocalizedText = z.infer<typeof LocalizedText>;

export const IsoDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'expected ISO 8601 date YYYY-MM-DD')
  .refine((s) => {
    const d = new Date(`${s}T00:00:00Z`);
    return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
  }, 'invalid calendar date');

export const SemVer = z.string().regex(/^\d+\.\d+\.\d+$/, 'expected semantic version x.y.z');

export const TopicId = z.string().regex(/^HAR-\d{2}$/);
export const ClaimId = z.string().regex(/^HAR-\d{2}-C\d{3}$/);
export const EvidenceId = z.string().regex(/^HAR-\d{2}-E\d{3}$/);
export const SourceId = z.string().regex(/^SRC-[A-Z0-9-]+$/);
export const EventId = z.string().regex(/^EVT-\d{4}$/);
export const DecisionId = z.string().regex(/^DEC-\d{4}$/);
export const ActionId = z.string().regex(/^ACT-\d{4}$/);
export const OutcomeId = z.string().regex(/^OUT-\d{4}$/);
export const AuthorId = z.string().regex(/^[a-z0-9-]+$/);
export const LicenseId = z.enum(['CC-BY-4.0', 'MIT']);

export const TOPIC_STATUSES = ['planned', 'draft', 'interactive-demo', 'evidence-collected', 'independently-reviewed', 'archived'] as const;
export const TopicStatus = z.enum(TOPIC_STATUSES);
export type TopicStatus = z.infer<typeof TopicStatus>;

export const CATEGORIES = ['industrial-learning', 'ai-economics', 'human-cognition', 'field-experiments', 'markets', 'decision-science'] as const;
export const Category = z.enum(CATEGORIES);

export const CLAIM_KINDS = ['question', 'hypothesis', 'derived-result', 'synthetic-observation', 'empirical-observation', 'interpretation'] as const;
export const ClaimKind = z.enum(CLAIM_KINDS);

export const EPISTEMIC_STATUSES = [
  'proposed',
  'derived-under-assumptions',
  'illustrated-by-simulation',
  'observed-unreviewed',
  'independently-verified',
  'contradicted',
  'withdrawn',
] as const;
export const EpistemicStatus = z.enum(EPISTEMIC_STATUSES);

export const EVIDENCE_TYPES = ['derivation', 'synthetic', 'public-literature', 'real-observation', 'independent-review'] as const;
export const EvidenceType = z.enum(EVIDENCE_TYPES);

export const DATA_ORIGINS = ['none', 'synthetic', 'public', 'owner-approved-anonymized'] as const;
export const DataOrigin = z.enum(DATA_ORIGINS);

export const EVENT_TYPES = [
  'problem',
  'hypothesis',
  'ai_proposal',
  'disagreement',
  'decision',
  'action',
  'outcome',
  'learning',
  'correction',
  'publication',
] as const;
export const EventType = z.enum(EVENT_TYPES);

export const ACTOR_TYPES = ['human', 'ai', 'human-with-ai', 'automation'] as const;
export const ActorType = z.enum(ACTOR_TYPES);

/** Only public records may exist in this repository; 'private' exists so the validator can reject it explicitly. */
export const Visibility = z.enum(['public', 'private']);

export const ReviewStatus = z.enum(['not-reviewed', 'owner-reviewed', 'independently-reviewed']);

/** Site-relative path (no leading slash, resolved against the deployment base) or absolute https URL. */
export const Href = z
  .string()
  .min(1)
  .refine((s) => s.startsWith('https://') || (!s.startsWith('/') && !s.includes('..') && !/^[a-z]+:/i.test(s)), {
    message: 'href must be https:// or a base-relative path without a leading slash',
  });

export const Link = z
  .object({
    rel: z.enum(['experiment', 'dataset', 'model', 'related', 'source-code', 'documentation']),
    href: Href,
    label: LocalizedText,
  })
  .strict();

export const AiAssistance = z
  .object({
    roles: z.array(z.enum(['drafting', 'implementation', 'research-assistance', 'translation', 'editing'])).min(1),
    disclosure: LocalizedText,
  })
  .strict();

/** Frontmatter authored in src/content/topics/*.md(x). Derived fields (claim_ids etc.) are added at load time. */
export const TopicFrontmatter = z
  .object({
    schema_version: z.literal(SCHEMA_VERSION),
    id: TopicId,
    slug: z.string().regex(/^\d{2}-[a-z0-9-]+$/),
    title: LocalizedText,
    summary: LocalizedText,
    question: LocalizedText,
    format: LocalizedText,
    category: Category,
    tags: z.array(z.string().regex(/^[a-z0-9-]+$/)).min(1),
    status: TopicStatus,
    content_version: SemVer,
    published_at: IsoDate.nullable(),
    updated_at: IsoDate,
    authors: z.array(AuthorId).min(1),
    ai_assistance: AiAssistance.nullable(),
    license_id: LicenseId.nullable(),
    links: z.array(Link),
    limitations: z.array(LocalizedText),
    tldr_en: z.string().min(1),
    record_plan: z.array(LocalizedText),
    evidence_scope: z.string().min(1),
  })
  .strict();
export type TopicFrontmatter = z.infer<typeof TopicFrontmatter>;

export const TopicRecord = TopicFrontmatter.extend({
  claim_ids: z.array(ClaimId),
  evidence_ids: z.array(EvidenceId),
  event_ids: z.array(EventId),
  related_topic_ids: z.array(TopicId),
}).strict();
export type TopicRecord = z.infer<typeof TopicRecord>;

export const Claim = z
  .object({
    id: ClaimId,
    topic_id: TopicId,
    statement: LocalizedText,
    kind: ClaimKind,
    epistemic_status: EpistemicStatus,
    evidence_ids: z.array(EvidenceId),
    assumptions: z.array(z.string().min(1)),
    limitations: z.array(z.string().min(1)),
    counterexamples: z.array(z.string().min(1)),
    source_ids: z.array(SourceId),
    anchor: z.string().regex(/^claim-har-\d{2}-c\d{3}$/),
    version: SemVer,
    updated_at: IsoDate,
    supersedes: ClaimId.nullable(),
  })
  .strict();
export type Claim = z.infer<typeof Claim>;

export const Artifact = z
  .object({
    href: Href,
    media_type: z.string().regex(/^[a-z]+\/[a-z0-9.+-]+$/),
    description: z.string().min(1),
  })
  .strict();

export const SyntheticSpec = z
  .object({
    generator: z.string().min(1),
    generator_version: SemVer,
    prng: z.string().min(1),
    seed_rule: z.string().min(1),
    params: z.record(z.string(), z.union([z.number(), z.string()])),
    code_path: z.string().min(1),
    schema_href: Href.nullable(),
  })
  .strict();

export const Evidence = z
  .object({
    id: EvidenceId,
    topic_id: TopicId,
    type: EvidenceType,
    title: z.string().min(1),
    description: z.string().min(1),
    source_ids: z.array(SourceId),
    artifact_links: z.array(Artifact),
    method: z.string().min(1),
    data_origin: DataOrigin,
    synthetic: SyntheticSpec.nullable(),
    reproduction: z.string().min(1),
    limitations: z.array(z.string().min(1)),
    license_id: LicenseId.nullable(),
    review_status: ReviewStatus,
  })
  .strict();
export type Evidence = z.infer<typeof Evidence>;

export const Source = z
  .object({
    id: SourceId,
    type: z.enum(['journal-article', 'book', 'documentation', 'specification', 'software', 'web-page']),
    title: z.string().min(1),
    authors: z.array(z.string().min(1)),
    year: z.number().int().min(1900).max(2100).nullable(),
    venue: z.string().nullable(),
    doi: z
      .string()
      .regex(/^10\.\d{4,9}\/\S+$/)
      .nullable(),
    url: z.string().startsWith('https://'),
    accessed_at: IsoDate,
    access: z.enum(['full-text-read', 'abstract-read', 'metadata-only', 'documentation-read']),
    used_for: z.string().min(1),
    verification: z.string().min(1),
  })
  .strict();
export type Source = z.infer<typeof Source>;

export const StatusChange = z.object({ from: TopicStatus.nullable(), to: TopicStatus }).strict();

export const DatePrecision = z.enum(['day', 'month', 'year']);

export const Event = z
  .object({
    event_id: EventId,
    topic_id: TopicId.nullable(),
    event_type: EventType,
    occurred_at: IsoDate,
    occurred_at_precision: DatePrecision,
    recorded_at: IsoDate,
    actor_type: ActorType,
    summary: LocalizedText,
    decision_id: DecisionId.nullable(),
    action_id: ActionId.nullable(),
    outcome_id: OutcomeId.nullable(),
    artifact_ids: z.array(z.string().min(1)),
    status_change: StatusChange.nullable(),
    visibility: Visibility,
    review_status: ReviewStatus,
    supersedes: EventId.nullable(),
  })
  .strict();
export type Event = z.infer<typeof Event>;

export const Decision = z
  .object({
    decision_id: DecisionId,
    topic_id: TopicId.nullable(),
    question: LocalizedText,
    alternatives: z.array(z.string().min(1)).min(2),
    chosen: z.string().min(1),
    rationale: z.string().nullable(),
    objections: z.array(z.string()),
    success_criteria: z.string().nullable(),
    failure_criteria: z.string().nullable(),
    decided_at: IsoDate,
    decided_by: ActorType,
    visibility: Visibility,
  })
  .strict();
export type Decision = z.infer<typeof Decision>;

export const Action = z
  .object({
    action_id: ActionId,
    decision_id: DecisionId.nullable(),
    description: LocalizedText,
    performed: z.boolean(),
    performed_at: IsoDate.nullable(),
    cost: z
      .object({ amount: z.number().nonnegative(), currency: z.string().regex(/^[A-Z]{3}$/), basis: z.string() })
      .strict()
      .nullable(),
    time_spent_hours: z.number().nonnegative().nullable(),
    evidence_hrefs: z.array(Href),
    visibility: Visibility,
  })
  .strict();
export type Action = z.infer<typeof Action>;

export const Outcome = z
  .object({
    outcome_id: OutcomeId,
    action_id: ActionId,
    observation_window: z.object({ start: IsoDate, end: IsoDate.nullable() }).strict(),
    metrics: z.array(
      z
        .object({
          name: z.string(),
          value: z.number().nullable(),
          unit: z.string(),
          denominator: z.string().nullable(),
          baseline: z.string().nullable(),
          source: z.string(),
        })
        .strict(),
    ),
    expected_vs_actual: z.string().nullable(),
    confounders: z.array(z.string()),
    disclosure_scope: z.string(),
    visibility: Visibility,
  })
  .strict();
export type Outcome = z.infer<typeof Outcome>;

export const Relation = z
  .object({
    from: TopicId,
    to: TopicId,
    relation: z.enum([
      'knowledge-transfer',
      'value-creation',
      'decision-agency',
      'hypothesis-related',
      'field-experiment',
      'decision-feedback',
      'market-context',
      'decision-evaluation',
    ]),
    direction: z.literal('directed'),
    basis: z.literal('editorial'),
    rationale: LocalizedText,
  })
  .strict();
export type Relation = z.infer<typeof Relation>;

export const Author = z
  .object({
    id: AuthorId,
    display_name: z.string().min(1),
    role: LocalizedText,
    profile_url: z.string().startsWith('https://').nullable(),
  })
  .strict();
export type Author = z.infer<typeof Author>;

/** Keys that must never appear anywhere in public data (checked recursively). */
export const FORBIDDEN_KEYS = [
  'email',
  'phone',
  'password',
  'token',
  'api_key',
  'apikey',
  'secret',
  'address',
  'customer_name',
  'raw_log',
  'raw_conversation',
  'private_notes',
  'internal',
] as const;

/** Allowed claim epistemic statuses per claim kind, and evidence types they require. */
export const KIND_RULES: Record<
  z.infer<typeof ClaimKind>,
  { epistemic: z.infer<typeof EpistemicStatus>[]; requiresEvidence: z.infer<typeof EvidenceType>[] | null }
> = {
  question: { epistemic: ['proposed', 'withdrawn'], requiresEvidence: null },
  hypothesis: { epistemic: ['proposed', 'contradicted', 'withdrawn'], requiresEvidence: null },
  'derived-result': { epistemic: ['derived-under-assumptions', 'independently-verified', 'contradicted', 'withdrawn'], requiresEvidence: ['derivation'] },
  'synthetic-observation': { epistemic: ['illustrated-by-simulation', 'contradicted', 'withdrawn'], requiresEvidence: ['synthetic'] },
  'empirical-observation': {
    epistemic: ['observed-unreviewed', 'independently-verified', 'contradicted', 'withdrawn'],
    requiresEvidence: ['real-observation'],
  },
  interpretation: { epistemic: ['proposed', 'contradicted', 'withdrawn'], requiresEvidence: null },
};
