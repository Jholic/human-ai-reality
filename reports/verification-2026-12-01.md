# Verification record — v0.1.0 (2026-12-01)

Every number below was measured on 2026-12-01. Nothing here is estimated.

## Deployment
- Repository: https://github.com/Jholic/human-ai-reality (public)
- Site: https://jholic.github.io/human-ai-reality/ (GitHub Pages, source: GitHub Actions)
- Verified commit served by the site: `bff1efce8a84b57e4291543b310269b100b79d6f` (`build.commit` in `/knowledge/index.json`)
- Workflows: CI run 46583005818 — success (check, unit, build, verify:dist, reproduce:01, eval:surfaces, Playwright E2E);
  Deploy run 46583155626 — success (rebuild of the CI-verified commit, verify:dist, upload `dist/`, deploy-pages).
  First release commit `8dea1ef`: CI 46582223885 and Deploy 46582430919 — success.

## Tests (local, macOS arm64, Node 24.22.3; CI, ubuntu-latest, Node 24)
| suite | command | result |
|---|---|---|
| content validation | `npm run validate:content` | 10 topics, 20 claims, 5 evidence, 10 sources, 13 events, 8 relations — valid |
| types / lint / format | `npm run check` | astro check 0 errors; tsc 0 errors; ESLint 0 problems; Prettier clean |
| unit | `npm run test` | 58 passed (5 files) |
| dist | `npm run verify:dist` | passed — 19 HTML pages, 799 internal links/assets, 46 manifest hashes, 18 sitemap URLs, 13 RSS items |
| E2E local | `npm run test:e2e -- --project=desktop --project=mobile` | 44 passed (axe: WCAG 2.0/2.1/2.2 A/AA + best-practice, dark and light) |
| E2E live | `E2E_BASE_URL=https://jholic.github.io/human-ai-reality/ npx playwright test --project=desktop --project=mobile` | 44 passed |
| live HTTP | `npm run smoke:live` | 25/25 checks passed |

## Scientific model (default: seed 42, n = 120, a = 0.5, β = 1.5, σ = 0.35, s_old = 1, s_new = 0.2)
- β̂ older / improved: 1.5511 / 1.7554; oracle SE 0.0333 / 0.1665; Sxx 110.461 / 4.418
- information ratio 0.04 and oracle SE ratio 5 (equal to (s_new/s_old)² and s_old/s_new within 1e-12, tested)
- required samples for the old expected precision: 1 + 119 × 25 = 2,976 (≈ 25×)
- slope Monte Carlo (R = 400): oracle 95% coverage 93.5% (binomial SE ≈ 1.1 pp); R = 2000 in unit tests: 93–97% band passed
- transfer Monte Carlo (R = 300), mean squared slope error: δ = 0 → A 0.00109, B 0.0232, C 0.001056; δ = 0.5 → A 0.2521, B 0.0232, C 0.2327;
  pooling stops beating new-only at δ ≈ −0.156 / 0.153
- independent Python re-implementation agrees with TypeScript within 1e-12 relative (seeds 42, 0, 4294967295, 123456789)

## Reproducibility across platforms
`npm run reproduce:01 -- --remote` (macOS arm64 vs files built on Linux x86-64): 4 files byte-identical
(`default-data.csv`, `model.md`, `data-dictionary.json`, `reproduce_01.py`); 3 Monte Carlo result files equal within
1e-12 relative, maximum observed relative difference 3.4 × 10⁻¹⁶ (last digit). Documented in docs/REPRODUCTION.md.

## Machine readability (live)
Content-Type returned by GitHub Pages: `.html` text/html; `.json` application/json; `.md` text/markdown;
`.csv` text/csv; `llms.txt` text/plain; `sitemap.xml`, `rss.xml` application/xml; **`.jsonl` application/octet-stream**
(host-controlled; documented on /for-ai/). Unknown path → 404 page.
Sizes: `llms.txt` 3,768 bytes (322 words); `index.json` + `llms.txt` + topic-01 Markdown are listed with exact bytes on /for-ai/.
Deterministic answerability (`npm run eval:surfaces`): HTML 8/8, Markdown 8/8, JSON 8/8 questions; no AI model was run.

## Performance and accessibility (live, Lighthouse 13.6.0, mobile preset, simulated throttling, headless Chrome 158 on macOS; median of 3 runs)
| page | Performance | Accessibility | Best Practices | SEO | LCP | CLS | TBT |
|---|---|---|---|---|---|---|---|
| / | 100 | 100 | 100 | 100 | 0.91 s | 0 | 0 ms |
| /research/01-learning-paradox/ | 100 | 100 | 100 | 100 | 1.14 s | 0 | 0 ms |

JS shipped (gzip, all modules reachable from the page, measured by verify:dist): home 2.6 KB (budget 120 KB);
research 01 93.4 KB (budget 220 KB). Total `dist/` ≈ 1.5 MB.

Lab input response (live, desktop Chrome, Motion Off; time from input event to two animation frames later, 15 samples):
s_new slider median 33 ms, p90 34 ms at 1× and 4× CPU throttling; δ slider median 33 ms, max 69 ms at 4×.
Monte Carlo recomputation (debounced 150–250 ms): transfer R = 300 takes 12 ms at n = 120 and 52 ms at n = 1000;
slope R = 400 takes 13 ms / 46 ms (Node 24, Apple silicon). INP from real users is not measured (no analytics).

Automated accessibility checks passing does not mean full WCAG 2.2 AA conformance; no manual screen-reader audit was done.
