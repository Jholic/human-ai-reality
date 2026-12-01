/**
 * Machine-readable surface of HAR. Every file under /knowledge/, plus llms.txt, sitemap.xml and rss.xml,
 * is produced here from the validated knowledge bundle and the shared simulation code.
 * The Astro endpoints, scripts/verify-dist.ts and tests all use this single registry.
 */
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import { z } from 'zod';
import { SITE } from '../../config/site';
import { stableJson } from '../json';
import { fmt, fmtInterval, sig, fmtInt } from '../format';
import { absoluteUrl, claimPath, resolveAbsolute, topicJson, topicMarkdown, topicPage } from '../paths';
import { defaultArtifacts } from '../simulation/artifacts';
import { LEARNING_CSV_COLUMNS } from '../simulation/artifacts';
import { GENERATOR_VERSION } from '../simulation/linear';
import { loadKnowledge, type KnowledgeBundle } from './validate';
import * as S from './schemas';
import type { TopicRecord } from './schemas';
import { KIND_LABEL, RELATIONSHIP_LABEL, actingCounts, loopRecords, workById, workStatus } from './profile';

export interface MachineFile {
  /** base-relative output path */
  path: string;
  mediaType: string;
  description: string;
  build: () => string;
}

const sha256 = (text: string) => createHash('sha256').update(text, 'utf8').digest('hex');
const bytes = (text: string) => Buffer.byteLength(text, 'utf8');

export function topicBySlug(bundle: KnowledgeBundle, slug: string) {
  return bundle.topics.find((t) => t.slug === slug);
}

const EXPERIMENT_DIR = 'knowledge/experiments/01/';

/* ------------------------------------------------------------------ */
/* Topic JSON and Markdown                                             */
/* ------------------------------------------------------------------ */

function citationText(t: TopicRecord, bundle: KnowledgeBundle): string {
  const authors = t.authors.map((a) => bundle.authors.find((x) => x.id === a)?.display_name ?? a).join(', ');
  const year = (t.published_at ?? t.updated_at).slice(0, 4);
  return `${authors} (${year}). ${t.title.en} (${t.id}, version ${t.content_version}, status: ${t.status}). ${SITE.name}. ${absoluteUrl(topicPage(t.slug))}`;
}

export function bibtex(t: TopicRecord, bundle: KnowledgeBundle): string {
  const authors = t.authors.map((a) => bundle.authors.find((x) => x.id === a)?.display_name ?? a).join(' and ');
  const year = (t.published_at ?? t.updated_at).slice(0, 4);
  return [
    `@misc{har_${t.id.toLowerCase().replace('-', '_')}_${t.content_version.replace(/\./g, '_')},`,
    `  author = {${authors}},`,
    `  title = {${t.title.en}},`,
    `  year = {${year}},`,
    `  howpublished = {${SITE.name}, ${t.id}},`,
    `  note = {Version ${t.content_version}; status ${t.status}; not peer reviewed},`,
    `  url = {${absoluteUrl(topicPage(t.slug))}}`,
    `}`,
  ].join('\n');
}

export { citationText };

function har01KeyResults() {
  const d = defaultArtifacts();
  const L = d.learning;
  const T = d.transfer;
  const H = d.transferAtHalf;
  return {
    params: d.params.learning,
    older: {
      slope_hat: L.old.fit.slope,
      sxx: L.old.fit.sxx,
      oracle_se: L.old.oracle.se,
      oracle_ci95: L.old.oracle.ci,
      information: L.old.oracle.information,
    },
    improved: {
      slope_hat: L.new.fit.slope,
      sxx: L.new.fit.sxx,
      oracle_se: L.new.oracle.se,
      oracle_ci95: L.new.oracle.ci,
      information: L.new.oracle.information,
    },
    information_ratio: L.comparison.informationRatio,
    oracle_se_ratio: L.comparison.seRatio,
    large_sample_ratio: (d.params.learning.sOld / d.params.learning.sNew) ** 2,
    transfer_mc: {
      reps: T.mc.reps,
      delta_0: { A: T.mc.methods.A.mse, B: T.mc.methods.B.mse, C: T.mc.methods.C.mse },
      delta_0_5: { A: H.mc.methods.A.mse, B: H.mc.methods.B.mse, C: H.mc.methods.C.mse },
      pooling_break_even_delta: T.breakEven,
    },
  };
}

export function topicJsonObject(t: TopicRecord, bundle: KnowledgeBundle) {
  const claims = bundle.claims.filter((c) => c.topic_id === t.id);
  const evidence = bundle.evidence.filter((e) => e.topic_id === t.id);
  const sourceIds = new Set([...claims.flatMap((c) => c.source_ids), ...evidence.flatMap((e) => e.source_ids)]);
  return {
    schema_version: S.SCHEMA_VERSION,
    record: t,
    urls: {
      page: absoluteUrl(topicPage(t.slug)),
      markdown: absoluteUrl(topicMarkdown(t.slug)),
      json: absoluteUrl(topicJson(t.slug)),
    },
    claims: claims.map((c) => ({ ...c, url: absoluteUrl(claimPath(t.slug, c.anchor)) })),
    evidence,
    sources: bundle.sources.filter((s) => sourceIds.has(s.id)),
    key_results: t.id === 'HAR-01' ? har01KeyResults() : null,
    citation: { text: citationText(t, bundle), bibtex: bibtex(t, bundle) },
  };
}

