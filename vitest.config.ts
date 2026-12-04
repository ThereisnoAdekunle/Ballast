import { defineConfig } from 'vitest/config';
import { fileURLToPath, URL } from 'node:url';

const fromRoot = (path: string) => fileURLToPath(new URL(path, import.meta.url));

export default defineConfig({
  resolve: {
    alias: {
      '@core': fromRoot('./core'),
      '@data': fromRoot('./data'),
    },
  },
  test: {
    include: ['core/**/*.test.ts', 'data/**/*.test.ts'],
    environment: 'node',
  },
});
