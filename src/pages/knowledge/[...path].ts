/**
 * Static machine-readable files under /knowledge/ (prerendered at build time).
 * These are plain files on GitHub Pages, not a server API.
 */
import type { APIRoute, GetStaticPaths } from 'astro';
import { allMachineFiles } from '../../lib/knowledge/export';

export const getStaticPaths = (() =>
  allMachineFiles()
    .filter((f) => f.path.startsWith('knowledge/'))
    .map((f) => ({ params: { path: f.path.slice('knowledge/'.length) }, props: { path: f.path } }))) satisfies GetStaticPaths;

export const GET: APIRoute = ({ props }) => {
  const file = allMachineFiles().find((f) => f.path === props['path']);
  if (!file) return new Response('not found', { status: 404 });
  return new Response(file.build(), { headers: { 'Content-Type': `${file.mediaType}; charset=utf-8` } });
};
