# Interlude

Mini-jeux quotidiens d'Orqea : un puzzle par jeu et par jour, identique pour toute l'équipe.
Vite + TypeScript strict, DOM natif. Seule dépendance runtime : `zod` (validation des messages Orqea).

## Installation

```bash
nvm use        # Node 22
npm ci
npm run dev
```

## Scripts

| Script | Rôle |
|---|---|
| `npm run dev` | Serveur de développement |
| `npm run lint` | ESLint (flat config, typescript-eslint) |
| `npm run typecheck` | `tsc --noEmit` |
| `npm test` | Tests unitaires (Vitest) |
| `npm run test:e2e` | Tests e2e (Playwright, build + preview automatiques) |
| `npm run build` | Typecheck puis build de production dans `dist/` |

E2E : en CI, installez le navigateur avec `npx playwright install --with-deps chromium`.
Pour utiliser un Chromium existant, définissez `PW_CHROMIUM_PATH` (hors CI, `/opt/pw-browsers/chromium` est détecté automatiquement).

## Variables d'environnement

Front (lues **au build**) :

| Variable | Rôle |
|---|---|
| `VITE_ORQEA_ORIGINS` | Origines Orqea autorisées pour le pont `postMessage` historique (voir plus bas), séparées par des virgules. Vide ou absente : aucune intégration (mode invité). |

Serveur (lues au démarrage, voir `.env.example`) :

| Variable | Rôle |
|---|---|
| `ORQEA_API_URL` | URL de base de l'API Orqea (obligatoire). |
| `SESSION_SECRET` | Secret de scellement du jeton Orqea (obligatoire, 32 caractères minimum, ex. `openssl rand -hex 32`). |
| `PORT` | Port publié sur `127.0.0.1` par `compose.yaml` (défaut 8787). Le serveur écoute sur `LISTEN_PORT` (8787) dans le conteneur. |
| `DB_PATH` | Chemin de la base SQLite (volume Docker `/data/interlude.db`). |
| `COOKIE_SECURE` | Cookie `Secure` (défaut `true`) ; `false` uniquement en HTTP local. |
| `FRAME_ANCESTORS` | Sources autorisées à embarquer Interlude (CSP `frame-ancestors`, défaut `'self'`). |
| `TRUST_PROXY` | `true` derrière un reverse proxy de confiance (utilise la dernière entrée de `X-Forwarded-For` pour la limitation par IP). |

## Serveur (`server/`)

Interlude n'est plus un site statique : il est branché dans Orqea « comme Filon » et possède son petit serveur (Node 22, `node:http`, sans framework, TypeScript strict, zod, SQLite via `node:sqlite`). Orqea ouvre Interlude avec le jeton dans le fragment d'URL (`#orqea_token=...`, jamais envoyé au serveur) ; le navigateur l'échange contre une session via `POST /api/session`. Le contrat côté Orqea est décrit dans `CONTRAT_ORQEA.md`.

Le serveur sert aussi `dist/` (résolution de chemin sûre, CSP `default-src 'self'`, `nosniff`, `Referrer-Policy: no-referrer`, `frame-ancestors`).

Sessions : identifiant aléatoire de 32 octets, stocké haché (SHA-256) en base, cookie `interlude_sid` (`HttpOnly`, `SameSite=Strict`, `Secure` configurable, 12 h). Le jeton Orqea est scellé (AES-256-GCM, clé dérivée de `SESSION_SECRET`) et stocké uniquement en base ; il n'est ni renvoyé ni journalisé. Les requêtes mutantes exigent l'en-tête `X-Interlude: 1`. Corps limité à 16 Ko, limitation de débit en mémoire (60 req/min par IP et par utilisateur, 10/min par IP sur `/api/session`, réponse 429 + `Retry-After`).