function list(items: string[], indent = ''): string {
  return items.map((i) => `${indent}- ${i}`).join('\n');
}

export function topicMarkdownText(t: TopicRecord, bundle: KnowledgeBundle): string {
  const claims = bundle.claims.filter((c) => c.topic_id === t.id);
  const evidence = bundle.evidence.filter((e) => e.topic_id === t.id);
  const sourceIds = [...new Set([...claims.flatMap((c) => c.source_ids), ...evidence.flatMap((e) => e.source_ids)])];
  const sources = bundle.sources.filter((s) => sourceIds.includes(s.id));
  const out: string[] = [];
  out.push(`# ${t.title.en} (${t.id})`);
  out.push('');
  out.push(
    `> Status: ${t.status} · Evidence scope: ${t.evidence_scope} · Not peer reviewed · Version ${t.content_version} · Updated ${t.updated_at}  \n> Korean title: ${t.title.ko}`,
  );
  out.push('');
  out.push('## TL;DR');
  out.push(t.tldr_en);
  out.push('');
  out.push(`Question: ${t.question.en}`);
  out.push('');
  out.push('## Claims');
  for (const c of claims) {
    out.push(`- **${c.id}** [${c.kind}; ${c.epistemic_status}] ${c.statement.en}`);
    const details: string[] = [];
    if (c.evidence_ids.length) details.push(`Evidence: ${c.evidence_ids.join(', ')}`);
    if (c.source_ids.length) details.push(`Sources: ${c.source_ids.join(', ')}`);
    if (c.assumptions.length) details.push(`Assumptions: ${c.assumptions.join('; ')}`);
    if (c.limitations.length) details.push(`Limitations: ${c.limitations.join('; ')}`);
    if (c.counterexamples.length) details.push(`Counterexamples: ${c.counterexamples.join('; ')}`);
    details.push(`Link: ${absoluteUrl(claimPath(t.slug, c.anchor))}`);
    out.push(list(details, '  '));
  }
  out.push('');
  out.push('## Applicability');
  if (t.status === 'planned') {
    out.push('Planned topic: nothing here can be applied yet. No data, actions or outcomes have been recorded.');
  } else {
    out.push(
      `Evidence scope: ${t.evidence_scope}. Applies only under the stated assumptions of each claim. Do not cite as evidence about any real machine, process or market.`,
    );
  }
  out.push('');
  out.push('## Evidence');
  if (!evidence.length) out.push('None yet.');
  for (const e of evidence) {
    out.push(`- **${e.id}** (${e.type}; origin: ${e.data_origin}; review: ${e.review_status}) ${e.title}. ${e.description}`);
    out.push(`  - Method: ${e.method}`);
    out.push(`  - Reproduce: ${e.reproduction}`);
    if (e.synthetic)
      out.push(`  - Generator: ${e.synthetic.generator} v${e.synthetic.generator_version}; PRNG ${e.synthetic.prng}; seed rule: ${e.synthetic.seed_rule}`);
    for (const a of e.artifact_links) out.push(`  - Artifact: [${a.description}](${resolveAbsolute(a.href)}) (${a.media_type})`);
  }
  if (t.id === 'HAR-01') {
    const k = har01KeyResults();
    out.push('');
    out.push('### Key results of the default synthetic run (computed at build time)');
    out.push(
      `Parameters: seed ${k.params.seed}, n = ${k.params.n} per machine, a = ${k.params.a}, beta = ${k.params.beta}, sigma = ${k.params.sigma}, s_old = ${k.params.sOld}, s_new = ${k.params.sNew}.`,
    );
    out.push('');
    out.push('| quantity | older virtual machine | improved virtual machine |');
    out.push('|---|---|---|');
    out.push(`| slope estimate (true 1.5) | ${fmt(k.older.slope_hat)} | ${fmt(k.improved.slope_hat)} |`);
    out.push(`| Sxx | ${fmt(k.older.sxx, 3)} | ${fmt(k.improved.sxx, 3)} |`);
    out.push(`| oracle SE | ${fmt(k.older.oracle_se)} | ${fmt(k.improved.oracle_se)} |`);
    out.push(`| oracle 95% CI | ${fmtInterval(k.older.oracle_ci95)} | ${fmtInterval(k.improved.oracle_ci95)} |`);
    out.push(`| Fisher information Sxx/sigma^2 | ${fmt(k.older.information, 1)} | ${fmt(k.improved.information, 1)} |`);
    out.push('');
    out.push(
      `Information ratio (improved/older): ${sig(k.information_ratio, 6)}. Oracle SE ratio: ${sig(k.oracle_se_ratio, 6)}. Large-sample sample-size ratio (s_old/s_new)^2: ${sig(k.large_sample_ratio, 6)}.`,
    );
    out.push(
      `Transfer Monte Carlo (${k.transfer_mc.reps} replications), mean squared slope error: delta = 0 → A ${sig(k.transfer_mc.delta_0.A, 4)}, B ${sig(k.transfer_mc.delta_0.B, 4)}, C ${sig(k.transfer_mc.delta_0.C, 4)}; delta = 0.5 → A ${sig(k.transfer_mc.delta_0_5.A, 4)}, B ${sig(k.transfer_mc.delta_0_5.B, 4)}, C ${sig(k.transfer_mc.delta_0_5.C, 4)}. Pooling stops beating new-only at about delta = ${sig(k.transfer_mc.pooling_break_even_delta.negative, 3)} and ${sig(k.transfer_mc.pooling_break_even_delta.positive, 3)}.`,
    );
    out.push('');
    out.push(
      'Model: y = a + beta·x + sigma·e, x = s·z, z and e i.i.d. N(0,1); Var(beta_hat|x) = sigma^2/Sxx; I = Sxx/sigma^2; oracle 95% CI = beta_hat ± 1.959964·sigma/sqrt(Sxx).',
    );
  }
  out.push('');
  out.push('## Limitations');
  out.push(t.limitations.length ? list(t.limitations.map((l) => l.en)) : 'None recorded.');
  if (t.record_plan.length) {
    out.push('');
    out.push('Planned records / next steps:');
    out.push(list(t.record_plan.map((r) => r.en)));
  }
  out.push('');
  out.push('## Sources');
  if (!sources.length) out.push('No external sources cited for this topic.');
  for (const s of sources) {
    const who = s.authors.length ? `${s.authors.join(', ')}` : (s.venue ?? '');
    out.push(
      `- [${s.id}] ${who}${s.year ? ` (${s.year})` : ''}. ${s.title}. ${s.venue ?? ''}${s.doi ? `. DOI ${s.doi}` : ''}. ${s.url} — access: ${s.access}.`,
    );
  }
  out.push('');
  out.push('## Citation');
  out.push(citationText(t, bundle));
  out.push('');
  out.push('## Machine links');
  out.push(
    list([
      `Page: ${absoluteUrl(topicPage(t.slug))}`,
      `JSON: ${absoluteUrl(topicJson(t.slug))}`,
      `Index: ${absoluteUrl('knowledge/index.json')}`,
      `All claims: ${absoluteUrl('knowledge/claims.jsonl')}`,
      ...(t.id === 'HAR-01' ? [`Experiment files: ${absoluteUrl(EXPERIMENT_DIR)}`] : []),
      `License: ${t.license_id ?? 'undecided'}`,
    ]),
  );
  return out.join('\n') + '\n';
}

