import { defineConfig } from 'vitest/config';

export default defineConfig({
  base: './',
  build: { target: 'es2020', sourcemap: false },
  // Build « iframe » servi par `vite preview` pour les e2e : l'API et /health vont au vrai serveur Interlude (4173).
  preview: { proxy: { '/api': 'http://localhost:4173', '/health': 'http://localhost:4173' } },
  test: {
    include: ['src/**/*.test.ts', 'server/test/**/*.test.ts'],
    // Les tests tournent en français quelle que soit la langue du système (voir src/i18n/test-setup.ts).
    setupFiles: ['src/i18n/test-setup.ts'],
    environment: 'node',
    // Les suites d'unicité (365 graines par jeu) peuvent dépasser 5 s sur une machine chargée.
    testTimeout: 60_000,
    // Couverture (npm run test:coverage) : code applicatif du front et du serveur ; main.ts et les écrans DOM sont
    // surtout couverts par les e2e Playwright, qui ne sont pas comptés ici.
    coverage: {
      provider: 'v8',
      include: ['src/**/*.ts', 'server/src/**/*.ts'],
      exclude: ['**/*.test.ts', '**/*.d.ts', 'src/vite-env.d.ts'],
      reporter: ['text-summary', 'json-summary', 'lcov'],
      reportsDirectory: 'coverage',
      // Seuils légèrement sous la couverture mesurée (carte 275) : la CI échoue si elle régresse.
      thresholds: { statements: 82, branches: 77, functions: 75, lines: 83 },
    },
  },
});
