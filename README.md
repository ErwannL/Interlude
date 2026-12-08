# Interlude

Mini-jeux quotidiens d'Orqea : un puzzle par jeu et par jour, identique pour toute l'équipe.
Front Vite + TypeScript strict (DOM et Canvas 2D, moins de 5 Mo), petit serveur Node 22 (`node:http`, SQLite via `node:sqlite`, zod). Interlude est branché dans Orqea « comme Filon » : Orqea l'ouvre avec un jeton dans le fragment d'URL, et le serveur d'Interlude rappelle Orqea avec ce jeton. Sans Orqea, tous les jeux restent jouables en mode invité (progression et équipe locales).

## Installation

```bash
nvm use        # Node 22
npm ci
npm run dev    # front seul (Vite) : mode invité
```

Pour tester la connexion Orqea en local, construire puis lancer le serveur (voir « Serveur » ci-dessous).

## Scripts

| Script | Rôle |
|---|---|
| `npm run dev` | Serveur de développement Vite (front seul, mode invité) |
| `npm run lint` | ESLint (flat config, typescript-eslint) |
| `npm run typecheck` | `tsc --noEmit` pour le front puis pour le serveur |
| `npm test` | Tests unitaires et serveur (Vitest). `UNIQUENESS_DAYS=<n>` règle le nombre de jours d'unicité des solutions testés par jeu (365 par défaut, à partir du 2027-01-01). |
| `npm run test:e2e` | Tests e2e (Playwright), voir ci-dessous |
| `npm run build` | Typecheck puis build du front dans `dist/` |
| `npm run build:server` | Compile le serveur dans `dist-server/` |
| `npm start` | Lance `node dist-server/server/src/index.js` (sert aussi `dist/`) |
| `npm run check:size` | Échoue si `dist/` dépasse 5 Mo |

### Tests e2e

`npm run test:e2e` démarre tout seul (Playwright `webServer`) :

- le **vrai serveur Interlude** sur `http://localhost:4173` (build du front avec `VITE_AGENTS_POLL_MS=1000`, `build:server`, base SQLite dans un dossier temporaire, secret généré, `COOKIE_SECURE=false`, limites de débit relevées) ;
- un **faux Orqea** (`e2e/fake-orqea-server.mjs`, réutilise `server/test/fake-orqea.ts`) : API sur `127.0.0.1:4177`, pilotage par les tests sur `127.0.0.1:4178` ;
- le build « iframe » (voir plus bas) sur `4176`, et l'hôte Orqea simulé sur `4174` (autorisé) et `4175` (hostile).

En CI, installer le navigateur avec `npx playwright install --with-deps chromium`. Pour utiliser un Chromium existant, définir `PW_CHROMIUM_PATH` (hors CI, `/opt/pw-browsers/chromium` est détecté automatiquement).

## Variables d'environnement

**Front** (lues **au build**, préfixe `VITE_`) :

| Variable | Défaut | Rôle |
|---|---|---|
| `VITE_ORQEA_MODE` | `token` | `token` : jeton dans le fragment d'URL + serveur Interlude. `iframe` : ancien pont `postMessage`, optionnel et inactif par défaut. |
| `VITE_AGENTS_POLL_MS` | `10000` | Intervalle d'interrogation de `GET /api/agents` (500 à 300000 ms). |
| `VITE_ORQEA_ORIGINS` | vide | Mode `iframe` uniquement : origines Orqea autorisées, séparées par des virgules. |

**Serveur** (lues au démarrage, modèle dans `.env.example`) :

