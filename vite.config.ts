import { defineConfig } from 'vitest/config';

export default defineConfig({
  base: './',
  build: { target: 'es2020', sourcemap: false },
  test: {
    include: ['src/**/*.test.ts', 'server/test/**/*.test.ts'],
    environment: 'node',
    // Les suites d'unicité (365 graines par jeu) peuvent dépasser 5 s sur une machine chargée.
    testTimeout: 60_000,
  },
});
