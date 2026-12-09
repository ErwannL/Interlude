// Revue visuelle des 10 écrans de jeu (npm run build puis : npx playwright test --config demo/v4.config.ts).
// V4_OUT : dossier des captures ; V4_DSF : facteur d’échelle (1 par défaut, 2 pour les captures finales) ; V4_ONLY : un jeu.
// Mêmes serveurs que les e2e : vrai serveur Interlude (4173) + faux Orqea (4177, 4178).
import { existsSync } from 'node:fs';
import { defineConfig, devices } from '@playwright/test';

const CLOUD_CHROMIUM = '/opt/pw-browsers/chromium';
const executablePath =
  process.env['PW_CHROMIUM_PATH'] ??
  (!process.env['CI'] && existsSync(CLOUD_CHROMIUM) ? CLOUD_CHROMIUM : undefined);

export default defineConfig({
  testDir: '.',
  testMatch: 'v4.spec.ts',
  // Ne pas écraser demo/out (captures) : le dossier de résultats Playwright est séparé.
  outputDir: 'out/.playwright-v4',
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 10 * 60_000,
  reporter: 'list',
  use: {
    baseURL: 'http://localhost:4173',
    // Les parcours sont écrits pour l'interface française : on ne dépend pas de la langue du navigateur de la machine (voir e2e/anglais.spec.ts pour l'anglais).
    locale: 'fr-FR',
    viewport: { width: 1280, height: 720 },
    trace: 'off',
    actionTimeout: 30_000, // une action bloquée échoue vite au lieu d'attendre la fin du test
  },
  projects: [
    {
      name: 'chromium',
      use: {
        ...devices['Desktop Chrome'],
        viewport: { width: 1280, height: 720 },
        ...(executablePath ? { launchOptions: { executablePath } } : {}),
      },
    },
  ],
  webServer: [
    {
      cwd: '..', // racine du dépôt (par défaut, Playwright lance les serveurs depuis le dossier de la config)
      command:
        'VITE_AGENTS_POLL_MS=1000 VITE_ORQEA_APP_URL=https://app.orqea.example npm run build && npm run build:server && node e2e/start-server.mjs',
      url: 'http://localhost:4173/health',
      reuseExistingServer: !process.env['CI'],
      timeout: 180_000,
    },
    {
      cwd: '..',
      command: 'node e2e/fake-orqea-server.mjs',
      url: 'http://127.0.0.1:4178/health',
      reuseExistingServer: !process.env['CI'],
    },
  ],
});
