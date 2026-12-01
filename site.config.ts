// Deployment constants: single source for astro.config.ts, src/config/site.ts, scripts and tests.
// Change only these when moving to a custom domain or another repository.
export const SITE_ORIGIN = 'https://jholic.github.io';
export const BASE_PATH = '/human-ai-reality';
export const REPOSITORY = { owner: 'Jholic', name: 'human-ai-reality' } as const;
