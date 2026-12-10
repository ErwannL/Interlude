import { existsSync } from 'node:fs';
import { defineConfig, devices } from '@playwright/test';

// PW_CHROMIUM_PATH force un Chromium préinstallé. Hors CI, on se rabat sur
// l'environnement cloud (/opt/pw-browsers/chromium) s'il existe. En CI,
// Playwright utilise son propre navigateur (npx playwright install).
const CLOUD_CHROMIUM = '/opt/pw-browsers/chromium';
const executablePath =
  process.env['PW_CHROMIUM_PATH'] ??
  (!process.env['CI'] && existsSync(CLOUD_CHROMIUM) ? CLOUD_CHROMIUM : undefined);

/** Sous-ensemble de fumée exécuté sur Firefox et WebKit. */
const MULTI = /@multi/;

/** Les parcours qui jouent Entracte (plancher serveur de 10,5 s, puis une trentaine de clics) dépassent les 30 s par défaut sur WebKit en CI. */
const MULTI_TIMEOUT = 60_000;

export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  forbidOnly: !!process.env['CI'],
  retries: process.env['CI'] ? 1 : 0,
  reporter: process.env['CI'] ? 'github' : 'list',
  use: {
    baseURL: 'http://localhost:4173',
    // Les parcours sont écrits pour l'interface française : on ne dépend pas de la langue du navigateur de la machine (voir e2e/anglais.spec.ts pour l'anglais).
    locale: 'fr-FR',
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
    // Fumée multi-navigateurs : seuls les tests marqués @multi (voir e2e/navigateurs.spec.ts et les parcours clés balisés).
    // Chromium garde la suite complète. Ces projets utilisent les navigateurs de `npx playwright install firefox webkit`.
    { name: 'firefox', grep: MULTI, timeout: MULTI_TIMEOUT, use: { ...devices['Desktop Firefox'] } },
    // Limite connue : en CI WebKit, un élément du parcours anglais ne devient jamais « stable » avec les animations ; on y teste donc en mouvement réduit.
    { name: 'webkit', grep: MULTI, timeout: MULTI_TIMEOUT, use: { ...devices['Desktop Safari'], contextOptions: { reducedMotion: 'reduce' } } },
    { name: 'webkit-mobile', grep: MULTI, timeout: MULTI_TIMEOUT, use: { ...devices['iPhone 13'], contextOptions: { reducedMotion: 'reduce' } } },
  ],
  // Tous les serveurs démarrent en parallèle ; chacun n'est « prêt » que lorsque son URL répond
  // (le build précède le démarrage dans la même commande, il n'y a donc pas de course sur le port).
  webServer: [
    {
      // Le vrai serveur Interlude (mode « token ») sur 4173 : front buildé + API + SQLite jetable.
      // Il appelle le faux Orqea (4177). VITE_AGENTS_POLL_MS accélère l'interrogation des agents.
      command:
        'VITE_AGENTS_POLL_MS=1000 VITE_ORQEA_APP_URL=https://app.orqea.example npm run build && npm run build:server && node e2e/start-server.mjs',
      url: 'http://localhost:4173/health',
      reuseExistingServer: !process.env['CI'],
      timeout: 180_000,
    },
    // Faux Orqea : API (4177) et contrôle pour les tests (4178).
    {
      command: 'node e2e/fake-orqea-server.mjs',
      url: 'http://127.0.0.1:4178/health',
      reuseExistingServer: !process.env['CI'],
    },
    {
      // Build « iframe » (pont postMessage historique) servi sur 4176 ; l'hôte simulé (4174) est la seule origine autorisée.
      command:
        'VITE_ORQEA_MODE=iframe VITE_ORQEA_APP_URL=https://app.orqea.example VITE_ORQEA_ORIGINS=http://localhost:4174 npx vite build --outDir dist-iframe && npx vite preview --outDir dist-iframe --port 4176 --strictPort --bypass-lock',
      url: 'http://localhost:4176',
      reuseExistingServer: !process.env['CI'],
      timeout: 180_000,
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