Équipe = membres du tableau Orqea (id d'équipe = id du tableau). Choix **provisoire**, voir `CONTRAT_ORQEA.md`.

| Route | Rôle |
|---|---|
| `GET /health` | `{ "ok": true }` |
| `POST /api/session` | `{ orqeaToken }` : valide auprès d'Orqea (`/api/apps/interlude/me`, délai 5 s), pose le cookie, renvoie `{ user, team }` |
| `DELETE /api/session` | Déconnexion |
| `GET /api/me` | `{ user, team }` ou 401 |
| `GET /api/me/export` / `DELETE /api/me` | RGPD : export JSON, suppression des données et sessions |
| `POST /api/results` | `{ gameId, date, timeMs, moves, solved }` : un résultat par joueur, jeu et jour (le premier compte) |
| `GET /api/leaderboard?game&date` | Classement d'équipe : résolu, puis temps, puis coups |
| `GET /api/streaks` | `{ current, best }` (jours UTC avec au moins un jeu résolu) |
| `POST /api/feed`, `GET /api/feed` | Fil d'équipe (280 caractères, 50 derniers) |
| `POST /api/challenges`, `GET /api/challenges`, `POST /api/challenges/:id/respond` | Défis d'équipe (une seule réponse, pas de réponse à son propre défi) |
| `GET /api/agents` | Proxy validé vers Orqea : `{ tasks: [{ id, title, progress }], done: [{ taskId, title, at }] }` |

Les dates de résultats et de défis doivent être comprises entre J-30 et J+1 (UTC) ; `gameId` doit figurer dans la liste serveur (`server/src/games.ts` : demo, entracte, pausa, sidequest, relais, focus, respire, sprint, cadence).

Développement : `npm run build && npm run build:server`, puis `SESSION_SECRET=... ORQEA_API_URL=... COOKIE_SECURE=false npm start`. Les tests serveur (`server/test/`) démarrent un faux Orqea (`server/test/fake-orqea.ts`, réutilisable pour les e2e).

## Mise en service

```bash
cp .env.example .env
# Éditer .env : ORQEA_API_URL, SESSION_SECRET (openssl rand -hex 32), COOKIE_SECURE, FRAME_ANCESTORS
docker compose up -d --build
curl http://127.0.0.1:8787/health   # {"ok":true}
```

- Le service `interlude` n'écoute que sur `127.0.0.1:${PORT:-8787}` : placer un reverse proxy TLS (Caddy, nginx, Traefik) devant, avec `TRUST_PROXY=true` et `COOKIE_SECURE=true`.
- La base SQLite vit dans le volume `interlude-data` (`/data`) : à sauvegarder.
- L'image (multi-stage, Node 22, utilisateur non root, `HEALTHCHECK` sur `/health`) est construite et sondée par le job `docker` de la CI.
- Le workflow GitHub Pages (`deploy.yml`) est désactivé sur push, voir son commentaire.

## Intégration Orqea (iframe + postMessage) : historique

> Remplacée par le branchement serveur (jeton `#orqea_token=`, voir « Serveur »). Le pont ci-dessous reste en place jusqu'au lot navigateur.

Orqea embarque Interlude dans une iframe ; le jeton Orqea arrive par `postMessage`. Tous les messages portent `v: 1` et sont validés avec zod (`src/orqea/protocol.ts`).

| Message | Sens | Contenu |
|---|---|---|
| `interlude:ready` | Interlude vers parent | `{ v, type }`, envoyé au chargement |
| `orqea:auth` | parent vers Interlude | `token`, `expiresAt` (ms epoch), `user { id, displayName }`, `team { id, name }` |
| `orqea:agent-progress` | parent vers Interlude | `tasks[] { id, title, progress 0..1 }` (remplace la liste précédente) |
| `orqea:task-done` | parent vers Interlude | `taskId`, `title` |

Séquence : Orqea attend `interlude:ready`, puis envoie `orqea:auth`, puis `orqea:agent-progress` / `orqea:task-done` au fil de l'eau (renvoyer `orqea:auth` renouvelle le jeton).

Sécurité :

- Origines : liste blanche `VITE_ORQEA_ORIGINS`. Un message est ignoré si son `origin` n'est pas listé, si sa source n'est pas la fenêtre parente directe ou si la validation zod échoue. Jamais de `'*'` : `interlude:ready` est envoyé avec un `targetOrigin` explicite pour chaque origine autorisée.
- Jeton : en mémoire uniquement (variable de module `src/orqea/session.ts`), jamais dans `localStorage` ni dans l'URL ; effacé à `expiresAt` (un jeton déjà expiré est refusé). `orqea:agent-progress` et `orqea:task-done` sont ignorés sans session valide.
- Les textes reçus (nom, titres) sont insérés via `textContent`.
- Côté Orqea : définir `frame-ancestors`/`X-Frame-Options` selon votre politique, et n'envoyer qu'à l'origine exacte d'Interlude (`postMessage(msg, origineInterlude)`).

Mode invité : hors iframe, sans origine configurée ou sans `orqea:auth` valide, rien n'est affiché de l'intégration et tous les jeux restent entièrement jouables (progression locale).

Interface (uniquement une fois connecté) : « Connecté via Orqea : <nom> » dans l'en-tête, overlay de progression repliable (`aria-live="polite"`, sans animation avec `prefers-reduced-motion`), toast `aria-live` à chaque tâche terminée avec un son doux si les sons sont activés.

Tests : `e2e/host/orqea-host.html` simule Orqea (jamais déployé). Playwright sert Interlude sur le port 4173 (build avec `VITE_ORQEA_ORIGINS=http://localhost:4174`), l'hôte autorisé sur 4174 et un hôte hostile sur 4175.

## Structure

```
server/src/           serveur HTTP (app, db SQLite, crypto, rate limit, client Orqea, statique)
server/test/          tests serveur + faux Orqea (fake-orqea.ts)
src/core/seed.ts      date UTC, hash cyrb53, PRNG mulberry32 (int, pick, shuffle)
src/core/timer.ts     chrono start/pause/resume/stop, horloge injectable
src/core/storage.ts   progression par jeu/jour, série de jours (localStorage validé)
src/core/session.ts   dernier état de reprise conservé à chaque sauvegarde
src/core/result.ts    texte de résultat partageable + copie presse-papier
src/core/game.ts      interface GameDefinition<Puzzle, State>
src/games/            jeux (registre dans index.ts, `demo` sert de gabarit)
src/orqea/            pont postMessage (protocol, bridge, session en mémoire, ui)
src/main.ts           accueil, écran de jeu, écran de résultat
e2e/                  parcours Playwright
```

## Ajouter un jeu

Implémenter `GameDefinition` (`generate(rng)` n'utilise que le PRNG fourni, `solve` borne le nombre de solutions, `mount` appelle `onMove` / `onSolved`), puis l'ajouter à `src/games/index.ts`.

## Identité

- Charte : `src/theme.css` (jetons clair/sombre, contrastes AA vérifiés par `src/theme.test.ts`).
- Logo : `src/assets/logo.svg`, favicon `public/favicon.svg`, icônes de jeux `src/ui/icons.ts`.
- Sons doux (WebAudio, sans fichier) : désactivés par défaut, préférence dans `localStorage` (`interlude:v1:sound`).
- Pages légales (provisoires) : `#/mentions-legales`, `#/confidentialite`, `#/cgu`.
