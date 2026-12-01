# Changelog

All notable changes to content and code. Corrections to published claims are also recorded as
`correction` events in `src/data/events.jsonl` (append-only).

## [0.2.0] — 2026-12-01

### Added
- About page "The human behind HAR": concept constellation, scroll-assembled "Who I am", interactive map of six thinking
  principles (definition, hypothetical example, linked works, limits), value cards (common meaning ↔ current interpretation),
  Human × AI × Reality loop with real record links, Explore → Share steps counted from the archive, domain × work filter
  with relationship and status, record-relationship diagram, provenance and English profile.
- `src/data/profile.json` (validated) → `/knowledge/profile.md`, `/knowledge/profile.json`, profile JSON Schema, graph nodes
  and edges, manifest and `llms.txt` entries. Home "human behind" card; About link and independence statement in the footer.
- Local-only sensitive-term scan in `verify:dist`.
- Owner approval recorded as DEC-0002 / ACT-0002 and events EVT-0014–0016.

### Changed
- Research 01 wording generalized (content version 0.1.1; HAR-01-C008 v1.1.0). Model, data, numbers and conclusions unchanged.
- Content version 0.2.0.

## [0.1.0] — 2026-12-01

First public release.

### Added
- Astro 7 static site with base-aware routing for GitHub Pages (`/human-ai-reality/`).
- Landing page: knowledge loop, manifesto, knowledge atlas (10 real topics, editorial relations only), featured research, archive feed of real events, Human/AI surfaces.
- Research 01 — *The Learning Paradox of Better Machines*: seven scenes, interactive learning lab (Scene 03), sample-cost lab (Scene 04) and transfer lab (Scene 05), all computed from one simulation module; static build-time results for readers without JavaScript.
- Topics 02–10 registered with status `planned` (question and recording plan only; no results).
- Knowledge surface: `llms.txt`, `knowledge/index.json` (with SHA-256 of every machine file), `graph.json`, per-topic Markdown/JSON, `claims.jsonl`, `evidence.json`, `sources.json`, `events.jsonl`, decision/action/outcome records, JSON Schemas, sitemap, RSS, JSON-LD.
- Synthetic data and reproduction: `npm run reproduce:01`, independent Python re-implementation (`scripts/reproduce_01.py`).
- Validation: Zod schemas, reference/kind/status/privacy checks, unit tests, Playwright E2E with axe, `verify:dist`.
- Licenses: MIT (code), CC BY 4.0 (original text and synthetic data).
- Live smoke test (`npm run smoke:live`) and a verification record in `reports/`.

### Fixed (before tagging)
- Heading order on research pages (h2 → h3) and the research list.
- `reproduce:01` now distinguishes byte-identical files from values equal within the documented 1e-12 tolerance.
