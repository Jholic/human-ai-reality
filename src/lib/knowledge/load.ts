/**
 * Reads the knowledge base from disk (works in Astro builds, tsx scripts and Vitest).
 * Paths are resolved from the repository root (process.cwd()); npm scripts run from there.
 */
import fs from 'node:fs';
import path from 'node:path';
import YAML from 'yaml';

export const DATA_DIR = 'src/data';
export const TOPICS_DIR = 'src/content/topics';

export interface RawTopicFile {
  file: string;
  frontmatter: unknown;
  body: string;
}

export interface RawBundle {
  topicFiles: RawTopicFile[];
  claims: unknown[];
  evidence: unknown[];
  sources: unknown[];
  events: unknown[];
  decisions: unknown[];
  actions: unknown[];
  outcomes: unknown[];
  relations: unknown[];
  authors: unknown[];
  profile: unknown;
  parseErrors: string[];
}

export function splitFrontmatter(text: string): { frontmatter: string; body: string } | null {
  const m = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/.exec(text);
  if (!m) return null;
  return { frontmatter: m[1] as string, body: m[2] as string };
}

function readJsonArray(file: string, errors: string[]): unknown[] {
  try {
    const v = JSON.parse(fs.readFileSync(file, 'utf8'));
    if (!Array.isArray(v)) {
      errors.push(`${file}: expected a JSON array`);
      return [];
    }
    return v;
  } catch (e) {
    errors.push(`${file}: ${(e as Error).message}`);
    return [];
  }
}

function readJsonObject(file: string, errors: string[]): unknown {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch (e) {
    errors.push(`${file}: ${(e as Error).message}`);
    return null;
  }
}

function readJsonl(file: string, errors: string[]): unknown[] {
  const out: unknown[] = [];
  const text = fs.readFileSync(file, 'utf8');
  text.split('\n').forEach((line, i) => {
    if (line.trim() === '') return;
    try {
      out.push(JSON.parse(line));
    } catch (e) {
      errors.push(`${file}:${i + 1}: ${(e as Error).message}`);
    }
  });
  return out;
}

export function readRaw(root = process.cwd()): RawBundle {
  const errors: string[] = [];
  const d = (f: string) => path.join(root, DATA_DIR, f);
  const topicDir = path.join(root, TOPICS_DIR);
  const topicFiles: RawTopicFile[] = fs
    .readdirSync(topicDir)
    .filter((f) => /\.(md|mdx)$/.test(f))
    .sort()
    .map((file) => {
      const text = fs.readFileSync(path.join(topicDir, file), 'utf8');
      const split = splitFrontmatter(text);
      if (!split) {
        errors.push(`${file}: missing YAML frontmatter`);
        return { file, frontmatter: null, body: text };
      }
      try {
        return { file, frontmatter: YAML.parse(split.frontmatter), body: split.body };
      } catch (e) {
        errors.push(`${file}: ${(e as Error).message}`);
        return { file, frontmatter: null, body: split.body };
      }
    });
  return {
    topicFiles,
    claims: readJsonl(d('claims.jsonl'), errors),
    evidence: readJsonArray(d('evidence.json'), errors),
    sources: readJsonArray(d('sources.json'), errors),
    events: readJsonl(d('events.jsonl'), errors),
    decisions: readJsonl(d('decisions.jsonl'), errors),
    actions: readJsonl(d('actions.jsonl'), errors),
    outcomes: readJsonl(d('outcomes.jsonl'), errors),
    relations: readJsonArray(d('relations.json'), errors),
    authors: readJsonArray(d('authors.json'), errors),
    profile: readJsonObject(d('profile.json'), errors),
    parseErrors: errors,
  };
}
