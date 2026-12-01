# Deployment — GitHub Pages (free, project site)

- Repository: `https://github.com/Jholic/human-ai-reality` (public)
- Site: `https://jholic.github.io/human-ai-reality/` (`site` and `base` are set in `site.config.ts`)
- Hosting limits (GitHub Docs, read 2026-12-01): published site ≤ 1 GB, soft bandwidth 100 GB/month, deployments time out
  after 10 minutes; Pages is not for online business, e-commerce or commercial SaaS. This site has no sales, payments,
  logins, back end, trackers or paid APIs.

## Workflows
- `.github/workflows/ci.yml` — on pull requests, pushes to `main` and manual runs: `npm ci` → `npm run check`
  (content validation, `astro check`, script type-check, ESLint, Prettier) → `npm run test` → `npm run build` →
  `npm run verify:dist` → `npm run reproduce:01` → Playwright E2E (Chromium, desktop + mobile, axe).
- `.github/workflows/deploy.yml` — runs only after CI succeeds on `main` (`workflow_run`) or manually. It checks out the
  exact commit CI verified, rebuilds, re-runs `verify:dist`, uploads only `dist/` with `actions/upload-pages-artifact@v5`
  and deploys with `actions/deploy-pages@v5`. Permissions: `contents: read`; the deploy job adds `pages: write` and
  `id-token: write`; environment `github-pages`; concurrency group `pages`.

## One-time repository settings
Settings → Pages → Build and deployment → Source: **GitHub Actions**. (Done via the API when the repository was created:
`gh api -X POST repos/Jholic/human-ai-reality/pages -f build_type=workflow`.)

## Moving to a custom domain or a root user site
1. Edit `site.config.ts` (`SITE_ORIGIN`, `BASE_PATH` — use `''` for a root site) and rebuild; every link, canonical,
   sitemap and manifest URL follows.
2. For a custom domain add `public/CNAME` and configure DNS.
3. Only an origin-root `robots.txt` is honoured by crawlers. On a project site `/human-ai-reality/robots.txt` is
   informational. The owner chose to allow search and AI-training crawlers (2026-12-01); no root user site exists,
   so no root robots.txt overrides that.

## Local commands
```sh
npm ci
npm run dev            # http://localhost:4321/human-ai-reality/
npm run check          # validate content + types + lint + format
npm run test           # unit tests
npm run build && npm run verify:dist
npm run test:e2e       # builds must exist; serves dist on :4322 under the base path
npm run preview
```
E2E against the live site: `E2E_BASE_URL=https://jholic.github.io/human-ai-reality/ npx playwright test --project=desktop --project=mobile`.
