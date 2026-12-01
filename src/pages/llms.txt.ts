import type { APIRoute } from 'astro';
import { llmsTxt } from '../lib/knowledge/export';
import { loadKnowledge } from '../lib/knowledge/validate';

export const GET: APIRoute = () => new Response(llmsTxt(loadKnowledge()), { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
