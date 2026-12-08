import { defineConfig } from 'vitest/config';

export default defineConfig({
  base: './',
  build: { target: 'es2020', sourcemap: false },
  test: {
    include: ['src/**/*.test.ts', 'server/test/**/*.test.ts'],
    environment: 'node',
  },
});