/* ------------------------------------------------------------------ */
/* Public profile (/about/)                                            */
/* ------------------------------------------------------------------ */

export function profileJsonObject(bundle: KnowledgeBundle) {
  const p = bundle.profile;
  const { display_name, ...rest } = p;
  const loop = loopRecords(bundle);
  return {
    note: 'Self-described public profile. Statements are the author’s own descriptions (assertion_type self_described), not verified credentials. Work links state the relationship and the evidence status. No name, employer, affiliation details, photo or personal contact are published.',
    ...(display_name ? { display_name } : {}),
    ...rest,
    page: absoluteUrl('about/'),
    works: p.works.map((w) => ({ ...w, status: workStatus(w, bundle), url: resolveAbsolute(w.href) })),
    loop_records: Object.fromEntries(Object.entries(loop).map(([k, v]) => [k, v.map((r) => ({ id: r.id, url: absoluteUrl(r.href) }))])),
    acting_counts: actingCounts(bundle),
  };
}

export function profileMarkdownText(bundle: KnowledgeBundle): string {
  const p = bundle.profile;
  const loop = loopRecords(bundle);
  const counts = actingCounts(bundle);
  const workLine = (id: string) => {
    const w = workById(bundle, id)!;
    return `${w.topic_id ?? w.id} (${w.relationship}; ${workStatus(w, bundle)})`;
  };
  const out: string[] = [];
  out.push(`# Profile: the person behind Human × AI × Reality (${p.id})`);
  out.push('');
  out.push(
    `> Self-described profile · revision ${p.revision} · review: ${p.review_status}${p.last_reviewed ? ` (last reviewed ${p.last_reviewed})` : ''}. ` +
      'Statements are the author’s own descriptions, not verified credentials. Work links state relationship and status. ' +
      'Name, employer, affiliation and degree details, photo and personal contact are not published.',
  );
  out.push('');
  out.push('## Summary');
  out.push(`${p.hero.headline.en} (${p.hero.headline.ko}) — ${p.hero.subtitle} (self-described).`);
  out.push('');
  p.english_profile.forEach((para) => {
    out.push(para);
    out.push('');
  });
  out.push('## Disclosure');
  out.push(
    `Name: ${p.disclosure.name}; employer: ${p.disclosure.employer}; affiliation and degree details: ${p.disclosure.affiliation_and_degree_details}; contact: ${p.disclosure.contact === 'issues-only' ? 'GitHub Issues only' : p.disclosure.contact}; photo: ${p.disclosure.photo}.`,
  );
  out.push('');
  out.push('## Principles (self-described)');
  for (const x of p.principles) {
    out.push(`- **${x.code} ${x.motto_en}** — ${x.title.ko}: ${x.text.ko}`);
    if (x.example) out.push(`  - Hypothetical example: ${x.example.text.ko}`);
    out.push(`  - Limit: ${x.limit.text.ko}`);
    if (x.work_refs.length) out.push(`  - Related works: ${x.work_refs.map((r) => workLine(r.work_id)).join(', ')}`);
  }
  out.push('');
  out.push('## Values (self-described, reinterpreted)');
  for (const v of p.values.items) out.push(`- ${v.name.ko} / ${v.name.en} — “${v.phrase_en}”: ${v.now.ko}`);
  out.push(`- Values being added: ${p.values.additions.map((a) => a.ko).join(', ')}. ${p.values.closing.ko}`);
  out.push('');
  out.push('## Human × AI × Reality');
  out.push(`Loop: ${p.ai_relationship.loop.map((l) => l.label.en).join(' → ')}.`);
  out.push(
    `Recorded so far: ${p.ai_relationship.loop.map((l) => `${l.label.en} ${(loop[l.id] ?? []).length}${(loop[l.id] ?? []).length ? ` (${(loop[l.id] ?? []).map((r) => r.id).join(', ')})` : ''}`).join('; ')}. Steps with 0 have no record yet; they describe a method, not a result.`,
  );
  out.push('');
  out.push('## From thinking to acting');
  out.push(
    p.acting.steps
      .map((st) => `${st.en}: ${st.text.ko} — ${counts[st.id]?.count ?? 0} ${counts[st.id]?.unit.en ?? ''}`)
      .map((l) => `- ${l}`)
      .join('\n'),
  );
  out.push('');
  out.push('## Domains (self-described; not credentials)');
  for (const d of p.domains) {
    out.push(
      `- **${d.label_en}** [${d.kinds.map((k) => KIND_LABEL[k]?.en ?? k).join(', ')}]: ${d.text.ko} Related works: ${d.work_refs.map((r) => workLine(r.work_id)).join(', ') || 'none yet'}.`,
    );
  }
  out.push(`- Note: ${p.domains_note.ko}`);
  out.push('');
  out.push('## Works');
  for (const w of p.works) {
    out.push(
      `- ${w.topic_id ?? w.id} — ${w.title.en ?? w.title.ko}: ${RELATIONSHIP_LABEL[w.relationship].en}; status ${workStatus(w, bundle)}. ${w.contribution.en ?? w.contribution.ko} ${resolveAbsolute(w.href)}`,
    );
  }
  out.push('');
  out.push('## Independence');
  out.push(`${p.independence.en} ${p.independence.ko}`);
  out.push('');
  out.push('## Citation');
  out.push(`Self-described profile of the author of Human × AI × Reality (${p.id}, revision ${p.revision}). ${absoluteUrl('about/')}`);
  out.push('');
  out.push('## Machine links');
  out.push(
    list([
      `Page: ${absoluteUrl('about/')}`,
      `JSON: ${absoluteUrl('knowledge/profile.json')}`,
      `Index: ${absoluteUrl('knowledge/index.json')}`,
      `Graph: ${absoluteUrl('knowledge/graph.json')}`,
    ]),
  );
  return out.join('\n') + '\n';
}

