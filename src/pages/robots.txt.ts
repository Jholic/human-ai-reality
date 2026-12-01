import type { APIRoute } from 'astro';
import { absoluteUrl } from '../lib/paths';
import { SITE } from '../config/site';

// NOTE: crawlers only read robots.txt at the origin root. On a GitHub project site this file is served at
// /<repo>/robots.txt and is informational; it becomes effective only if the site moves to its own origin.
export const GET: APIRoute = () =>
  new Response(
    `# ${SITE.name} — crawler policy decided by the owner on ${SITE.crawlerPolicy.decidedAt}: search and AI training allowed.\n` +
      `# This file is effective only when served from an origin root (e.g. a future custom domain).\n` +
      `User-agent: *\nAllow: /\n\nSitemap: ${absoluteUrl('sitemap.xml')}\n`,
    { headers: { 'Content-Type': 'text/plain; charset=utf-8' } },
  );
