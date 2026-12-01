import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { TopicFrontmatter } from './lib/knowledge/schemas';

// Topic pages: Markdown/MDX bodies with validated frontmatter. The same schema is used by
// scripts/validate-content.ts and the machine-readable exports.
const topics = defineCollection({
  loader: glob({ base: './src/content/topics', pattern: '*.{md,mdx}' }),
  schema: TopicFrontmatter,
});

export const collections = { topics };
