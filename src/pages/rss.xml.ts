import type { APIRoute } from 'astro';
import { rssXml } from '../lib/knowledge/export';

export const GET: APIRoute = () => new Response(rssXml(), { headers: { 'Content-Type': 'application/rss+xml; charset=utf-8' } });
