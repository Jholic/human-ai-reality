/**
 * npm run verify:dist — checks the built site in ./dist exactly as it will be deployed.
 * Exit code 1 on any failure. Writes a JSON report to test-results/verify-dist.json.
 */
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { gzipSync } from 'node:zlib';
import { execFileSync } from 'node:child_process';
import { BASE_PATH, SITE_ORIGIN } from '../site.config';
import { assertStrictJson } from '../src/lib/json';

const DIST = path.resolve('dist');
const BASE = BASE_PATH.replace(/\/$/, '');
const SITE_BASE = `${SITE_ORIGIN}${BASE}/`;
const failures: string[] = [];
const notes: string[] = [];
const fail = (m: string) => failures.push(m);

function walk(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(dir, e.name);
    return e.isDirectory() ? walk(p) : [p];
  });
}

if (!fs.existsSync(DIST)) {
  console.error('dist/ not found — run npm run build first');
  process.exit(1);
}
const files = walk(DIST);
const rel = (f: string) => path.relative(DIST, f).split(path.sep).join('/');
const htmlFiles = files.filter((f) => f.endsWith('.html'));
const text = (f: string) => fs.readFileSync(f, 'utf8');

/** Map a URL path under BASE to a dist file, or null if it does not exist. */
function resolveSitePath(urlPath: string): string | null {
  if (!urlPath.startsWith(`${BASE}/`) && urlPath !== BASE) return null;
  let p = decodeURIComponent(urlPath.slice(BASE.length)) || '/';
  if (p.endsWith('/')) p += 'index.html';
  const f = path.join(DIST, p);
  return fs.existsSync(f) && fs.statSync(f).isFile() ? f : null;
}

const idCache = new Map<string, Set<string>>();
function idsOf(file: string): Set<string> {
  if (!idCache.has(file)) {
    const ids = new Set<string>();
    for (const m of text(file).matchAll(/\sid="([^"]+)"/g)) ids.add(m[1] as string);
    idCache.set(file, ids);
  }
  return idCache.get(file)!;
}

// 1. Internal links, assets and fragments in every HTML page.
let internalLinks = 0;
let externalLinks = 0;
const external = new Set<string>();
for (const f of htmlFiles) {
  const html = text(f);
  const pageUrl = `/${rel(f)}`.replace(/index\.html$/, '');
  for (const m of html.matchAll(/\s(?:href|src)="([^"]+)"/g)) {
    const raw = (m[1] as string).replace(/&amp;/g, '&');
    if (raw.startsWith('mailto:') || raw.startsWith('data:')) continue;
    if (/^https?:\/\//.test(raw)) {
      if (raw.startsWith(SITE_BASE)) {
        const u = new URL(raw);
        if (!resolveSitePath(u.pathname)) fail(`${rel(f)}: absolute self link not found: ${raw}`);
        internalLinks++;
      } else {
        externalLinks++;
        external.add(raw);
      }
      continue;
    }
    const [pathPart, frag] = raw.split('#') as [string, string | undefined];
    let target: string | null;
    if (pathPart === '') target = f;
    else if (pathPart.startsWith('/')) target = resolveSitePath(pathPart.split('?')[0] as string);
    else {
      fail(`${rel(f)}: relative link without base: ${raw}`);
      continue;
    }
    internalLinks++;
    if (!target) {
      fail(`${rel(f)}: broken internal link ${raw} (page ${pageUrl})`);
      continue;
    }
    if (frag && target.endsWith('.html') && !idsOf(target).has(decodeURIComponent(frag))) fail(`${rel(f)}: missing anchor #${frag} in ${rel(target)}`);
  }
}

