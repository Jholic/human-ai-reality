import { defineConfig } from 'astro/config';
import react from '@astrojs/react';
import mdx from '@astrojs/mdx';
import { SITE_ORIGIN, BASE_PATH } from './site.config';

export default defineConfig({
  site: SITE_ORIGIN,
  base: BASE_PATH,
  output: 'static',
  trailingSlash: 'always',
  // Astro 7 defaults to 'jsx' (drops whitespace between inline elements); keep classic HTML whitespace.
  compressHTML: true,
  build: { format: 'directory' },
  integrations: [react(), mdx()],
  devToolbar: { enabled: false },
});
