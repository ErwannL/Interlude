import { existsSync } from 'node:fs';
import { defineConfig, devices } from '@playwright/test';

// PW_CHROMIUM_PATH force un Chromium préinstallé. Hors CI, on se rabat sur
// l'environnement cloud (/opt/pw-browsers/chromium) s'il existe. En CI,
// Playwright utilise son propre navigateur (npx playwright install).
const CLOUD_CHROMIUM = '/opt/pw-browsers/chromium';
const executablePath =
  process.env['PW_CHROMIUM_PATH'] ??
  (!process.env['CI'] && existsSync(CLOUD_CHROMIUM) ? CLOUD_CHROMIUM : undefined);

export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  forbidOnly: !!process.env['CI'],
  retries: process.env['CI'] ? 1 : 0,
  reporter: process.env['CI'] ? 'github' : 'list',
  use: {
    baseURL: 'http://localhost:4173',
    trace: 'on-first-retry',
  },
  projects: [
    {
      name: 'chromium',
      use: {
        ...devices['Desktop Chrome'],
        ...(executablePath ? { launchOptions: { executablePath } } : {}),
      },
    },
  ],
  webServer: [
    {
      // VITE_ORQEA_ORIGINS : l'hôte Orqea simulé (port 4174) est la seule origine autorisée.
      command: 'VITE_ORQEA_ORIGINS=http://localhost:4174 npm run build && npm run preview -- --port 4173 --strictPort --bypass-lock',
      url: 'http://localhost:4173',
      reuseExistingServer: !process.env['CI'],
      timeout: 120_000,
    },
    // Hôte Orqea simulé, servi uniquement pour les tests (origine autorisée, puis origine hostile).
    {
      command: 'npx vite preview --outDir e2e/host --port 4174 --strictPort --bypass-lock',
      url: 'http://localhost:4174/orqea-host.html',
      reuseExistingServer: !process.env['CI'],
    },
    {
      command: 'npx vite preview --outDir e2e/host --port 4175 --strictPort --bypass-lock',
      url: 'http://localhost:4175/orqea-host.html',
      reuseExistingServer: !process.env['CI'],
    },
  ],
});