// 2. Per-page structure: one h1, lang, canonical, JSON-LD parses.
const pageUrls = new Set<string>();
for (const f of htmlFiles) {
  const html = text(f);
  const r = rel(f);
  const h1 = (html.match(/<h1[\s>]/g) ?? []).length;
  if (h1 !== 1) fail(`${r}: expected exactly one <h1>, found ${h1}`);
  if (!/<html lang="ko"/.test(html)) fail(`${r}: missing <html lang>`);
  const canon = [...html.matchAll(/<link rel="canonical" href="([^"]+)"/g)].map((m) => m[1]);
  if (canon.length !== 1) fail(`${r}: expected one canonical, found ${canon.length}`);
  else if (r !== '404.html') {
    const expected = SITE_BASE + r.replace(/index\.html$/, '');
    if (canon[0] !== expected) fail(`${r}: canonical ${canon[0]} != ${expected}`);
    pageUrls.add(expected);
  }
  for (const m of html.matchAll(/<meta property="og:(?:image|url)" content="([^"]+)"/g)) {
    if (!resolveSitePath(new URL(m[1] as string).pathname)) fail(`${r}: og target not found: ${m[1]}`);
  }
  for (const m of html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)) {
    try {
      const j = JSON.parse(m[1] as string);
      if (!j['@context'] || !j['@type']) fail(`${r}: JSON-LD without @context/@type`);
    } catch (e) {
      fail(`${r}: invalid JSON-LD: ${(e as Error).message}`);
    }
  }
}

// 3. Machine files: strict JSON, JSONL, hashes in the manifest.
const indexFile = path.join(DIST, 'knowledge/index.json');
const index = JSON.parse(text(indexFile));
for (const f of files.filter((x) => x.endsWith('.json'))) {
  try {
    assertStrictJson(text(f));
  } catch (e) {
    fail(`${rel(f)}: ${(e as Error).message}`);
  }
}
for (const f of files.filter((x) => x.endsWith('.jsonl'))) {
  text(f)
    .split('\n')
    .forEach((line, i) => {
      if (!line.trim()) return;
      try {
        assertStrictJson(line);
      } catch (e) {
        fail(`${rel(f)}:${i + 1}: ${(e as Error).message}`);
      }
    });
}
for (const entry of index.files as { path: string; bytes: number; sha256: string }[]) {
  const f = path.join(DIST, entry.path);
  if (!fs.existsSync(f)) {
    fail(`index.json lists missing file ${entry.path}`);
    continue;
  }
  const buf = fs.readFileSync(f);
  const sha = createHash('sha256').update(buf).digest('hex');
  if (sha !== entry.sha256) fail(`hash mismatch for ${entry.path}`);
  if (buf.length !== entry.bytes) fail(`byte count mismatch for ${entry.path}`);
}
if (index.canonical_base_url !== SITE_BASE) fail(`index.json canonical_base_url ${index.canonical_base_url} != ${SITE_BASE}`);
if (index.topics.length !== 10) fail(`index.json should list 10 topics, found ${index.topics.length}`);
for (const t of index.topics)
  for (const k of ['page', 'markdown', 'json']) if (!resolveSitePath(`${BASE}/${t[k]}`)) fail(`index.json topic ${t.id} ${k} missing: ${t[k]}`);

// 4. sitemap, RSS and llms.txt links resolve.
const sitemap = text(path.join(DIST, 'sitemap.xml'));
const locs = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1] as string);
for (const l of locs) if (!resolveSitePath(new URL(l).pathname)) fail(`sitemap loc not found: ${l}`);
for (const u of pageUrls) if (!locs.includes(u)) fail(`page missing from sitemap: ${u}`);
const rss = text(path.join(DIST, 'rss.xml'));
const items = (rss.match(/<item>/g) ?? []).length;
const events = text(path.join(DIST, 'knowledge/events.jsonl')).trim().split('\n').length;
if (items !== events) fail(`rss items ${items} != events ${events}`);
for (const m of rss.matchAll(/<link>([^<]+)<\/link>/g)) if (!resolveSitePath(new URL(m[1] as string).pathname)) fail(`rss link not found: ${m[1]}`);
const llms = text(path.join(DIST, 'llms.txt'));
for (const m of llms.matchAll(/\]\((https:[^)]+)\)/g)) {
  const u = new URL(m[1] as string);
  if (!(m[1] as string).startsWith(SITE_BASE)) fail(`llms.txt link outside site: ${m[1]}`);
  else if (!resolveSitePath(u.pathname)) fail(`llms.txt link not found: ${m[1]}`);
}

