// Démarre le vrai serveur Interlude (dist-server + dist) pour les tests e2e, avec un environnement jetable.
// Prérequis : npm run build && npm run build:server. Le faux Orqea tourne sur 127.0.0.1:4177.
import { randomBytes } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

const dir = mkdtempSync(path.join(tmpdir(), 'interlude-e2e-'));
process.on('exit', () => rmSync(dir, { recursive: true, force: true }));

Object.assign(process.env, {
  ORQEA_API_URL: 'http://127.0.0.1:4177',
  SESSION_SECRET: randomBytes(32).toString('hex'),
  COOKIE_SECURE: 'false',
  DB_PATH: path.join(dir, 'interlude.db'),
  LISTEN_PORT: '4173',
  HOST: 'localhost',
  STATIC_DIR: 'dist',
  ORQEA_APP_URL: 'https://app.orqea.example',
  // Tous les tests partagent la même IP : limites relevées pour éviter des 429 parasites.
  RATE_LIMIT_PER_MIN: '100000',
  USER_RATE_LIMIT_PER_MIN: '100000',
  SESSION_RATE_LIMIT_PER_MIN: '100000',
});

await import('../dist-server/server/src/index.js');
