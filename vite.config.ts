import { defineConfig } from 'vitest/config';

export default defineConfig({
  base: './',
  build: { target: 'es2020', sourcemap: false },
  // Build « iframe » servi par `vite preview` pour les e2e : l'API et /health vont au vrai serveur Interlude (4173).
  preview: { proxy: { '/api': 'http://localhost:4173', '/health': 'http://localhost:4173' } },
  test: {
    include: ['src/**/*.test.ts', 'server/test/**/*.test.ts'],
    environment: 'node',
    // Les suites d'unicité (365 graines par jeu) peuvent dépasser 5 s sur une machine chargée.
    testTimeout: 60_000,
  },
});