// 5. Placeholders, secrets, personal data patterns in everything we publish.
const textual = files.filter((f) => /\.(html|json|jsonl|md|txt|xml|csv|js|css|py|svg)$/.test(f));
const forbidden: [RegExp, string][] = [
  [/ACTUAL_BASE/, 'placeholder ACTUAL_BASE'],
  [/\bTODO\b|\bTBD\b|\bFIXME\b|PLACEHOLDER|[Ll]orem ipsum/, 'placeholder text'],
  [/\bgh[pousr]_[A-Za-z0-9]{30,}/, 'GitHub token'],
  [/AKIA[0-9A-Z]{16}/, 'AWS key'],
  [/-----BEGIN [A-Z ]*PRIVATE KEY-----/, 'private key'],
  [/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.(com|net|org|io|kr|co)\b/, 'e-mail address'],
];
for (const f of textual) {
  const t = text(f);
  for (const [re, label] of forbidden) {
    const m = re.exec(t);
    if (m) {
      // The bundled React runtime mentions "TODO" in a comment-free build? keep strict but report context.
      fail(`${rel(f)}: ${label} found ("${t.slice(Math.max(0, m.index - 30), m.index + 40).replace(/\s+/g, ' ')}")`);
    }
  }
  if (!f.endsWith('.js') && t.includes('[object Object]')) fail(`${rel(f)}: [object Object] in published content`);
  // Data files must never carry non-finite numbers; HTML must not render them as values.
  if (/\.(csv|jsonl?)$/.test(f) && /(^|[,:\[\s])-?(NaN|Infinity)([,\]\s}]|$)/m.test(t)) fail(`${rel(f)}: NaN/Infinity value`);
  if (f.endsWith('.html') && />\s*-?(NaN|Infinity)\s*</.test(t)) fail(`${rel(f)}: NaN/Infinity rendered as a value`);
}

// 5b. Owner-specific sensitive terms. The list lives OUTSIDE the repository (it would itself reveal private
// details), so this check runs only where that file exists — normally the owner's machine. CI reports "skipped".
const termsFile = process.env['HAR_PRIVATE_TERMS_FILE'] ?? path.resolve('..', 'har-private', 'sensitive-terms.txt');
if (fs.existsSync(termsFile)) {
  const terms = fs
    .readFileSync(termsFile, 'utf8')
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith('#'))
    .map((l) => l.toLowerCase());
  let tracked: string[] = [];
  try {
    tracked = execFileSync('git', ['ls-files'], { encoding: 'utf8' })
      .split('\n')
      .filter((f) => f && f !== 'package-lock.json' && fs.existsSync(f) && /\.(astro|ts|tsx|md|mdx|json|jsonl|css|yml|txt|py|svg|mjs|js)$/.test(f));
  } catch {
    /* not a git checkout */
  }
  const scan = [...textual, ...tracked.map((f) => path.resolve(f))];
  let hits = 0;
  for (const f of scan) {
    const t = fs.readFileSync(f, 'utf8').toLowerCase();
    for (const term of terms) {
      if (t.includes(term)) {
        hits++;
        fail(`private term found in ${path.relative(process.cwd(), f)} (term #${terms.indexOf(term) + 1} of the local list)`);
      }
    }
  }
  notes.push(`private-term scan: ${terms.length} local terms × ${scan.length} files (dist + tracked), ${hits} hit(s)`);
} else {
  notes.push('private-term scan: skipped (no local list; see docs/CONTENT_GUIDE.md)');
}

