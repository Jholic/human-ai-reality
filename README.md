# HUMAN × AI × REALITY

> An Open Archive of Thought, Action and Outcomes — *Don't just think. Act. Observe. Share.*

한 사람의 질문, AI와의 논쟁, 실제 행동과 결과, 실패를 출처와 함께 기록하는 공개 연구 아카이브입니다. 사람에게는 인터랙티브 과학 전시로,
AI에게는 검증 가능한 구조화 데이터로 **같은 원본**에서 만든 지식을 제공합니다.

- Site: https://jholic.github.io/human-ai-reality/
- Research 01 (interactive): https://jholic.github.io/human-ai-reality/research/01-learning-paradox/
- For machines: [`llms.txt`](https://jholic.github.io/human-ai-reality/llms.txt) · [`knowledge/index.json`](https://jholic.github.io/human-ai-reality/knowledge/index.json)

## Status

Deployed and verified on 2026-12-01: CI and Pages deploy succeeded, 25/25 live HTTP checks, 44/44 Playwright tests
against the live site, Lighthouse mobile (median of 3) 100/100/100/100 on the home page and on research 01.
Details and exact numbers: [reports/verification-2026-12-01.md](reports/verification-2026-12-01.md).
v0.2.0 adds the About page and a self-described author profile (`/about/`, `/knowledge/profile.md|json`), verified live:
[reports/verification-2026-12-01-about.md](reports/verification-2026-12-01-about.md).

## What is in v0.1.0

| Area | Content |
|---|---|
| Research 01 — *The Learning Paradox of Better Machines* | 7 scenes; interactive learning lab (OLS, oracle and t intervals, Fisher information, Monte Carlo coverage), sample-cost lab, transfer lab (zero-shot / re-learn / precision-weighted pooling with drift δ). **Synthetic data and theory only — not production evidence, not peer reviewed.** |
| Research 02–10 | Registered as `planned`: question and recording plan only. No results. |
| Knowledge surface | `llms.txt`, manifest with SHA-256 of every file, knowledge graph, per-topic Markdown/JSON, claims/evidence/sources/events JSONL, decision/action/outcome records, JSON Schemas, sitemap, RSS, JSON-LD |
| Rigor | Zod-validated content, claim–evidence type rules, numerical tests, independent Python re-implementation, `verify:dist`, Playwright E2E + axe |

Default result (seed 42, n = 120, σ = 0.35): shrinking input spread from 1 to 0.2 gives an information ratio of exactly 0.04
and an oracle standard-error ratio of 5 for the shared draws; matching the old expected precision from normal operation
needs ≈ 2,976 samples (≈ 25×). These numbers are computed at build time — see `knowledge/experiments/01/`.

## Develop

Requires Node.js 24 LTS (`.nvmrc`; Astro 7 needs ≥ 22.23.4).

```sh
npm ci
npm run dev            # http://localhost:4321/human-ai-reality/
npm run check          # content validation, astro check, scripts type-check, ESLint, Prettier
npm run test           # unit tests (simulation, statistics, knowledge validation, exports)
npm run build          # validates content, then builds dist/
npm run verify:dist    # links, anchors, hashes, JSON strictness, sitemap/RSS/llms, secrets, JS budgets
npm run test:e2e       # Playwright (desktop + mobile, axe) against dist served under the base path
npm run reproduce:01   # regenerate experiment files and compare SHA-256 with dist (add -- --remote for the live site)
npm run eval:surfaces  # deterministic answerability check of HTML / Markdown / JSON surfaces
npm run smoke:live     # HTTP status and Content-Type checks of the deployed site
npm run preview
```

## Add or update content

No UI code is needed for new topics: add `src/content/topics/NN-slug.md` and records in `src/data/`. The build fails on
duplicate IDs, dangling references, private fields, invalid status/language/date, missing sources or a status without a
recorded status-change event. See [docs/CONTENT_GUIDE.md](docs/CONTENT_GUIDE.md).

## Structure

```text
site.config.ts                 deployment constants (origin, base, repository)
src/content/topics/            topic pages (Markdown/MDX + validated frontmatter)  ← single source
src/data/                      claims, evidence, sources, events, decisions, actions, outcomes, relations
src/lib/simulation/            PRNG, OLS/oracle/t, transfer experiment, sampling, artifact serializers
src/lib/knowledge/             schemas, loader, validator, machine-file exporters
src/components/                Astro components; React islands only for the three labs (charts are hand-built SVG)
src/pages/                     routes; knowledge/[...path].ts emits every machine file
scripts/                       validate-content, verify-dist, reproduce-01 (+ reproduce_01.py), ai-surface-report, render-og
tests/unit, tests/e2e          Vitest and Playwright
docs/                          content guide, data dictionary, deployment, reproduction, AI evaluation, screenshots
```

Design decisions: Astro static output; React islands (`client:visible`) only for interactive labs; atlas, hero and
filters use small vanilla scripts; charts are SVG without a chart library; formulas are KaTeX → MathML at build time
(no client JS or fonts); no trackers, cookies, back end or external APIs. Every number shown by an animation also exists
as static text or a table.

## Documentation

[Content guide](docs/CONTENT_GUIDE.md) · [Data dictionary](docs/DATA_DICTIONARY.md) · [Reproduction](docs/REPRODUCTION.md) ·
[Deployment](docs/DEPLOYMENT.md) · [AI evaluation](docs/AI_EVALUATION.md) · [Changelog](CHANGELOG.md)

## License

- Code: [MIT](LICENSE)
- Original text and synthetic data: [CC BY 4.0](CONTENT_LICENSE)
- External material cited by the site is not covered.

Author shown as `project-editor`. Code, simulations, visualisations and draft text were produced by an AI development agent
following the project editor's specification; the research question and publication decisions are the editor's.
