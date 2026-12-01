/** Base-aware URL helpers. All internal links go through these so the site works under /human-ai-reality/. */
import { BASE_PATH, SITE_ORIGIN } from '../../site.config';

const base = BASE_PATH.replace(/\/+$/, '');

/** Site-relative path ('research/', 'knowledge/index.json') → '/human-ai-reality/research/'. */
export function withBase(path = ''): string {
  const clean = path.replace(/^\/+/, '');
  return `${base}/${clean}`;
}

export function absoluteUrl(path = ''): string {
  return `${SITE_ORIGIN}${withBase(path)}`;
}

/** Resolve a data href (https URL or base-relative path) for use in HTML. */
export function resolveHref(href: string): string {
  return href.startsWith('https://') ? href : withBase(href);
}

export function resolveAbsolute(href: string): string {
  return href.startsWith('https://') ? href : absoluteUrl(href);
}

export const topicPage = (slug: string) => `research/${slug}/`;
export const topicMarkdown = (slug: string) => `knowledge/topics/${slug}.md`;
export const topicJson = (slug: string) => `knowledge/topics/${slug}.json`;
export const claimPath = (slug: string, anchor: string) => `research/${slug}/#${anchor}`;
