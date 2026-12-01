# Data dictionary (schema 1.0.0)

Authoritative definitions are the Zod schemas in `src/lib/knowledge/schemas.ts`; JSON Schemas generated from them are
published at `/knowledge/schema/*.schema.json`. All machine files are UTF-8. Dates are ISO 8601 (`YYYY-MM-DD`).
Localized strings are objects `{ "ko": "...", "en": "..." }`. Paths in records are relative to the site base
(`https://jholic.github.io/human-ai-reality/`) unless they start with `https://`. Unknown values are `null`; JSON never
contains `NaN` or `Infinity`.

## Topic (`/knowledge/topics/<slug>.json` → `record`)
| field | meaning |
|---|---|
| `schema_version` | `1.0.0` |
| `id`, `slug` | `HAR-NN`, `NN-kebab-case`; the slug is also the page path `research/<slug>/` |
| `title`, `summary`, `question`, `format` | ko/en text |
| `category` | `industrial-learning`, `ai-economics`, `human-cognition`, `field-experiments`, `markets`, `decision-science` |
| `tags` | kebab-case keywords |
| `status` | `planned`, `draft`, `interactive-demo`, `evidence-collected`, `independently-reviewed`, `archived` |
| `content_version` | semantic version of the topic text |
| `published_at` | date the topic (or plan) was first published; not a completion date; nullable |
| `updated_at` | last content change |
| `authors` | author IDs (`src/data/authors.json`) |
| `ai_assistance` | roles the AI played (drafting, implementation, …) and a disclosure; AI is never listed as an author |
| `claim_ids`, `evidence_ids`, `event_ids`, `related_topic_ids` | derived at build time from the other files |
| `license_id` | `CC-BY-4.0` or null (undecided) |
| `links` | extra links (`rel`, `href`, `label`) |
| `limitations`, `record_plan` | ko/en lists |
| `tldr_en` | English TL;DR (100–200 words once published beyond `planned`) |
| `evidence_scope` | plain statement of what kind of evidence exists |

## Claim (`/knowledge/claims.jsonl`)
`id` (`HAR-NN-CNNN`), `topic_id`, `statement` (ko/en), `kind` (`question`, `hypothesis`, `derived-result`,
`synthetic-observation`, `empirical-observation`, `interpretation`), `epistemic_status` (`proposed`,
`derived-under-assumptions`, `illustrated-by-simulation`, `observed-unreviewed`, `independently-verified`, `contradicted`,
`withdrawn`), `evidence_ids`, `assumptions`, `limitations`, `counterexamples`, `source_ids`, `anchor`
(`claim-har-nn-cnnn`, the HTML id on the topic page), `version`, `updated_at`, `supersedes` (claim id or null).
Allowed kind/status/evidence combinations are listed on `/method/#rules`.

## Evidence (`/knowledge/evidence.json`)
`id` (`HAR-NN-ENNN`), `topic_id`, `type` (`derivation`, `synthetic`, `public-literature`, `real-observation`,
`independent-review`), `title`, `description`, `source_ids`, `artifact_links` (`href`, `media_type`, `description`),
`method`, `data_origin` (`none`, `synthetic`, `public`, `owner-approved-anonymized`), `synthetic` (generator, version,
PRNG, seed rule, params, code path, schema link — required for synthetic evidence), `reproduction`, `limitations`,
`license_id`, `review_status` (`not-reviewed`, `owner-reviewed`, `independently-reviewed`).

## Source (`/knowledge/sources.json`)
`id` (`SRC-…`), `type`, `title`, `authors`, `year`, `venue`, `doi` (only real DOIs), `url` (https), `accessed_at`,
`access` (`full-text-read`, `abstract-read`, `metadata-only`, `documentation-read`), `used_for`, `verification`
(how the metadata was checked).

