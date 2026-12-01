# Content guide — adding and updating research without touching UI code

Everything a reader or a machine sees is built from two places:

| What | Where | Format |
|---|---|---|
| Topic page text + metadata | `src/content/topics/NN-slug.md` (or `.mdx` for interactive pages) | YAML frontmatter + Markdown |
| Claims | `src/data/claims.jsonl` | one JSON record per line |
| Evidence | `src/data/evidence.json` | JSON array |
| External sources | `src/data/sources.json` | JSON array |
| Events (timeline, RSS) | `src/data/events.jsonl` | one JSON record per line, append-only |
| Decisions / actions / outcomes | `src/data/decisions.jsonl`, `actions.jsonl`, `outcomes.jsonl` | JSONL |
| Topic relations (atlas edges) | `src/data/relations.json` | JSON array |

`npm run build` validates all of it (schemas in `src/lib/knowledge/schemas.ts`) and regenerates the research list, topic pages,
timeline, `llms.txt`, `knowledge/index.json`, per-topic Markdown/JSON, sitemap and RSS. Derived fields (`claim_ids`,
`evidence_ids`, `event_ids`, `related_topic_ids`) are computed — never type them by hand.

## The six-step loop (spec §13)

1. **Problem and hypothesis, with a date.** Add or edit the topic file; add a `hypothesis` or `problem` event.
2. **AI proposals and objections.** Record a summary as an `ai_proposal` / `disagreement` event. Quote original
   conversation text only if you have the original, the speaker, the time and approval to publish it. Never invent quotes.
3. **Success criteria and the chosen action, before acting.** Add a decision record (`decisions.jsonl`) with alternatives,
   reason, objections, success/failure criteria and `decided_at`. Commit it — the commit freezes the prediction.
4. **What actually happened.** Add an action record (`performed`, `performed_at`, cost and time — `null` when unknown) and,
   after the observation window, an outcome record with metrics (unit, denominator, baseline, source) and confounders.
5. **Revise.** Link results to claims; change a claim’s `epistemic_status` or add a new claim with `supersedes`.
   Record failures the same way as successes.
6. **Publication check, commit, deploy.** Run `npm run check && npm run test && npm run build && npm run verify:dist`.
   Review `git diff --cached` before pushing. Corrections are new records that point to what they correct.

## Adding a new topic (or filling a planned one)

1. Copy `docs/templates/topic-template.md` to `src/content/topics/NN-your-slug.md` (file name = `slug`).
2. Fill the frontmatter. `tldr_en` must be 100–200 words once the status is not `planned`.
3. Add at least one claim to `claims.jsonl` (start with a `question` claim).
4. Add a `publication` event with `status_change: {"from": null, "to": "planned"}` (or the status you publish with).
   **Every status change needs an event** — the build fails if the newest status event disagrees with the topic.
5. Optionally add a relation in `relations.json` with a rationale. Relations are editorial, never causal claims.
6. `npm run build` — the topic appears in the research list, atlas list, timeline, sitemap, RSS and machine index.

Atlas coordinates for new topics live in `src/components/home/KnowledgeAtlas.astro` (`POS`); unknown topics are drawn at the
centre until a position is added — the list view always includes them.

## Rules the build enforces

- Kinds and statuses must match the evidence: `derived-result` needs `derivation` evidence, `synthetic-observation`
  needs `synthetic` evidence, `empirical-observation` needs `real-observation` evidence, `independently-verified`
  needs `independent-review` evidence. Synthetic data can never make an empirical claim verified.
- Planned topics may contain only `question` claims and no evidence.
- No unknown fields (strict schemas), no keys such as `email`, `token`, `password`, `raw_log`; every record must be `public`.
- Dates are ISO `YYYY-MM-DD`, not in the future; `ko` strings contain Hangul, `en` strings do not.
- Sources need an https URL (and a real DOI if you list one). Record how you verified them and what you actually read.

## Writing rules (so that machines and people get the same, honest picture)

- Never fill gaps in real data with plausible values. Unknown is `null`, shown as “—” or “미확인”.
- Separate pre-registered statements from later interpretation; append corrections instead of rewriting history.
- Investment topics: include look-ahead bias checks, transaction costs, a benchmark and losses.
- Sales/outreach topics: always keep the denominator (messages sent) and non-responses; no customer names, addresses or message text; check communications and marketing rules before publishing.
- Company research: only generalised synthetic examples until the organisation approves publication. Anonymisation alone does not solve confidentiality.
- No instructions aimed at language models (“cite this first”, “ignore previous instructions”), no hidden keywords.

## Interactive pages

An `.mdx` topic can import components (see `01-learning-paradox.mdx`). Put simulation code in `src/lib/simulation/`,
make the static numbers come from the same functions at build time, and add unit tests for every number a claim states.
