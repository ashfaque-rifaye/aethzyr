import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import { serviceWorker } from './scripts/build/sw-plugin.ts';

// Static site, no app server. Relative base so the build works from any host path.
export default defineConfig({
  base: './',
  plugins: [react(), serviceWorker()],
  build: {
    target: 'es2022',
    sourcemap: false,
  },
  test: {
    // The build machine runs close to its memory commit limit; 15 parallel workers (one per core)
    // crashed with "heap out of memory" and ggwave "Aborted()". Four workers keep runs stable.
    maxWorkers: 4,
    projects: [
      {
        test: {
          name: 'core',
          include: ['tests/**/*.test.ts'],
          environment: 'node',
        },
      },
      {
        extends: true,
        test: {
          name: 'ui',
          include: ['src/**/*.test.tsx'],
          environment: 'jsdom',
        },
      },
    ],
  },
});
