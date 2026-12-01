/**
 * Validation for the HAR knowledge base. The build fails on any issue:
 * schema errors, duplicate IDs, dangling references, private fields, kind/evidence mismatch,
 * inconsistent status history, bad language/date values and missing source URLs.
 */
import type { z } from 'zod';
import {
  Action,
  Author,
  Claim,
  Decision,
  Event,
  Evidence,
  FORBIDDEN_KEYS,
  KIND_RULES,
  Outcome,
  Profile,
  Relation,
  Source,
  TopicFrontmatter,
  type TopicRecord,
} from './schemas';
import { readRaw, type RawBundle } from './load';

export interface Issue {
  code: string;
  where: string;
  message: string;
}

export interface KnowledgeBundle {
  topics: TopicRecord[];
  bodies: Record<string, { file: string; body: string }>;
  claims: z.infer<typeof Claim>[];
  evidence: z.infer<typeof Evidence>[];
  sources: z.infer<typeof Source>[];
  events: z.infer<typeof Event>[];
  decisions: z.infer<typeof Decision>[];
  actions: z.infer<typeof Action>[];
  outcomes: z.infer<typeof Outcome>[];
  relations: z.infer<typeof Relation>[];
  authors: z.infer<typeof Author>[];
  profile: z.infer<typeof Profile>;
}

function parseAll<S extends z.ZodType>(schema: S, items: unknown[], label: string, issues: Issue[]): z.infer<S>[] {
  const out: z.infer<S>[] = [];
  items.forEach((item, i) => {
    const r = schema.safeParse(item);
    if (r.success) out.push(r.data);
    else {
      const id = (item as Record<string, unknown> | null)?.['id'] ?? (item as Record<string, unknown> | null)?.['event_id'] ?? `#${i}`;
      for (const iss of r.error.issues) {
        issues.push({ code: 'schema', where: `${label} ${String(id)} ${iss.path.join('.')}`, message: iss.message });
      }
    }
  });
  return out;
}

function findForbiddenKeys(value: unknown, trail: string, found: string[]) {
  if (Array.isArray(value)) value.forEach((v, i) => findForbiddenKeys(v, `${trail}[${i}]`, found));
  else if (value && typeof value === 'object') {
    for (const [k, v] of Object.entries(value)) {
      if ((FORBIDDEN_KEYS as readonly string[]).includes(k.toLowerCase())) found.push(`${trail}.${k}`);
      findForbiddenKeys(v, `${trail}.${k}`, found);
    }
  }
}

function duplicates(ids: string[]): string[] {
  const seen = new Set<string>();
  const dup = new Set<string>();
  for (const id of ids) (seen.has(id) ? dup : seen).add(id);
  return [...dup];
}