/* ------------------------------------------------------------------ */
/* Experiment 01 files                                                 */
/* ------------------------------------------------------------------ */

export function experimentModelMarkdown(): string {
  const d = defaultArtifacts();
  const p = d.params.learning;
  const k = har01KeyResults();
  return `# HAR-01 experiment files: model and reproduction

> Synthetic data from an explanatory model. Not a measurement of any real machine or process. Generator version ${GENERATOR_VERSION}.

## Model (learning experiment, Scene 03)

\`\`\`text
y_i = a + beta * x_i + epsilon_i
x_i = s * z_i
z_i ~ N(0,1), epsilon_i = sigma * e_i, e_i ~ N(0,1), independent
Sxx = sum((x_i - mean(x))^2)
beta_hat = sum((x_i - mean(x))*(y_i - mean(y))) / Sxx
Var(beta_hat | x) = sigma^2 / Sxx
SE_oracle = sigma / sqrt(Sxx)
I_beta|a = Sxx / sigma^2          (conditional Fisher information, intercept as nuisance, sigma known)
oracle 95% CI   = beta_hat ± 1.959964 * SE_oracle
residual 95% CI = beta_hat ± t_{0.975, n-2} * s_e / sqrt(Sxx),  s_e^2 = RSS / (n - 2)
\`\`\`

The oracle interval assumes the true noise variance is known; it does not hold automatically for real data.
The residual-based interval estimates sigma and uses the t distribution with n − 2 degrees of freedom.

Derivation sketch: with x fixed, beta_hat = beta + sum((x_i − x̄) epsilon_i)/Sxx, whose variance is sigma^2 Sxx / Sxx^2 = sigma^2/Sxx.
Profiling out the intercept, the Fisher information about beta is Sxx/sigma^2. For i.i.d. x ~ N(0, s^2), E[Sxx] = (n − 1)s^2,
so keeping the expected information when s shrinks by a factor r needs about r^2 times as many samples (explanatory approximation: E[SE] ≠ 1/sqrt(E[Sxx])).

Default parameters: seed ${p.seed}, n ${p.n}, a ${p.a}, beta ${p.beta}, sigma ${p.sigma}, s_old ${p.sOld}, s_new ${p.sNew}.
Result: information ratio ${sig(k.information_ratio, 6)}, oracle SE ratio ${sig(k.oracle_se_ratio, 6)}; matching E[Sxx] of the older design needs n ≈ 1 + (n − 1)(s_old/s_new)^2 = ${fmtInt(1 + (p.n - 1) * (p.sOld / p.sNew) ** 2)} samples.

## Random numbers

- PRNG: mulberry32 (32-bit). Normal deviates: Box–Muller, cosine branch only; each normal consumes two uniforms u1, u2: sqrt(-2 ln(1 − u1)) · cos(2π u2).
- Learning dataset: mulberry32(seed) → n normals for z, then n normals for e. Both virtual machines reuse z and e (common random numbers).
- Stream derivation: deriveSeed(seed, label) = fmix32(seed XOR fmix32(label + 0x9E3779B9)), fmix32 = MurmurHash3 finalizer.
- Slope Monte Carlo: replication r uses deriveSeed(seed, 100000 + r).
- Transfer single run: old deriveSeed(seed, 1), new deriveSeed(seed, 2). Transfer Monte Carlo replication r: deriveSeed(seed, 200000 + 2r) and deriveSeed(seed, 200000 + 2r + 1).
- Uniforms are bit-identical across languages; normals agree to about 1e-12 relative because log/cos/sqrt are not required to be correctly rounded.
- Across platforms the raw dataset was byte-identical in our check; Monte Carlo aggregates differed by at most 3.4e-16 relative (last digit). reproduce:01 compares values with a 1e-12 relative tolerance when bytes differ.

## Transfer experiment (Scene 05)

\`\`\`text
beta_new = beta_old + delta
A (zero-shot)  = b_old
B (new-only)   = b_new
C (pooling, assumes delta = 0) = (b_old/V_old + b_new/V_new) / (1/V_old + 1/V_new),  V = sigma^2/Sxx
E[(C − beta_new)^2 | x] = V_pool + (w_old * delta)^2,  w_old = (1/V_old)/(1/V_old + 1/V_new)
metric: mean over Monte Carlo replications of (b_method − beta_new)^2
\`\`\`

## Files

| file | content |
|---|---|
| default-data.csv | ${p.n} rows of synthetic samples; every row repeats seed and parameters |
| data-dictionary.json | column names, meanings, units (all dimensionless), missing-value rule |
| default-results.json | fitted quantities, oracle and residual intervals, Monte Carlo coverage |
| transfer-results.json | transfer single run, Monte Carlo (R = ${d.transfer.mc.reps}) and delta sweep |
| transfer-sweep.csv | mean squared slope error of A/B/C for delta in [−1, 1] |
| reproduce_01.py | independent Python (stdlib only) re-implementation of the generator |

Missing values: none are generated. A quantity that cannot be computed (for example the oracle interval when sigma = 0, or any statistic when Sxx ≈ 0) is written as JSON null and never as NaN or Infinity.

## Reproduce

\`\`\`sh
git clone ${SITE.repository.url}.git
cd ${SITE.repository.name}
npm ci
npm run reproduce:01          # regenerates these files into ./reproduction/; compares SHA-256, then values (1e-12) if bytes differ
python3 scripts/reproduce_01.py --seed ${p.seed}   # independent check of the first draws and the fitted slopes
\`\`\`

License: CC BY 4.0 (synthetic data and text), MIT (code).
`;
}

