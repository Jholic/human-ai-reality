# Verification record — v0.2.0 About page (2026-12-01)

Measured on 2026-12-01 after owner approval (DEC-0002). Nothing here is estimated.

## Deployment
- Commit served by the site: `82da6b6fa47d583626cd6e45e99f547ddd3f950e` (`build.commit` in `/knowledge/index.json`, content version 0.2.0)
- CI run 46592328454 — success; Deploy run 46592550275 — success
- New URLs (HTTP 200): `/about/` (text/html), `/knowledge/profile.md` (text/markdown), `/knowledge/profile.json` and
  `/knowledge/schema/profile.schema.json` (application/json)

## Tests
| suite | result |
|---|---|
| `npm run check` | content valid (16 events); astro check 0 errors; ESLint/Prettier clean |
| `npm run test` | 69 passed (adds profile validation and export tests) |
| `npm run verify:dist` | passed; local sensitive-term scan of build output and tracked files: 0 hits |
| E2E local (desktop + mobile) | 49 passed (About interactions by mouse and keyboard, no-JS panels, 360 px, axe dark/light/mobile) |
| E2E live | 49 passed against https://jholic.github.io/human-ai-reality/ |
| `npm run smoke:live` | 25/25 |
| `npm run reproduce:01 -- --remote` | 4 files byte-identical, 3 within the documented 1e-12 tolerance (unchanged from v0.1.0) |
| live sensitive-term scan (local list, not committed) | 69 published pages/files, 0 hits |

## Profile checks (live)
`profile.json`: no `display_name`; `review_status` owner-approved, `last_reviewed` 2026-12-01; disclosure — name, employer,
affiliation/degree details not published, contact GitHub Issues only, no photo. Research 01 page no longer contains the
generalized wording (correction EVT-0015; model, data and numbers unchanged).

## Lighthouse (live, 13.6.0, mobile preset, simulated throttling, headless Chrome 158 on macOS; median of 3)
| page | Performance | Accessibility | Best Practices | SEO | LCP | CLS | TBT |
|---|---|---|---|---|---|---|---|
| /about/ | 100 | 100 | 100 | 100 | 0.95 s | 0 | 0 ms |

Automated accessibility checks do not prove full WCAG 2.2 AA conformance; no manual screen-reader audit was done.
