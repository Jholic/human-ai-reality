import type { APIRoute } from 'astro';
import { sitemapXml } from '../lib/knowledge/export';

export const GET: APIRoute = () => new Response(sitemapXml(), { headers: { 'Content-Type': 'application/xml; charset=utf-8' } });
