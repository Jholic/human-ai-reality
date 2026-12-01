/**
 * npm run validate:content — fails (exit 1) on any schema, reference, privacy or status-history issue.
 */
import { readRaw } from '../src/lib/knowledge/load';
import { validateRaw } from '../src/lib/knowledge/validate';

const { bundle, issues } = validateRaw(readRaw());
if (issues.length) {
  console.error(`✗ knowledge validation failed (${issues.length} issue(s))`);
  for (const i of issues) console.error(`  [${i.code}] ${i.where}: ${i.message}`);
  process.exit(1);
}
console.log(
  `✓ knowledge valid: ${bundle.topics.length} topics, ${bundle.claims.length} claims, ${bundle.evidence.length} evidence, ` +
    `${bundle.sources.length} sources, ${bundle.events.length} events, ${bundle.relations.length} relations`,
);