function dataDictionary() {
  return {
    schema_version: S.SCHEMA_VERSION,
    file: 'default-data.csv',
    encoding: 'UTF-8',
    delimiter: ',',
    header: true,
    missing_values: 'none generated; uncomputable quantities appear only in JSON files, as null',
    units: 'all quantities are dimensionless (synthetic model units)',
    columns: LEARNING_CSV_COLUMNS.map(([name, description, unit]) => ({ name, description, unit })),
  };
}

/* ------------------------------------------------------------------ */
/* Index, graph, llms.txt                                              */
/* ------------------------------------------------------------------ */

function graphObject(bundle: KnowledgeBundle) {
  const nodes: { id: string; type: string; label: string; status: string; url: string | null }[] = [
    ...bundle.topics.map((t) => ({ id: t.id, type: 'topic', label: t.title.en, status: t.status, url: absoluteUrl(topicPage(t.slug)) })),
    ...bundle.claims.map((c) => {
      const slug = bundle.topics.find((t) => t.id === c.topic_id)?.slug ?? '';
      return { id: c.id, type: 'claim', label: c.statement.en, status: c.epistemic_status, url: absoluteUrl(claimPath(slug, c.anchor)) };
    }),
    ...bundle.evidence.map((e) => ({ id: e.id, type: 'evidence', label: e.title, status: e.type, url: null as string | null })),
    ...bundle.sources.map((s) => ({ id: s.id, type: 'source', label: s.title, status: s.access, url: s.url })),
  ];
  const edges = [
    ...bundle.relations.map((r) => ({ from: r.from, to: r.to, relation: r.relation, basis: 'editorial', direction: 'directed', rationale: r.rationale.en })),
    ...bundle.claims.map((c) => ({
      from: c.id,
      to: c.topic_id,
      relation: 'belongs-to',
      basis: 'record',
      direction: 'directed',
      rationale: null as string | null,
    })),
    ...bundle.claims.flatMap((c) =>
      c.evidence_ids.map((e) => ({ from: c.id, to: e, relation: 'supported-by', basis: 'record', direction: 'directed', rationale: null as string | null })),
    ),
    ...bundle.claims.flatMap((c) =>
      c.source_ids.map((s) => ({ from: c.id, to: s, relation: 'cites', basis: 'record', direction: 'directed', rationale: null as string | null })),
    ),
    ...bundle.evidence.flatMap((e) =>
      e.source_ids.map((s) => ({ from: e.id, to: s, relation: 'cites', basis: 'record', direction: 'directed', rationale: null as string | null })),
    ),
  ];
  const p = bundle.profile;
  nodes.push(
    {
      id: p.id,
      type: 'person',
      label: 'Author of Human × AI × Reality (self-described profile; name not published)',
      status: p.review_status,
      url: absoluteUrl('about/'),
    },
    ...p.principles.map((x) => ({
      id: x.id,
      type: 'principle',
      label: x.motto_en,
      status: x.assertion_type,
      url: absoluteUrl(`about/#${x.code.toLowerCase()}`),
    })),
    ...p.domains.map((d) => ({ id: d.id, type: 'domain', label: d.label_en, status: d.kinds.join('+'), url: absoluteUrl('about/#domains') })),
    ...p.works
      .filter((w) => !w.topic_id)
      .map((w) => ({ id: w.id, type: 'work', label: w.title.en ?? w.title.ko, status: 'published', url: resolveAbsolute(w.href) })),
  );
  const target = (workId: string) => {
    const w = p.works.find((x) => x.id === workId);
    return w?.topic_id ?? workId;
  };
  edges.push(
    ...p.principles.map((x) => ({
      from: p.id,
      to: x.id,
      relation: 'self_describes',
      basis: 'self-description',
      direction: 'directed',
      rationale: null as string | null,
    })),
    ...p.domains.map((d) => ({
      from: p.id,
      to: d.id,
      relation: d.kinds.includes('background') ? 'self_describes_background_in' : 'interested_in',
      basis: 'self-description',
      direction: 'directed',
      rationale: null as string | null,
    })),
    ...p.works.map((w) => ({
      from: p.id,
      to: target(w.id),
      relation: w.relationship === 'planned' ? 'plans' : w.relationship.replace(/-/g, '_'),
      basis: 'record',
      direction: 'directed',
      rationale: w.contribution.en ?? null,
    })),
    ...p.domains.flatMap((d) =>
      d.work_refs.map((r) => ({
        from: d.id,
        to: target(r.work_id),
        relation: 'related_work',
        basis: 'editorial',
        direction: 'directed',
        rationale: r.note?.ko ?? null,
      })),
    ),
  );
  return {
    schema_version: S.SCHEMA_VERSION,
    note: 'Topic-to-topic edges are editorial relevance, not causal or scientific relationships. Profile edges are self-descriptions, not verified credentials; "plans" edges are not evidence. Other edges restate record fields.',
    nodes,
    edges,
  };
}