## Event (`/knowledge/events.jsonl`)
`event_id` (`EVT-NNNN`), `topic_id` (nullable for project-level events), `event_type` (`problem`, `hypothesis`,
`ai_proposal`, `disagreement`, `decision`, `action`, `outcome`, `learning`, `correction`, `publication`), `occurred_at`
+ `occurred_at_precision` (`day`, `month`, `year`), `recorded_at`, `actor_type` (`human`, `ai`, `human-with-ai`,
`automation`), `summary`, `decision_id`, `action_id`, `outcome_id`, `artifact_ids` (claim/evidence ids),
`status_change` (`from`, `to`) or null, `visibility` (always `public` in this repository), `review_status`,
`supersedes`.

## Decision / Action / Outcome
- Decision: `decision_id`, `topic_id`, `question`, `alternatives`, `chosen`, `rationale` (null if not recorded),
  `objections`, `success_criteria`, `failure_criteria`, `decided_at`, `decided_by`, `visibility`.
- Action: `action_id`, `decision_id`, `description`, `performed`, `performed_at`, `cost` (`amount`, `currency`, `basis`)
  or null, `time_spent_hours` or null, `evidence_hrefs`, `visibility`.
- Outcome: `outcome_id`, `action_id`, `observation_window` (`start`, `end`), `metrics` (`name`, `value`, `unit`,
  `denominator`, `baseline`, `source`), `expected_vs_actual`, `confounders`, `disclosure_scope`, `visibility`.
  `outcomes.jsonl` is empty in v0.1.0 because no outcome has been observed.

## Experiment 01 files (`/knowledge/experiments/01/`)
- `default-data.csv` — columns `i, z, e, x_old, y_old, x_new, y_new, seed, n, a, beta, sigma, s_old, s_new,
  generator_version`; all quantities dimensionless; no missing values. Column meanings: `data-dictionary.json`.
- `default-results.json` — fitted slope/intercept, Sxx, E[Sxx], oracle SE/CI/information, residual-based SE/CI (t, df),
  ratios, sample-size approximation, 400-replication Monte Carlo means, SDs and coverage.
- `transfer-results.json` — single run (estimates, squared errors, weights), Monte Carlo (R = 300) MSE ± MC standard error,
  mean conditional MSE, break-even δ, the δ sweep, and the δ = 0.5 comparison.
- `transfer-sweep.csv` — `delta, mse_A_zero_shot, mse_B_new_only, mse_C_pooled, reps, seed, …`.
- `model.md` — equations, random-number rules and reproduction commands; `reproduce_01.py` — independent Python check.

## Index (`/knowledge/index.json`)
Project metadata, licences, crawler policy, the 10 topics (status, paths, claim count), paths of every record file,
experiments, schemas, and `files[]` with `path`, `media_type`, `bytes` and `sha256` of every machine file except
`index.json` itself. `build.commit` is the Git commit when built in GitHub Actions.

## Profile (`/knowledge/profile.json`, source `src/data/profile.json`)
`id` (`har:person:author`), `type` (`PersonProfile`), `display_name` (omitted while the name is not published), `revision`,
`review_status` (`candidate`, `owner-approved`), `last_reviewed`, `disclosure` (name, employer, affiliation and degree details,
contact, photo), `hero` (eyebrow, headline ko/en, subtitle, intro, five `concepts` linked to domains), `who_i_am`,
`principles[]` (`id`, `code` P01–P06, title, `motto_en`, text, optional hypothetical `example`, `limit`, `work_refs`,
`assertion_type`, `origin`), `values` (four items with `common_meaning` and `now`, `additions`, `closing`),
`ai_relationship` (paragraphs and the six-step `loop` with `needs` and `can_fail`), `acting` (paragraphs and six steps),
`domains[]` (`label_en`, text, `kinds` background/interest/demonstrated, `work_refs`), `domains_note`, `ambition`,
`why_publish`, `collaboration`, `independence`, `english_profile`, `works[]` (`id`, `topic_id`, title, `href`, `work_type`,
`relationship`, `contribution`). The exported JSON adds each work's current `status` and `url`, `loop_records` and
`acting_counts`, all computed from the records. Text objects are `{ "ko": ..., "en"?: ... }`; English appears only where an
English original exists.