export function validateRaw(raw: RawBundle, today = new Date().toISOString().slice(0, 10)): { bundle: KnowledgeBundle; issues: Issue[] } {
  const issues: Issue[] = raw.parseErrors.map((m) => ({ code: 'parse', where: 'files', message: m }));
  const add = (code: string, where: string, message: string) => issues.push({ code, where, message });

  // Private / secret-looking keys anywhere.
  const forbidden: string[] = [];
  findForbiddenKeys(raw, 'data', forbidden);
  forbidden.forEach((f) => add('private-field', f, 'forbidden key in public data'));

  const fms = raw.topicFiles.map((t) => {
    const r = TopicFrontmatter.safeParse(t.frontmatter);
    if (!r.success) {
      r.error.issues.forEach((iss) => add('schema', `topic ${t.file} ${iss.path.join('.')}`, iss.message));
      return null;
    }
    const expectedFile = r.data.slug;
    if (t.file.replace(/\.(md|mdx)$/, '') !== expectedFile) add('slug', t.file, `file name must equal slug "${expectedFile}"`);
    if (r.data.id.slice(4) !== r.data.slug.slice(0, 2)) add('slug', t.file, `slug number must match id ${r.data.id}`);
    return { fm: r.data, file: t.file, body: t.body };
  });

  const claims = parseAll(Claim, raw.claims, 'claim', issues);
  const evidence = parseAll(Evidence, raw.evidence, 'evidence', issues);
  const sources = parseAll(Source, raw.sources, 'source', issues);
  const events = parseAll(Event, raw.events, 'event', issues);
  const decisions = parseAll(Decision, raw.decisions, 'decision', issues);
  const actions = parseAll(Action, raw.actions, 'action', issues);
  const outcomes = parseAll(Outcome, raw.outcomes, 'outcome', issues);
  const relations = parseAll(Relation, raw.relations, 'relation', issues);
  const authors = parseAll(Author, raw.authors, 'author', issues);

  const topicsFm = fms.filter((x): x is NonNullable<typeof x> => x !== null);
  const topicIds = new Set(topicsFm.map((t) => t.fm.id));
  const claimIds = new Set(claims.map((c) => c.id));
  const evidenceIds = new Set(evidence.map((e) => e.id));
  const sourceIds = new Set(sources.map((s) => s.id));
  const eventIds = new Set(events.map((e) => e.event_id));
  const decisionIds = new Set(decisions.map((d) => d.decision_id));
  const actionIds = new Set(actions.map((a) => a.action_id));
  const outcomeIds = new Set(outcomes.map((o) => o.outcome_id));
  const authorIds = new Set(authors.map((a) => a.id));

  const dupChecks: [string, string[]][] = [
    ['topic', topicsFm.map((t) => t.fm.id)],
    ['topic slug', topicsFm.map((t) => t.fm.slug)],
    ['claim', claims.map((c) => c.id)],
    ['evidence', evidence.map((e) => e.id)],
    ['source', sources.map((s) => s.id)],
    ['event', events.map((e) => e.event_id)],
    ['decision', decisions.map((d) => d.decision_id)],
    ['action', actions.map((a) => a.action_id)],
    ['outcome', outcomes.map((o) => o.outcome_id)],
    ['author', authors.map((a) => a.id)],
    ['claim anchor', claims.map((c) => c.anchor)],
  ];
  for (const [label, ids] of dupChecks) duplicates(ids).forEach((d) => add('duplicate-id', label, `duplicate ${label} id ${d}`));

  const checkDate = (where: string, d: string | null) => {
    if (d && d > today) add('future-date', where, `${d} is after the build date ${today}`);
  };

  for (const { fm } of topicsFm) {
    fm.authors.forEach((a) => authorIds.has(a) || add('dangling-ref', `topic ${fm.id}`, `unknown author ${a}`));
    checkDate(`topic ${fm.id} updated_at`, fm.updated_at);
    checkDate(`topic ${fm.id} published_at`, fm.published_at);
    if (fm.published_at && fm.updated_at < fm.published_at) add('date-order', `topic ${fm.id}`, 'updated_at is before published_at');
    const words = fm.tldr_en.trim().split(/\s+/).length;
    if (fm.status !== 'planned' && (words < 100 || words > 200)) add('tldr', `topic ${fm.id}`, `tldr_en must be 100–200 words (has ${words})`);
    if (fm.status !== 'planned' && fm.license_id === null) add('license', `topic ${fm.id}`, 'published content needs a license decision');
  }

  for (const c of claims) {
    if (!topicIds.has(c.topic_id)) add('dangling-ref', `claim ${c.id}`, `unknown topic ${c.topic_id}`);
    if (!c.id.startsWith(c.topic_id)) add('id-prefix', `claim ${c.id}`, `claim id must start with ${c.topic_id}`);
    if (c.anchor !== `claim-${c.id.toLowerCase()}`) add('anchor', `claim ${c.id}`, 'anchor must be claim-<lowercase id>');
    c.evidence_ids.forEach((e) => evidenceIds.has(e) || add('dangling-ref', `claim ${c.id}`, `unknown evidence ${e}`));
    c.source_ids.forEach((s) => sourceIds.has(s) || add('dangling-ref', `claim ${c.id}`, `unknown source ${s}`));
    if (c.supersedes && !claimIds.has(c.supersedes)) add('dangling-ref', `claim ${c.id}`, `supersedes unknown claim ${c.supersedes}`);
    checkDate(`claim ${c.id}`, c.updated_at);
    const rule = KIND_RULES[c.kind];
    if (!rule.epistemic.includes(c.epistemic_status)) {
      add('kind-mismatch', `claim ${c.id}`, `kind ${c.kind} cannot have epistemic status ${c.epistemic_status}`);
    }
    const evTypes = c.evidence_ids.map((id) => evidence.find((e) => e.id === id)?.type).filter(Boolean);
    if (rule.requiresEvidence && c.epistemic_status !== 'withdrawn' && !rule.requiresEvidence.some((t) => evTypes.includes(t))) {
      add('kind-mismatch', `claim ${c.id}`, `kind ${c.kind} requires evidence of type ${rule.requiresEvidence.join(' or ')}`);
    }
    if (c.epistemic_status === 'independently-verified' && !evTypes.includes('independent-review')) {
      add('kind-mismatch', `claim ${c.id}`, 'independently-verified requires independent-review evidence');
    }
    if (c.kind === 'empirical-observation' && evTypes.every((t) => t === 'synthetic' || t === 'derivation')) {
      add('kind-mismatch', `claim ${c.id}`, 'synthetic or derived evidence cannot support an empirical observation');
    }
  }

  for (const e of evidence) {
    if (!topicIds.has(e.topic_id)) add('dangling-ref', `evidence ${e.id}`, `unknown topic ${e.topic_id}`);
    e.source_ids.forEach((s) => sourceIds.has(s) || add('dangling-ref', `evidence ${e.id}`, `unknown source ${s}`));
    if (e.type === 'synthetic' && (e.data_origin !== 'synthetic' || !e.synthetic)) {
      add('synthetic-spec', `evidence ${e.id}`, 'synthetic evidence needs data_origin=synthetic and a synthetic spec (seed, PRNG, params, code path)');
    }
    if (e.type !== 'synthetic' && e.synthetic) add('synthetic-spec', `evidence ${e.id}`, 'only synthetic evidence may carry a synthetic spec');
    if (e.type === 'public-literature' && e.source_ids.length === 0) add('missing-source', `evidence ${e.id}`, 'literature evidence needs sources');
    if (e.type === 'real-observation' && e.data_origin === 'synthetic') add('kind-mismatch', `evidence ${e.id}`, 'real observation cannot be synthetic');
  }

  for (const s of sources) {
    if (!s.url && !s.doi) add('missing-source', `source ${s.id}`, 'source needs a URL or DOI');
    checkDate(`source ${s.id}`, s.accessed_at);
  }

  for (const ev of events) {
    const w = `event ${ev.event_id}`;
    if (ev.visibility !== 'public') add('private-record', w, 'only public events may be stored in this repository');
    if (ev.topic_id && !topicIds.has(ev.topic_id)) add('dangling-ref', w, `unknown topic ${ev.topic_id}`);
    if (ev.decision_id && !decisionIds.has(ev.decision_id)) add('dangling-ref', w, `unknown decision ${ev.decision_id}`);
    if (ev.action_id && !actionIds.has(ev.action_id)) add('dangling-ref', w, `unknown action ${ev.action_id}`);
    if (ev.outcome_id && !outcomeIds.has(ev.outcome_id)) add('dangling-ref', w, `unknown outcome ${ev.outcome_id}`);
    if (ev.supersedes && !eventIds.has(ev.supersedes)) add('dangling-ref', w, `supersedes unknown event ${ev.supersedes}`);
    if (ev.recorded_at < ev.occurred_at) add('date-order', w, 'recorded_at is before occurred_at');
    checkDate(w, ev.recorded_at);
    if (ev.status_change && !ev.topic_id) add('status-history', w, 'status changes need a topic');
    for (const a of ev.artifact_ids) {
      if (!claimIds.has(a) && !evidenceIds.has(a)) add('dangling-ref', w, `unknown artifact ${a}`);
    }
  }
  for (const d of decisions) if (d.visibility !== 'public') add('private-record', `decision ${d.decision_id}`, 'not public');
  for (const a of actions) {
    if (a.visibility !== 'public') add('private-record', `action ${a.action_id}`, 'not public');
    if (a.decision_id && !decisionIds.has(a.decision_id)) add('dangling-ref', `action ${a.action_id}`, `unknown decision ${a.decision_id}`);
    if (!a.performed && a.performed_at) add('date-order', `action ${a.action_id}`, 'performed_at set for an action not performed');
  }
  for (const o of outcomes) {
    if (o.visibility !== 'public') add('private-record', `outcome ${o.outcome_id}`, 'not public');
    if (!actionIds.has(o.action_id)) add('dangling-ref', `outcome ${o.outcome_id}`, `unknown action ${o.action_id}`);
  }
  for (const r of relations) {
    if (!topicIds.has(r.from) || !topicIds.has(r.to)) add('dangling-ref', `relation ${r.from}->${r.to}`, 'unknown topic');
    if (r.from === r.to) add('relation', `relation ${r.from}`, 'self relation');
  }

  // Status history: the latest status change for each topic must equal its current status.
  for (const { fm } of topicsFm) {
    const changes = events
      .filter((e) => e.topic_id === fm.id && e.status_change)
      .sort((a, b) => (a.occurred_at + a.event_id).localeCompare(b.occurred_at + b.event_id));
    const last = changes.at(-1);
    if (!last) add('status-history', `topic ${fm.id}`, 'no status_change event records the current status');
    else if (last.status_change?.to !== fm.status)
      add('status-history', `topic ${fm.id}`, `latest status event says ${last.status_change?.to}, topic says ${fm.status}`);
    if (fm.status === 'planned') {
      const nonQuestion = claims.filter((c) => c.topic_id === fm.id && c.kind !== 'question');
      if (nonQuestion.length) add('planned-content', `topic ${fm.id}`, 'planned topics may only contain question claims');
      if (evidence.some((e) => e.topic_id === fm.id)) add('planned-content', `topic ${fm.id}`, 'planned topics must not have evidence');
    }
  }

  // Public profile (About page): self-descriptions linked only to works that exist.
  const profileParsed = Profile.safeParse(raw.profile);
  if (!profileParsed.success) {
    profileParsed.error.issues.forEach((iss) => add('schema', `profile ${iss.path.join('.')}`, iss.message));
  }
  const profile = profileParsed.success ? profileParsed.data : null;
  if (profile) {
    const statusOf = new Map(topicsFm.map((t) => [t.fm.id, t.fm.status]));
    const workIds = new Set(profile.works.map((w) => w.id));
    duplicates(profile.works.map((w) => w.id)).forEach((d) => add('duplicate-id', 'profile works', `duplicate work ${d}`));
    duplicates(profile.principles.map((x) => x.id)).forEach((d) => add('duplicate-id', 'profile principles', `duplicate ${d}`));
    duplicates(profile.domains.map((x) => x.id)).forEach((d) => add('duplicate-id', 'profile domains', `duplicate ${d}`));
    for (const w of profile.works) {
      if (w.topic_id === null) continue;
      const st = statusOf.get(w.topic_id);
      if (!st) add('dangling-ref', `profile work ${w.id}`, `unknown topic ${w.topic_id}`);
      else if (w.relationship === 'planned' && st !== 'planned') add('profile-status', `profile work ${w.id}`, `topic ${w.topic_id} is ${st}, not planned`);
      else if (w.relationship !== 'planned' && st === 'planned')
        add('profile-status', `profile work ${w.id}`, `a planned topic cannot be listed as ${w.relationship}`);
    }
    const refs = [
      ...profile.principles.flatMap((x) => x.work_refs.map((r) => [x.id, r.work_id] as const)),
      ...profile.domains.flatMap((x) => x.work_refs.map((r) => [x.id, r.work_id] as const)),
    ];
    for (const [from, to] of refs) if (!workIds.has(to)) add('dangling-ref', `profile ${from}`, `unknown work ${to}`);
    const domainIds = new Set(profile.domains.map((d) => d.id));
    for (const c of profile.hero.concepts)
      for (const d of c.domain_ids) if (!domainIds.has(d)) add('dangling-ref', `profile concept ${c.id}`, `unknown domain ${d}`);
    for (const d of profile.domains) {
      const authored = d.work_refs.some((r) => profile.works.find((w) => w.id === r.work_id)?.relationship === 'authored');
      if (d.kinds.includes('demonstrated') && !authored) add('profile-claim', `profile ${d.id}`, '"demonstrated" needs at least one work the owner authored');
    }
    const all = [...profile.principles, ...profile.values.items, ...profile.domains];
    for (const x of all) {
      if (x.assertion_type === 'publicly_verified')
        add('profile-claim', `profile ${x.id}`, 'publicly_verified needs a public source and check date (not supported yet)');
    }
    if (profile.disclosure.name === 'not-published' && profile.display_name !== null)
      add('profile-privacy', 'profile', 'display_name must be null while the name is not published');
    if (profile.review_status === 'owner-approved' && !profile.last_reviewed) add('profile-review', 'profile', 'owner-approved profile needs last_reviewed');
    if (profile.last_reviewed) checkDate('profile last_reviewed', profile.last_reviewed);
  }

  const topics: TopicRecord[] = topicsFm
    .map(({ fm }) => {
      const related = new Set<string>();
      relations.forEach((r) => {
        if (r.from === fm.id) related.add(r.to);
        if (r.to === fm.id) related.add(r.from);
      });
      return {
        ...fm,
        claim_ids: claims
          .filter((c) => c.topic_id === fm.id)
          .map((c) => c.id)
          .sort(),
        evidence_ids: evidence
          .filter((e) => e.topic_id === fm.id)
          .map((e) => e.id)
          .sort(),
        event_ids: events
          .filter((e) => e.topic_id === fm.id)
          .map((e) => e.event_id)
          .sort(),
        related_topic_ids: [...related].sort(),
      };
    })
    .sort((a, b) => a.id.localeCompare(b.id));

  const bodies: KnowledgeBundle['bodies'] = {};
  topicsFm.forEach((t) => (bodies[t.fm.id] = { file: t.file, body: t.body }));

  return {
    bundle: {
      topics,
      bodies,
      claims,
      evidence,
      sources,
      events,
      decisions,
      actions,
      outcomes,
      relations,
      authors,
      profile: profile as z.infer<typeof Profile>,
    },
    issues,
  };
}

let cached: KnowledgeBundle | null = null;

/** Load and validate; throws with a readable report if anything is wrong. */
export function loadKnowledge(root = process.cwd()): KnowledgeBundle {
  if (cached && root === process.cwd()) return cached;
  const { bundle, issues } = validateRaw(readRaw(root));
  if (issues.length) {
    const report = issues.map((i) => `  [${i.code}] ${i.where}: ${i.message}`).join('\n');
    throw new Error(`Knowledge validation failed with ${issues.length} issue(s):\n${report}`);
  }
  cached = bundle;
  return bundle;
}