function jsonl(items: unknown[]): string {
  return items.map((i) => JSON.stringify(i)).join('\n') + (items.length ? '\n' : '');
}

const SCHEMAS: Record<string, z.ZodType> = {
  topic: S.TopicRecord,
  claim: S.Claim,
  evidence: S.Evidence,
  source: S.Source,
  event: S.Event,
  decision: S.Decision,
  action: S.Action,
  outcome: S.Outcome,
  relation: S.Relation,
  profile: S.Profile,
};

function schemaJson(name: string, schema: z.ZodType): string {
  const js = z.toJSONSchema(schema, { target: 'draft-2020-12', unrepresentable: 'any' }) as Record<string, unknown>;
  return stableJson({ ...js, $id: absoluteUrl(`knowledge/schema/${name}.schema.json`), title: `HAR ${name} record (schema ${S.SCHEMA_VERSION})` });
}

export function llmsTxt(bundle: KnowledgeBundle): string {
  const topics = bundle.topics.map((t) => {
    const scope = t.status === 'planned' ? 'planned; no results' : `${t.status}; ${t.evidence_scope}`;
    return `- [${t.id.slice(4)} ${t.title.en}](${absoluteUrl(topicMarkdown(t.slug))}): ${scope}.`;
  });
  return `# Human × AI × Reality

> An open archive of human–AI collaboration, decisions, actions and outcomes. Research 01 is a synthetic demonstration, not production evidence. Topics 02–10 are planned and contain no results yet.

Content version ${SITE.contentVersion}; schema ${SITE.schemaVersion}. Code: MIT. Original text and synthetic data: CC BY 4.0. Every claim carries a kind and an epistemic status; synthetic or derived evidence is never labelled empirical. Korean is the primary human language; machine fields use English keys and ko/en strings. Search and AI-training crawlers are allowed, but indexing, citation or inclusion in training is not guaranteed.

## Start here
- [Knowledge index](${absoluteUrl('knowledge/index.json')}): Topic IDs, versions, links, file sizes and SHA-256 hashes, and status.
- [Method and evidence policy](${absoluteUrl('method/')}): Evidence labels, corrections and citation.
- [Research 01](${absoluteUrl(topicMarkdown('01-learning-paradox'))}): Hypotheses, derivation, assumptions and limitations.
- [Claims](${absoluteUrl('knowledge/claims.jsonl')}): Atomic claims linked to evidence.
- [Experiments](${absoluteUrl(EXPERIMENT_DIR)}): Synthetic data, model and reproduction instructions.
- [Timeline](${absoluteUrl('knowledge/events.jsonl')}): Published events only.
- [Author profile](${absoluteUrl('knowledge/profile.md')}): Self-described profile of the archive's author; no name or employer is published; work links state relationship and status.

## Topics
${topics.join('\n')}

## Optional
- [Knowledge graph](${absoluteUrl('knowledge/graph.json')}): Topics, claims, evidence and sources with explicit edges.
- [Evidence](${absoluteUrl('knowledge/evidence.json')}): Evidence records with method, origin and reproduction.
- [Sources](${absoluteUrl('knowledge/sources.json')}): External references with verification notes and access level.
- [JSON Schemas](${absoluteUrl('knowledge/schema/claim.schema.json')}): Record schemas (topic, claim, evidence, source, event, decision, action, outcome, relation, profile).
- [Guide for AI readers](${absoluteUrl('for-ai/')}): How to cite, epistemic labels and file descriptions.
`;
}