// 6. Size and JS budgets (gzip, all JS reachable from the page).
const totalBytes = files.reduce((s, f) => s + fs.statSync(f).size, 0);
if (totalBytes > 20 * 1024 * 1024) fail(`dist is ${(totalBytes / 1e6).toFixed(1)} MB (> 20 MB budget)`);
function jsClosure(entry: string, seen = new Set<string>()): Set<string> {
  if (seen.has(entry) || !fs.existsSync(entry)) return seen;
  seen.add(entry);
  const src = text(entry);
  for (const m of src.matchAll(/(?:from|import)\s*\(?\s*["']([^"']+\.js)["']/g)) {
    const spec = m[1] as string;
    const next = spec.startsWith('/') ? resolveSitePath(spec) : path.resolve(path.dirname(entry), spec);
    if (next) jsClosure(next, seen);
  }
  return seen;
}
function pageJs(file: string) {
  const html = text(file);
  const entries = new Set<string>();
  for (const m of html.matchAll(/(?:src|component-url|renderer-url)="([^"]+\.js)"/g)) {
    const f = resolveSitePath(m[1] as string);
    if (f) entries.add(f);
  }
  for (const m of html.matchAll(/<script type="module">([\s\S]*?)<\/script>/g)) {
    for (const im of (m[1] as string).matchAll(/["'](\/[^"']+\.js)["']/g)) {
      const f = resolveSitePath(im[1] as string);
      if (f) entries.add(f);
    }
  }
  const all = new Set<string>();
  for (const e of entries) jsClosure(e).forEach((x) => all.add(x));
  const inline = [...html.matchAll(/<script(?: type="module")?>([\s\S]*?)<\/script>/g)].map((m) => m[1] as string).join('\n');
  const raw = [...all].reduce((s, f) => s + fs.statSync(f).size, 0) + Buffer.byteLength(inline);
  const gz = [...all].reduce((s, f) => s + gzipSync(fs.readFileSync(f)).length, 0) + (inline ? gzipSync(Buffer.from(inline)).length : 0);
  return { files: all.size, raw, gz };
}
const budgets: Record<string, number> = { 'index.html': 120 * 1024, 'research/01-learning-paradox/index.html': 220 * 1024 };
const jsReport: Record<string, { files: number; raw: number; gz: number; budget: number | null }> = {};
for (const f of htmlFiles) {
  const r = rel(f);
  const js = pageJs(f);
  jsReport[r] = { ...js, budget: budgets[r] ?? null };
  if (budgets[r] !== undefined && js.gz > (budgets[r] as number)) fail(`${r}: JS ${js.gz} B gzip exceeds budget ${budgets[r]} B`);
}

notes.push(`${htmlFiles.length} HTML pages, ${files.length} files, ${(totalBytes / 1024 / 1024).toFixed(2)} MB total`);
notes.push(`${internalLinks} internal links/assets checked, ${externalLinks} external links (${external.size} unique, not fetched)`);
notes.push(`${index.files.length} manifest hashes verified; ${locs.length} sitemap URLs; ${items} RSS items`);
for (const k of Object.keys(budgets)) {
  const j = jsReport[k]!;
  notes.push(
    `JS ${k}: ${j.files} files, ${(j.raw / 1024).toFixed(1)} KB raw, ${(j.gz / 1024).toFixed(1)} KB gzip (budget ${((budgets[k] as number) / 1024).toFixed(0)} KB)`,
  );
}

fs.mkdirSync('test-results', { recursive: true });
fs.writeFileSync(
  'test-results/verify-dist.json',
  JSON.stringify({ ok: failures.length === 0, failures, notes, js: jsReport, external: [...external].sort() }, null, 2),
);
notes.forEach((n) => console.log(`• ${n}`));
if (failures.length) {
  console.error(`\n✗ verify:dist failed with ${failures.length} problem(s):`);
  failures.slice(0, 80).forEach((f) => console.error(`  - ${f}`));
  process.exit(1);
}
console.log('\n✓ verify:dist passed');