| Variable | Rôle |
|---|---|
| `ORQEA_REVALIDATE_SECONDS` | Défaut `300`. Âge maximal de la dernière validation du jeton auprès d'Orqea (`/api/apps/interlude/me`, délai 5 s) avant de servir une route authentifiée ; `0` = à chaque requête. `401`/`403` : session et jeton scellé supprimés, réponse 401 `session_expired`. Erreur réseau, délai ou 5xx : **fail-open** (la requête est servie, avertissement journalisé sans jeton) pour que une panne d'Orqea ne coupe pas les jeux ; un jeton révoqué reste donc utilisable tant qu'Orqea est injoignable (au plus jusqu'à l'expiration de session de 12 h). |
| `ORQEA_API_URL` | URL de base de l'API Orqea (obligatoire ; HTTPS exigé, `http` toléré seulement vers localhost/127.0.0.1/[::1]). |
| `SESSION_SECRET` | Secret de scellement du jeton Orqea (obligatoire, 32 caractères minimum, ex. `openssl rand -hex 32`). |
| `PORT` | Port publié sur `127.0.0.1` par `compose.yaml` (défaut 8787). Le serveur écoute sur `LISTEN_PORT` (défaut 8787) dans le conteneur. |
| `HOST` | Adresse d'écoute (défaut `0.0.0.0`). |
| `DB_PATH` | Chemin de la base SQLite (défaut `data/interlude.db`, `/data/interlude.db` dans Docker). |
| `STATIC_DIR` | Dossier du front buildé (défaut `dist`). |
| `COOKIE_SECURE` | Cookie `Secure` (défaut `true`) ; `false` uniquement en HTTP local. |
| `FRAME_ANCESTORS` | Sources autorisées à embarquer Interlude (CSP `frame-ancestors`, défaut `'self'`). |
| `TRUST_PROXY` | `true` derrière un reverse proxy de confiance (dernière entrée de `X-Forwarded-For`). |
| `RATE_LIMIT_PER_MIN`, `USER_RATE_LIMIT_PER_MIN`, `SESSION_RATE_LIMIT_PER_MIN` | Limites par minute (par IP sur `/api`, par utilisateur, par IP sur `POST /api/session`) ; défauts 60, 60, 10. À ne relever que pour des tests. |

## Fonctionnement côté navigateur (mode `token`)

1. Au chargement, `#orqea_token=<jeton>` est lu dans `location.hash` et **effacé aussitôt** (`history.replaceState`, le reste du fragment, comme une route `#/equipe`, est conservé). Le jeton n'est jamais journalisé ni stocké (ni `localStorage`, ni `sessionStorage`).
2. Il est envoyé une seule fois à `POST /api/session` (en-tête `X-Interlude: 1`, cookie de même origine). En cas de succès, l'en-tête affiche « Connecté via Orqea : <nom> ».
3. Au rechargement sans jeton, `GET /api/me` restaure la session grâce au cookie `HttpOnly`.
4. Serveur injoignable, jeton refusé ou session expirée (401) : **mode invité**, jeux entièrement jouables avec le stockage local (`LocalTeamBackend`).
5. Connecté, `HttpTeamBackend` remplace le stockage local : résultats, classement, séries, fil et défis passent par l'API (réponses validées avec zod).
6. Une interrogation de `GET /api/agents` (toutes les 10 s, en pause onglet caché, arrêtée à la déconnexion ou sur 401) alimente l'overlay de progression et un toast à chaque tâche passée dans `done` (une fois par tâche ; les tâches déjà terminées à l'ouverture ne déclenchent pas de toast).
7. L'écran Équipe, une fois connecté, propose l'export des données du serveur, la suppression du compte (RGPD) et la déconnexion.

## Serveur (`server/`)

Le serveur sert aussi `dist/` (résolution de chemin sûre, CSP `default-src 'self'`, `nosniff`, `Referrer-Policy: no-referrer`, `frame-ancestors`). Sessions : identifiant aléatoire de 32 octets stocké haché (SHA-256), cookie `interlude_sid` (`HttpOnly`, `SameSite=Strict`, 12 h). Le jeton Orqea est scellé (AES-256-GCM, clé dérivée de `SESSION_SECRET`), stocké uniquement en base, jamais renvoyé ni journalisé. Les requêtes mutantes exigent `X-Interlude: 1`. Corps limité à 16 Ko, limitation de débit en mémoire (429 + `Retry-After`).