/** All machine files except index.json (which lists their hashes). */
export function contentFiles(bundle: KnowledgeBundle): MachineFile[] {
  const d = () => defaultArtifacts();
  const files: MachineFile[] = [
    { path: 'llms.txt', mediaType: 'text/plain', description: 'Short guide for language-model readers', build: () => llmsTxt(bundle) },
    { path: 'knowledge/graph.json', mediaType: 'application/json', description: 'Nodes and explicit edges', build: () => stableJson(graphObject(bundle)) },
    { path: 'knowledge/claims.jsonl', mediaType: 'application/jsonl', description: 'All claims, one JSON record per line', build: () => jsonl(bundle.claims) },
    { path: 'knowledge/evidence.json', mediaType: 'application/json', description: 'Evidence records', build: () => stableJson(bundle.evidence) },
    {
      path: 'knowledge/sources.json',
      mediaType: 'application/json',
      description: 'External sources with verification notes',
      build: () => stableJson(bundle.sources),
    },
    { path: 'knowledge/events.jsonl', mediaType: 'application/jsonl', description: 'Published events only', build: () => jsonl(bundle.events) },
    { path: 'knowledge/decisions.jsonl', mediaType: 'application/jsonl', description: 'Decision records', build: () => jsonl(bundle.decisions) },
    { path: 'knowledge/actions.jsonl', mediaType: 'application/jsonl', description: 'Action records', build: () => jsonl(bundle.actions) },
    {
      path: 'knowledge/outcomes.jsonl',
      mediaType: 'application/jsonl',
      description: 'Outcome records (empty until outcomes are observed)',
      build: () => jsonl(bundle.outcomes),
    },
    {
      path: 'knowledge/relations.json',
      mediaType: 'application/json',
      description: 'Editorial topic relations with rationale',
      build: () => stableJson(bundle.relations),
    },
    {
      path: 'knowledge/profile.md',
      mediaType: 'text/markdown',
      description: 'Self-described author profile (compact Markdown)',
      build: () => profileMarkdownText(bundle),
    },
    {
      path: 'knowledge/profile.json',
      mediaType: 'application/json',
      description: 'Self-described author profile with work links and record counts',
      build: () => stableJson(profileJsonObject(bundle)),
    },
  ];
  for (const t of bundle.topics) {
    files.push({
      path: topicMarkdown(t.slug),
      mediaType: 'text/markdown',
      description: `${t.id} as compact Markdown`,
      build: () => topicMarkdownText(t, bundle),
    });
    files.push({
      path: topicJson(t.slug),
      mediaType: 'application/json',
      description: `${t.id} record, claims, evidence and citation`,
      build: () => stableJson(topicJsonObject(t, bundle)),
    });
  }
  files.push(
    {
      path: `${EXPERIMENT_DIR}model.md`,
      mediaType: 'text/markdown',
      description: 'HAR-01 model, random-number rules and reproduction',
      build: experimentModelMarkdown,
    },
    {
      path: `${EXPERIMENT_DIR}default-data.csv`,
      mediaType: 'text/csv',
      description: 'HAR-01 default synthetic samples (seed 42)',
      build: () => d().learningCsv,
    },
    {
      path: `${EXPERIMENT_DIR}data-dictionary.json`,
      mediaType: 'application/json',
      description: 'Columns, units and missing-value rule',
      build: () => stableJson(dataDictionary()),
    },
    {
      path: `${EXPERIMENT_DIR}default-results.json`,
      mediaType: 'application/json',
      description: 'HAR-01 default results and Monte Carlo coverage',
      build: () => d().learningJson,
    },
    {
      path: `${EXPERIMENT_DIR}transfer-results.json`,
      mediaType: 'application/json',
      description: 'HAR-01 transfer experiment results',
      build: () => d().transferJson,
    },
    { path: `${EXPERIMENT_DIR}transfer-sweep.csv`, mediaType: 'text/csv', description: 'Transfer MSE by delta', build: () => d().transferSweepCsv },
    {
      path: `${EXPERIMENT_DIR}reproduce_01.py`,
      mediaType: 'text/x-python',
      description: 'Independent Python re-implementation',
      build: () => fs.readFileSync('scripts/reproduce_01.py', 'utf8'),
    },
  );
  for (const [name, schema] of Object.entries(SCHEMAS)) {
    files.push({
      path: `knowledge/schema/${name}.schema.json`,
      mediaType: 'application/schema+json',
      description: `JSON Schema for ${name} records`,
      build: () => schemaJson(name, schema),
    });
  }
  return files;
}

export function indexObject(bundle: KnowledgeBundle) {
  const files = contentFiles(bundle).map((f) => {
    const text = f.build();
    return { path: f.path, media_type: f.mediaType, bytes: bytes(text), sha256: sha256(text), description: f.description };
  });
  return {
    schema_version: S.SCHEMA_VERSION,
    project_id: SITE.projectId,
    title: 'Human × AI × Reality',
    languages: ['ko', 'en'],
    content_version: SITE.contentVersion,
    canonical_base_url: SITE.baseUrl,
    link_base_rule: 'Every relative path in this file resolves against canonical_base_url.',
    license_policy_url: 'method/#license',
    licenses: { code: SITE.licenses.code.id, original_text_and_synthetic_data: SITE.licenses.content.id, external_material: 'not covered; see each source' },
    evidence_policy:
      'Claims carry kind and epistemic_status. Synthetic or derived evidence never supports an empirical claim. Topics 02–10 are planned and have no results.',
    crawler_policy: {
      search: SITE.crawlerPolicy.search,
      training: SITE.crawlerPolicy.training,
      decided_at: SITE.crawlerPolicy.decidedAt,
      note: SITE.crawlerPolicy.note.en,
    },
    topics: bundle.topics.map((t) => ({
      id: t.id,
      slug: t.slug,
      title: t.title,
      status: t.status,
      updated_at: t.updated_at,
      content_version: t.content_version,
      claim_count: t.claim_ids.length,
      page: topicPage(t.slug),
      markdown: topicMarkdown(t.slug),
      json: topicJson(t.slug),
      evidence_scope: t.evidence_scope,
    })),
    claims: 'knowledge/claims.jsonl',
    evidence: 'knowledge/evidence.json',
    sources: 'knowledge/sources.json',
    events: 'knowledge/events.jsonl',
    decisions: 'knowledge/decisions.jsonl',
    actions: 'knowledge/actions.jsonl',
    outcomes: 'knowledge/outcomes.jsonl',
    graph: 'knowledge/graph.json',
    profile: {
      page: 'about/',
      markdown: 'knowledge/profile.md',
      json: 'knowledge/profile.json',
      revision: bundle.profile.revision,
      review_status: bundle.profile.review_status,
      assertion_type: 'self_described',
    },
    experiments: [{ topic_id: 'HAR-01', path: EXPERIMENT_DIR, model: `${EXPERIMENT_DIR}model.md` }],
    schemas: Object.keys(SCHEMAS).map((n) => `knowledge/schema/${n}.schema.json`),
    files,
    files_note: 'SHA-256 and byte counts of every machine file listed here (this index excludes itself).',
    build: { commit: process.env['HAR_BUILD_COMMIT'] ?? null },
  };
}

export function allMachineFiles(bundle: KnowledgeBundle = loadKnowledge()): MachineFile[] {
  return [
    ...contentFiles(bundle),
    { path: 'knowledge/index.json', mediaType: 'application/json', description: 'Manifest', build: () => stableJson(indexObject(bundle)) },
  ];
}

/* ------------------------------------------------------------------ */
/* HTML page registry, sitemap and RSS                                  */
/* ------------------------------------------------------------------ */

export interface PageEntry {
  path: string;
  lastmod: string;
}

export function htmlPages(bundle: KnowledgeBundle = loadKnowledge()): PageEntry[] {
  const latest =
    bundle.topics
      .map((t) => t.updated_at)
      .sort()
      .at(-1) ?? SITE.launchDate;
  return [
    { path: '', lastmod: latest },
    { path: 'research/', lastmod: latest },
    ...bundle.topics.map((t) => ({ path: topicPage(t.slug), lastmod: t.updated_at })),
    {
      path: 'timeline/',
      lastmod:
        bundle.events
          .map((e) => e.recorded_at)
          .sort()
          .at(-1) ?? latest,
    },
    { path: 'method/', lastmod: SITE.launchDate },
    { path: 'about/', lastmod: SITE.launchDate },
    { path: 'for-ai/', lastmod: latest },
    { path: EXPERIMENT_DIR, lastmod: latest },
    { path: 'knowledge/', lastmod: latest },
  ];
}

const xmlEscape = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;');

export function sitemapXml(bundle: KnowledgeBundle = loadKnowledge()): string {
  const urls = htmlPages(bundle)
    .map((p) => `  <url><loc>${xmlEscape(absoluteUrl(p.path))}</loc><lastmod>${p.lastmod}</lastmod></url>`)
    .join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`;
}

export function rssXml(bundle: KnowledgeBundle = loadKnowledge()): string {
  const events = [...bundle.events].sort((a, b) => (b.occurred_at + b.event_id).localeCompare(a.occurred_at + a.event_id));
  const items = events
    .map((e) => {
      const topic = e.topic_id ? bundle.topics.find((t) => t.id === e.topic_id) : undefined;
      const link = absoluteUrl(`timeline/#${e.event_id.toLowerCase()}`);
      const date = new Date(`${e.occurred_at}T00:00:00Z`).toUTCString();
      const title = `${e.event_type}${topic ? ` · ${topic.id}` : ''}: ${e.summary.en}`;
      return `    <item>\n      <title>${xmlEscape(title)}</title>\n      <link>${xmlEscape(link)}</link>\n      <guid isPermaLink="false">${SITE.projectId}:${e.event_id}</guid>\n      <pubDate>${date}</pubDate>\n      <description>${xmlEscape(`${e.summary.ko} / ${e.summary.en}`)}</description>\n    </item>`;
    })
    .join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
  <channel>
    <title>${xmlEscape(SITE.name)} — archive feed</title>
    <link>${xmlEscape(SITE.baseUrl)}</link>
    <atom:link href="${xmlEscape(absoluteUrl('rss.xml'))}" rel="self" type="application/rss+xml"/>
    <description>${xmlEscape('Published events only: decisions, actions, publications and corrections.')}</description>
    <language>ko</language>
${items}
  </channel>
</rss>
`;
}