Équipe = membres du tableau Orqea (id d'équipe = id du tableau), choix **provisoire**, voir `CONTRAT_ORQEA.md`.

| Route | Rôle |
|---|---|
| `GET /health` | `{ "ok": true }` |
| `POST /api/session` / `DELETE /api/session` | Connexion (`{ orqeaToken }`) / déconnexion |
| `GET /api/me` | `{ user, team }` ou 401 |
| `GET /api/me/export` / `DELETE /api/me` | RGPD : export JSON, suppression des données et sessions |
| `POST /api/results` | `{ gameId, date, timeMs, moves, solved }` : un résultat par joueur, jeu et jour (le premier compte) |
| `GET /api/leaderboard?game&date` | Classement d'équipe |
| `GET /api/streaks` | `{ current, best }` |
| `GET /api/feed`, `POST /api/feed` | Fil d'équipe (280 caractères, 50 derniers) |
| `GET /api/challenges?cursor&limit`, `POST /api/challenges`, `POST /api/challenges/:id/respond` | Défis d'équipe. Le `GET` est paginé : `limit` de 1 à 50 (20 par défaut), réponse `{ items, nextCursor }` triée par `createdAt` puis `id` décroissants ; `nextCursor` est opaque (`null` en fin de liste) et un curseur falsifié donne 400. Les pages restent limitées à l'équipe de la session. |
| `GET /api/agents` | Proxy validé vers Orqea : `{ tasks, done }` |

Les dates de résultats et de défis doivent être comprises entre J-30 et J+1 (UTC) ; `gameId` doit figurer dans `server/src/games.ts`.

Lancement local : `npm run build && npm run build:server`, puis `SESSION_SECRET=$(openssl rand -hex 32) ORQEA_API_URL=http://127.0.0.1:4177 COOKIE_SECURE=false npm start` (le faux Orqea de `e2e/fake-orqea-server.mjs` fournit l'API Orqea en local).

### Classement vérifié

Le classement ne repose plus sur le temps déclaré par le navigateur (le tableau des routes ci-dessus décrit le corps historique de `POST /api/results`).

1. **Départ** : à l'ouverture d'un jeu en mode connecté, le front appelle `POST /api/puzzles/:gameId/start` (session + `X-Interlude: 1`). Le serveur enregistre l'instant pour (joueur, équipe, jeu, jour UTC), **le premier départ fait foi**, et répond `{ startedAt, date }`. Les départs de plus de 31 jours sont purgés ; ils figurent dans l'export RGPD et sont supprimés avec le compte.
2. **Résultat** : `POST /api/results` exige, pour `solved: true`, `solution` = l'état final du jeu tel qu'émis par `onState` (Entracte : tableau de cases ; Pausa `{ marks }` ; Respire `{ path }` ; Sidequest `{ guesses }` ; Relais `{ chain }` ; Focus `{ matched, moves }` ; Sprint `{ placed, errors }` ; Cadence `{ outcome, taps }` ; Demo `{ guess }`). Le serveur régénère le puzzle du jour avec la même graine (`server/src/verify.ts` réutilise `src/core/seed.ts` et les `logic.ts` de chaque jeu, sans DOM) et rejoue la solution : grille ou tracé correct, essais et chaîne valides dans les limites, journal de taps rejugé contre le calendrier (même juge que le jeu), toutes les cartes de Sprint rangées.
3. **Temps** : `timeMs` du classement = soumission - départ, mesuré par le serveur (+ 5 s par erreur Sprint, plafonné à 24 h). Le `timeMs` du client est ignoré. Les coups sont déduits de l'état (Sidequest, Relais, Sprint, Cadence) ou, sinon, le coup déclaré est remonté à un plancher plausible.
4. **Refus** (422) : `no_start` (aucun départ pour ce jeu et ce jour), `invalid_solution`, `too_fast` (temps mesuré inférieur au plancher ci-dessous). Rejeu : une seconde soumission du même joueur pour le même jeu et jour répond `200 { accepted: false }` sans rien modifier ; renvoyer le corps d'un autre joueur ne change rien pour lui (chaque joueur est classé avec son propre départ). Une partie « ratée » (`solved: false`) n'a pas d'état final à vérifier mais exige un départ.

Planchers de plausibilité (`MIN_SOLVE_MS` dans `server/src/verify.ts`) :

| Jeu | Plancher |
|---|---|
| Demo | 0 s (jeu gabarit) |
| Entracte | 10 s |
| Pausa | 8 s |
| Respire | 6 s |
| Sidequest | 4 s par essai |
| Relais | 3 s par étape |
| Focus | 6 s |
| Sprint | 1 s par carte (12 s) |
| Cadence | durée de la séquence (≈ 14 s, jusqu'à la dernière balise + délai de grâce), au moins 10 s |

Limites assumées : le serveur ne peut pas prouver qu'un humain a joué. Les puzzles sont publics (graine du jour) : un script qui appelle `start`, résout avec le solveur, attend le plancher puis soumet sera accepté ; les erreurs Sprint et les coups de Pausa, Respire, Focus et Demo sont déclaratifs ; le temps inclut les pauses (onglet masqué) et se compte depuis la première ouverture du jeu ce jour-là. Le mode invité reste local et inchangé.

## Mise en service (Docker Compose)

```bash
cp .env.example .env
# Éditer .env : ORQEA_API_URL, SESSION_SECRET (openssl rand -hex 32), COOKIE_SECURE, FRAME_ANCESTORS
docker compose up -d --build
curl http://127.0.0.1:8787/health   # {"ok":true}
```

- Le service `interlude` n'écoute que sur `127.0.0.1:${PORT:-8787}` : placer un reverse proxy TLS (Caddy, nginx, Traefik) devant, avec `TRUST_PROXY=true` et `COOKIE_SECURE=true`.
- La base SQLite vit dans le volume `interlude-data` (`/data`) : à sauvegarder.
- L'image (multi-stage, Node 22, utilisateur non root, `HEALTHCHECK` sur `/health`) est construite et sondée par le job `docker` de la CI.
- Il n'y a plus de déploiement statique : le workflow GitHub Pages (`deploy.yml`) est désactivé sur push.

### Reverse proxy et en-têtes de sécurité

L'application pose elle-même `Content-Security-Policy` (`default-src 'self'; img-src 'self' data:; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors <FRAME_ANCESTORS>`), `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer` et `Permissions-Policy` sur toutes les réponses (HTML, assets, API). Le cookie de session est `HttpOnly; SameSite=Strict; Path=/; Max-Age=43200` (12 h), plus `Secure` tant que `COOKIE_SECURE` n'est pas désactivé (vrai par défaut).

**HSTS reste au reverse proxy** (c'est lui qui termine TLS) : `Strict-Transport-Security: max-age=31536000; includeSubDomains`. Avec `TRUST_PROXY=true`, l'application lit la dernière adresse de `X-Forwarded-For` : le proxy doit donc l'écraser ou l'ajouter lui-même.

Caddy (`Caddyfile`) :

```caddy
interlude.example.com {
    header Strict-Transport-Security "max-age=31536000; includeSubDomains"
    reverse_proxy 127.0.0.1:8787
}
```

nginx (bloc `server` en `listen 443 ssl`, certificats non montrés) :

```nginx
server {
    listen 443 ssl http2;
    server_name interlude.example.com;
    # ssl_certificate / ssl_certificate_key ...

    add_header Strict-Transport-Security "max-age=31536000; includeSubDomains" always;

    location / {
        proxy_pass http://127.0.0.1:8787;
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-For $remote_addr;
        proxy_set_header X-Forwarded-Proto https;
    }
}
```

N'ajoutez pas de second `Content-Security-Policy` au proxy : celui de l'application suffit et se règle avec `FRAME_ANCESTORS`.

### Fuseau et bascule du puzzle du jour

« Le puzzle du jour » est défini par la **date UTC** : graine = `dailySeed(gameId, YYYY-MM-DD en UTC)`, côté navigateur (`dayKey()`) comme côté serveur (fenêtre de dates J-30 / J+1, séries, classements). Tous les joueurs d'une équipe ont donc le même puzzle au même instant, quel que soit leur fuseau, et le puzzle change à **00:00 UTC**, soit **01:00 à Paris en hiver (UTC+1) et 02:00 en été (UTC+2)**. Le soir à Paris (entre minuit local et 01:00/02:00), on joue encore le puzzle de la veille. Ceci est couvert par `src/core/day-switch.test.ts` et `server/test/day-switch.test.ts`.

## Contrat Orqea (résumé)

Détail complet dans [`CONTRAT_ORQEA.md`](CONTRAT_ORQEA.md). Orqea doit :

- exposer une application `interlude` dans son catalogue et ouvrir `https://<interlude>/#orqea_token=<jeton>` ;
- émettre un jeton dédié (PAT `orqea_pat_…`, portée `interlude`, lecture seule, longue durée, usage multiple, révoqué si `token_version` change : Interlude gère le `401` à tout moment) ;
- fournir `GET /api/apps/interlude/me` (`{ user: { id, displayName }, board: { id, name } }`) et `GET /api/apps/interlude/agents` (`{ tasks, done }`), authentifiées par `Authorization: Bearer <jeton>`, appelées uniquement depuis le serveur d'Interlude ;
- répondre 401/403 pour un jeton invalide, révoqué ou de mauvaise portée.

Interlude n'envoie à Orqea que le jeton ; aucun résultat de jeu ne lui est transmis.

## Mode iframe (optionnel, inactif par défaut)

L'ancien pont `postMessage` (`src/orqea/bridge.ts`, `protocol.ts`, `session.ts`) est conservé mais **n'est démarré que si le front est construit avec `VITE_ORQEA_MODE=iframe`** (et `VITE_ORQEA_ORIGINS`). Dans ce mode, le navigateur ne parle pas au serveur Interlude pour la session : le jeton arrive par `postMessage` (messages `interlude:ready`, `orqea:auth`, `orqea:agent-progress`, `orqea:task-done`, `v: 1`, validés avec zod, origines strictement filtrées, jamais de `'*'`, jeton en mémoire uniquement) et l'équipe reste locale. Le test e2e `e2e/orqea.spec.ts` utilise un build `VITE_ORQEA_MODE=iframe` (`dist-iframe/`, port 4176) et l'hôte simulé `e2e/host/orqea-host.html`.

## Structure

```
server/src/           serveur HTTP (app, db SQLite, crypto, rate limit, client Orqea, statique)
server/test/          tests serveur + faux Orqea (fake-orqea.ts)
src/core/             graine, chrono, stockage, résultat partageable
src/games/            jeux (registre dans index.ts, `demo` sert de gabarit)
src/orqea/            connexion (token, client API, connexion, agents, ui) + pont iframe historique
src/social/           TeamBackend : LocalTeamBackend (invité), HttpTeamBackend (connecté), écrans
src/main.ts           accueil, jeu, résultat, câblage Orqea
e2e/                  parcours Playwright, faux Orqea, démarrage du serveur de test
```

## Ajouter un jeu

Implémenter `GameDefinition` (`generate(rng)` n'utilise que le PRNG fourni, `solve` borne le nombre de solutions, `mount` appelle `onMove` / `onSolved`), ajouter le jeu à `src/games/index.ts`, et son identifiant à `server/src/games.ts`.

## Identité

- Charte : `src/theme.css` (jetons clair/sombre, contrastes AA vérifiés par `src/theme.test.ts`).
- Logo : `src/assets/logo.svg`, favicon `public/favicon.svg`, icônes de jeux `src/ui/icons.ts`.
- Sons doux (WebAudio, sans fichier) : désactivés par défaut, préférence dans `localStorage` (`interlude:v1:sound`).
- Pages légales (provisoires) : `#/mentions-legales`, `#/confidentialite`, `#/cgu`.
