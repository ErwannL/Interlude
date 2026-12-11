# Interlude

Mini-jeux quotidiens d'Orqea : un puzzle par jeu et par jour, identique pour toute l'équipe.
Front Vite + TypeScript strict (DOM et Canvas 2D, moins de 5 Mo), petit serveur Node 22 (`node:http`, SQLite via `node:sqlite`, zod). Interlude est branché dans Orqea « comme Filon » : Orqea l'ouvre avec un jeton dans le fragment d'URL, et le serveur d'Interlude rappelle Orqea avec ce jeton. **Un compte Orqea est obligatoire** : il n'existe ni mode invité ni pseudonyme local ; sans session Orqea, seule la page « Interlude s'ouvre depuis Orqea » (avec un lien vers Orqea) et les pages légales sont affichées, et toute route de l'API répond 401 (sauf `GET /health` et `POST /api/session`).

## Installation

```bash
nvm use        # Node 22
npm ci
npm run dev    # front seul (Vite) : sans serveur ni session Orqea, affiche la page « Interlude s'ouvre depuis Orqea »
```

Pour tester la connexion Orqea en local, construire puis lancer le serveur (voir « Serveur » ci-dessous). Pour déployer, suivre le [Guide de mise en service](#guide-de-mise-en-service).

## Scripts

| Script | Rôle |
|---|---|
| `npm run dev` | Serveur de développement Vite (front seul : sans session Orqea, page « Interlude s'ouvre depuis Orqea ») |
| `npm run lint` | ESLint (flat config, typescript-eslint) |
| `npm run typecheck` | `tsc --noEmit` pour le front puis pour le serveur |
| `npm run test:coverage` | Tests unitaires et serveur avec couverture (`@vitest/coverage-v8`, rapport dans `coverage/`). Les seuils minimaux de `vite.config.ts` font échouer la commande (et la CI) si la couverture baisse. |
| `npm test` | Tests unitaires et serveur (Vitest). `UNIQUENESS_DAYS=<n>` règle le nombre de jours d'unicité des solutions testés par jeu (365 par défaut, à partir du 2026-12-08, soit jusqu'au 2027-12-07). |
| `npm run test:e2e` | Tests e2e (Playwright), voir ci-dessous |
| `npm run build` | Typecheck puis build du front dans `dist/` |
| `npm run build:server` | Compile le serveur dans `dist-server/` |
| `npm start` | Lance `node dist-server/server/src/index.js` (sert aussi `dist/`) |
| `npm run check:size` | Échoue si `dist/` dépasse 5 Mo |

### Tests e2e

`npm run test:e2e` démarre tout seul (Playwright `webServer`) :

- le **vrai serveur Interlude** sur `http://localhost:4173` (build du front avec `VITE_AGENTS_POLL_MS=1000` et `VITE_ORQEA_APP_URL=https://app.orqea.example`, `build:server`, base SQLite dans un dossier temporaire, secret généré, `COOKIE_SECURE=false`, limites de débit relevées) ;
- un **faux Orqea** (`e2e/fake-orqea-server.mjs`, réutilise `server/test/fake-orqea.ts`) : API sur `127.0.0.1:4177`, pilotage par les tests sur `127.0.0.1:4178` ;
- le build « iframe » (voir plus bas) sur `4176`, et l'hôte Orqea simulé sur `4174` (autorisé) et `4175` (hostile).

En CI, installer le navigateur avec `npx playwright install --with-deps chromium`. Pour utiliser un Chromium existant, définir `PW_CHROMIUM_PATH` (hors CI, `/opt/pw-browsers/chromium` est détecté automatiquement).

## Variables d'environnement

**Front** (lues **au build**, préfixe `VITE_`) :

| Variable | Défaut | Rôle |
|---|---|---|
| `VITE_ORQEA_APP_URL` | vide | URL d'Orqea (http ou https) : cible du lien « Ouvrir Orqea » de l'écran de repli du front. Le serveur la lit aussi à l'exécution (`ORQEA_APP_URL`, sinon cette variable) pour l'écran sans session. Vide ou invalide : l'écran s'affiche sans lien. À renseigner en production. |
| `VITE_ORQEA_MODE` | `token` | `token` : jeton dans le fragment d'URL + serveur Interlude. `iframe` : pont `postMessage` optionnel et inactif par défaut ; le jeton reçu est échangé contre la même session serveur. |
| `VITE_AGENTS_POLL_MS` | `10000` | Intervalle d'interrogation de `GET /api/agents` (500 à 300000 ms). |
| `VITE_ORQEA_ORIGINS` | vide | Mode `iframe` uniquement : origines Orqea autorisées, séparées par des virgules. |

**Serveur** (lues au démarrage, modèle dans `.env.example`) : liste exhaustive, avec défauts et provenance de chaque valeur, dans le [Guide de mise en service](#guide-de-mise-en-service) (étapes 3 à 5).

## Fonctionnement côté navigateur (mode `token`)

1. Au chargement, `#orqea_token=<jeton>` est lu dans `location.hash` et **effacé aussitôt** (`history.replaceState`, le reste du fragment, comme une route `#/equipe`, est conservé). Le jeton n'est jamais journalisé ni stocké (ni `localStorage`, ni `sessionStorage`).
2. Il est envoyé une seule fois à `POST /api/session` (en-tête `X-Interlude: 1`, cookie de même origine). En cas de succès, si le joueur n'a pas accepté la version courante de la notice d'information (voir « Information et accord à la première connexion » ci-dessous), l'écran de notice est affiché ; une fois la notice acceptée, l'en-tête affiche « Connecté via Orqea : <nom> ».
3. Au rechargement sans jeton, `GET /api/me` restaure la session grâce au cookie `HttpOnly`.
4. **Interlude est un module interne d'Orqea, rien n'est public** (carte 270). Sans session valide (cookie absent, expiré ou révoqué), le **serveur** répond à toute requête hors API par un écran autonome « Interlude s'ouvre depuis Orqea » (nom, une phrase, bouton « Ouvrir Orqea », liens légaux ; CSS et script en ligne autorisés par empreinte SHA-256 dans la CSP) : `200` sur `/`, `401` ailleurs, jamais un fichier du build (`index.html`, `assets/*`, icônes), aucun nom de jeu, aucune présentation. Ce script en ligne échange le jeton `#orqea_token=` contre la session (`POST /api/session`, `X-Interlude: 1`) puis recharge : le front se charge alors normalement. Seuls restent atteignables sans session : `/mentions-legales`, `/confidentialite`, `/cgu` (HTML statique généré depuis `src/ui/legal.ts`), `/robots.txt` et `/health`. Les anciens liens `/#/mentions-legales` y sont redirigés. Si la session disparaît pendant l'usage (401), le front affiche un écran de repli équivalent, sans jeu ni progression locale. La présentation (principe, jeux avec icône et description) est le bloc « À propos d'Interlude » de l'accueil, visible seulement connecté.
   **Aucune indexation** : `X-Robots-Tag: noindex, nofollow` sur toutes les réponses, `<meta name="robots" content="noindex, nofollow">` sur toutes les pages, `robots.txt` = `User-agent: *` / `Disallow: /` (aussi dans `public/` pour un éventuel hébergement statique).
5. Connecté, `HttpTeamBackend` est le seul backend : résultats, classement, séries, fil et défis passent par l'API (réponses validées avec zod). La reprise de partie, les jours résolus et le choix du son restent en `localStorage` pour ce compte ; ils sont effacés à la déconnexion, à la suppression du compte et quand un autre compte Orqea ouvre Interlude dans le même navigateur.
6. Une interrogation de `GET /api/agents` (toutes les 10 s, en pause onglet caché, arrêtée à la déconnexion ou sur 401) alimente l'overlay de progression et un toast à chaque tâche passée dans `done` (une fois par tâche ; les tâches déjà terminées à l'ouverture ne déclenchent pas de toast).
7. **Information et accord à la première connexion (RGPD)** : tant que la version courante de la notice (`NOTICE_VERSION`, `server/src/consent.ts`) n'est pas acceptée, le front affiche l'écran « Avant de jouer : vos données dans Interlude » (données traitées, finalité, conservation, droits, lien vers la politique de confidentialité) avec « J'accepte » et « Refuser et quitter » (déconnexion, données locales effacées). L'acceptation (identifiant, version, date) est stockée dans la table `consents`, incluse dans l'export et supprimée avec le compte. Elle est **exigée par le serveur** : toutes les routes de jeu et sociales répondent `403 consent_required` tant qu'elle manque ; seules `/api/session`, `/api/me` (GET, DELETE), `/api/me/export` et `POST /api/consent` restent ouvertes. Un changement de fond de la notice impose d'incrémenter `NOTICE_VERSION` : chaque joueur doit alors réaccepter.
8. L'écran Équipe propose l'export des données du serveur, la suppression du compte (RGPD) et la déconnexion.

## Serveur (`server/`)

Le serveur sert aussi `dist/` (résolution de chemin sûre, CSP `default-src 'self'`, `nosniff`, `Referrer-Policy: no-referrer`, `frame-ancestors`). Sessions : identifiant aléatoire de 32 octets stocké haché (SHA-256), cookie `interlude_sid` (`HttpOnly`, `SameSite=Strict`, 12 h). Le jeton Orqea est scellé (AES-256-GCM, clé dérivée de `SESSION_SECRET`), stocké uniquement en base, jamais renvoyé ni journalisé. Les requêtes mutantes exigent `X-Interlude: 1`. Corps limité à 16 Ko, limitation de débit en mémoire (429 + `Retry-After`).

**Garde-fou RGPD** : `server/test/rgpd-tables.test.ts` lit toutes les tables de `sqlite_master` et échoue si l'une d'elles n'est pas restituée par `exportUser` et effacée par `deleteUser`. Une table sans donnée personnelle doit être ajoutée à `NOT_PERSONAL` du test, avec une justification.

Classement **personnel** : chacun voit lui-même et les personnes qui partagent au moins un board Orqea avec lui et ont l'accès Interlude (`circle` de `/me`, calculé par Orqea, relu à chaque revalidation). Classement, saison, badges, fil et défis sont filtrés sur ce cercle ; sans `circle`, tout l'espace `board.id`. Voir `CONTRAT_ORQEA.md`.

| Route | Rôle |
|---|---|
| `GET /health` | `{ "ok": true }` |
| `POST /api/session` / `DELETE /api/session` | Connexion (`{ orqeaToken }`, jeton validé côté serveur : `[A-Za-z0-9._~+/=-]`, 1 à 8192 caractères, sinon 400) / déconnexion |
| `GET /api/me` | `{ user, team, consent: { version, accepted } }` ou 401 (`POST /api/session` renvoie aussi `consent`) |
| `POST /api/consent` | `{ version }` : enregistre l'acceptation de la notice d'information ; `409 notice_version_mismatch` si la version n'est pas la courante. Tant qu'elle manque, les autres routes (hors session, `/api/me`, export) répondent `403 consent_required` |
| `GET /api/me/export` / `DELETE /api/me` | RGPD : export JSON (résultats, badges et points de saison calculés, départs, fil, défis, acceptation de la notice et sessions : équipe, nom affiché, dates ; jamais le jeton Orqea scellé ni l'empreinte du cookie), suppression des données et sessions |
| `POST /api/results` | `{ gameId, date, timeMs, moves, solved, mode? }` : un résultat par joueur, jeu et jour (le premier compte). `mode` : `normal` (défaut) ou `relaxed` (mode détendu, Cadence et Sprint seulement, sinon 422 `invalid_mode` ; autre valeur : 400) : un résultat détendu est vérifié avec les règles du mode, n'est **jamais classé** (absent de `GET /api/leaderboard`, impossible à utiliser comme score de défi : 422 `relaxed_result`) mais compte pour les séries |
| `GET /api/leaderboard?game&date` | Classement d'équipe |
| `GET /api/streaks` | `{ current, best }` |
| `GET /api/season?month` | Saison de l'équipe : `{ season: { id, start, end, daysLeft, current }, scoring, standings: [{ rank, player, points, wins, solved }], me }`. `month` (`YYYY-MM`, optionnel, défaut le mois UTC courant ; mois invalide ou futur : 400). Voir « Saisons et badges » |
| `GET /api/badges?scope` | `{ definitions, me: { player, badges: [{ id, earnedOn }] }, team: [...] }`. `scope` : `me` (défaut) ou `team` (ajoute les coéquipiers qui ont au moins un badge ; jamais une autre équipe) ; autre valeur : 400. Voir « Saisons et badges » |
| `GET /api/feed`, `POST /api/feed` | Fil d'équipe (280 caractères, 50 derniers) |
| `GET /api/challenges?cursor&limit`, `POST /api/challenges`, `POST /api/challenges/:id/respond` | Défis d'équipe. Le `GET` est paginé : `limit` de 1 à 50 (20 par défaut), réponse `{ items, nextCursor }` triée par `createdAt` puis `id` décroissants ; `nextCursor` est opaque (`null` en fin de liste) et un curseur falsifié donne 400. Les pages restent limitées à l'équipe de la session. `POST` : la cible est le résultat résolu de l'auteur (`422 no_result` sinon). `POST /api/challenges/:id/start` et `/respond` : voir « Défis vérifiés » ci-dessous. |
| `GET /api/agents` | Proxy validé vers Orqea : `{ tasks, done }` |

Les dates de résultats et de défis doivent être comprises entre J-30 et J+1 (UTC) ; `gameId` doit figurer dans `server/src/games.ts`.

Lancement local : `npm run build && npm run build:server`, puis `SESSION_SECRET=$(openssl rand -hex 32) ORQEA_API_URL=http://127.0.0.1:4177 COOKIE_SECURE=false npm start` (le faux Orqea de `e2e/fake-orqea-server.mjs` fournit l'API Orqea en local).

### Classement vérifié

Le classement ne repose plus sur le temps déclaré par le navigateur (le tableau des routes ci-dessus décrit le corps historique de `POST /api/results`).

1. **Départ** : à l'ouverture d'un jeu en mode connecté, le front appelle `POST /api/puzzles/:gameId/start` (session + `X-Interlude: 1`). Le serveur enregistre l'instant pour (joueur, équipe, jeu, jour UTC), **le premier départ fait foi**, et répond `{ startedAt, date }`. Les départs de plus de 31 jours sont purgés ; ils figurent dans l'export RGPD et sont supprimés avec le compte.
2. **Résultat** : `POST /api/results` exige, pour `solved: true`, `solution` = l'état final du jeu tel qu'émis par `onState`, qui contient le **journal des coups** (Entracte `{ cells, clicks }` ; Pausa `{ marks, clicks }` ; Respire `{ path, actions }` ; Passerelles `{ bridges, actions }` ; Sidequest `{ guesses }` ; Relais `{ chain }` ; Focus `{ matched, moves, flips }` ; Sprint `{ placed, errors, log }` ; Cadence `{ outcome, taps }` ; Esquisse `{ marks, clicks }`). Le serveur ne lit que le journal (zod, taille bornée) et en rejoue les coups. Le serveur régénère le puzzle du jour avec la même graine (`server/src/verify.ts` réutilise `src/core/seed.ts` et les `logic.ts` de chaque jeu, sans DOM) et rejoue la solution : grille ou tracé correct, essais et chaîne valides dans les limites, journal de taps rejugé contre le calendrier (même juge que le jeu), toutes les cartes de Sprint rangées.
3. **Temps** : `timeMs` du classement = soumission - départ, mesuré par le serveur (+ 5 s par erreur Sprint, plafonné à 24 h). Le `timeMs` du client est ignoré. Les coups (et les erreurs Sprint) sont **dérivés du journal rejoué par le serveur** ; le `moves` du client est ignoré.

   | Jeu | Journal envoyé | Ce que le serveur rejoue et en déduit |
   |---|---|---|
   | Entracte | `clicks` : cases cliquées | cycle vide, ♩, ♪ depuis la grille du jour ; grille finale résolue (comptes de ♩ de la bordure compris) ; coups = nombre de clics ; clic sur une case donnée, hors grille ou après la résolution refusé (max 1500) |
   | Pausa | `clicks` : cases cliquées | cycle vide, croix, pupitre ; clic sur un siège (case à chiffre) refusé ; grille finale résolue (un pupitre par ligne, colonne et section, jamais voisins, chiffres des sièges exacts) ; coups = nombre de clics (max 1500) |
   | Respire | `actions` : case jouée, `-1` annuler, `-2` recommencer | mêmes règles que le jeu (`stepPath` : repères dans l'ordre, pauses traversées tout droit, virages pris) ; une action sans effet ou jouée après la résolution est refusée ; coups = actions qui changent le tracé, annulations comprises, « recommencer » exclu (max 2000) |
   | Passerelles | `actions` : liaison jouée (chaque action fait tourner le pont 0 → 1 → 2 → 0), `-1` recommencer | mêmes règles que le jeu (`cycleEdge`) : un pont ne peut pas en croiser un autre ; une action sans effet ou jouée après la résolution est refusée ; plan final : chaque îlot a son compte de ponts et le réseau est d'un seul tenant ; coups = actions hors « recommencer » (max 1000) |
   | Focus | `flips` : cartes retournées, dans l'ordre | rejoué avec `flip` et `resolveMismatch` ; toutes les paires trouvées ; coups = paires retournées, échecs compris (max 600) |
   | Sprint | `log` : `[carte, colonne]` de chaque rangement tenté | erreurs = rangements dans la mauvaise colonne (pénalité de 5 s chacune, ajoutée par le serveur) ; coups = longueur du journal ; toutes les cartes rangées (max 300) |
   | Sidequest | `guesses` | chaque essai est un mot accepté, le dernier est la cible (les indices, température alphabétique et direction, se déduisent du mot caché) ; coups = nombre d'essais (max 8) |
   | Relais | `chain` | chaque étape est valide, la chaîne va du départ à l'arrivée ; coups = étapes (max 60 mots) |
   | Cadence | `taps` | taps rejugés contre le calendrier ; coups = nombre de taps (max 300) |
   | Esquisse | `clicks` : cases cliquées | cycle vide, noire, croix depuis la grille vide ; les cases noires doivent respecter tous les indices de lignes et de colonnes ; coups = nombre de clics ; clic hors grille ou après la résolution refusé (max 1500) |

   Une reprise de partie (sauvegarde locale) rejoue aussi le journal ; une sauvegarde sans journal valide, par exemple écrite avant ce changement, est ignorée et la partie repart de zéro.
4. **Refus** (422) : `no_start` (aucun départ pour ce jeu et ce jour), `invalid_solution`, `too_fast` (temps mesuré inférieur au plancher ci-dessous). Rejeu : une seconde soumission du même joueur pour le même jeu et jour répond `200 { accepted: false }` sans rien modifier ; renvoyer le corps d'un autre joueur ne change rien pour lui (chaque joueur est classé avec son propre départ). Une partie « ratée » (`solved: false`) n'a pas d'état final à vérifier mais exige un départ.

### Saisons et badges

**Décisions provisoires** (Fable, carte 261), implémentées dans `server/src/season.ts`. Tout est **calculé à la demande** à partir des résultats déjà stockés : aucune table, aucune donnée nouvelle (le garde-fou RGPD reste vert). `GET /api/season` et `GET /api/badges` exigent session et consentement, comme les autres routes de jeu ; les paramètres sont validés par zod et l'équipe vient toujours de la session.

- **Saison** = mois calendaire UTC, rattaché à la **date du puzzle** (un puzzle du 30 novembre joué le 1er décembre compte en novembre). Le classement de l'équipe est le cumul des points du mois et repart de zéro au changement de mois (minuit UTC). `daysLeft` = jours restants après aujourd'hui (0 le dernier jour).
- **Points**, par jeu et par jour, d'après le classement du jour de l'équipe (`GET /api/leaderboard`) : 1er **10**, 2e **7**, 3e **5**, tout autre joueur ayant résolu **2**, partie non résolue **0**. Égalité de points : plus de premières places, puis plus de parties résolues, puis rang partagé. Les résultats **détendus sont exclus** (comme du classement du jour).
- **Badges** (`id`, jour d'obtention `earnedOn`) :
  - `streak-7`, `streak-30` : 7 ou 30 jours UTC consécutifs avec au moins un jeu résolu ; le mode détendu **compte** (comme pour les séries) ; la série n'a pas à être en cours (le badge reste acquis).
  - `all-games` : les 10 jeux résolus le même jour ; le mode détendu **compte**.
  - `first-of-team` : 1er du classement du jour d'au moins un jeu où **au moins 2 membres ont résolu** (hors détendu). Un classement à un seul joueur ne donne rien. Le badge se recalcule : si ce résultat est supprimé, il disparaît.
- **RGPD** : `GET /api/me/export` ajoute `badges` (`teamId`, `id`, `earnedOn`) et `seasons` (`teamId`, `month`, `rank`, `points`, `wins`, `solved`), calculés pour le joueur sans aucune donnée d'un autre joueur. La suppression du compte efface les résultats, donc points et badges.
- **Front** : l'écran Équipe affiche la saison (mois, jours restants, barème, classement) et les badges (les 4, obtenus ou non, avec date), plus ceux des coéquipiers. L'écran de résultat compare les badges avant et après l'envoi et annonce un badge nouvellement obtenu dans une région `aria-live="polite"`.
- Coût : le calcul lit les résultats de l'équipe (plafond 200 000 lignes) à chaque appel, sous la limite de débit par utilisateur ; ajouter un cache si une équipe dépasse quelques centaines de membres.

#### Défis vérifiés

Les défis suivent le même principe que le classement : aucun score déclaré par le navigateur n'est cru.

- **Création** (`POST /api/challenges`) : la cible (`target`) est le **résultat résolu de l'auteur** pour ce jeu et ce jour, lu en base (déjà vérifié). Un `target` envoyé par le client est accepté par compatibilité mais ignoré. Sans résultat résolu pour ce jeu et ce jour : `422 no_result`.
- **Départ** : `POST /api/challenges/:id/start` (session + `X-Interlude: 1`, équipe du défi, pas son auteur, défi encore en attente) enregistre l'instant pour (défi, joueur) ; le premier départ fait foi ; réponse `{ startedAt, date }` (`date` = jour du puzzle du défi, qui peut être passé). Le front l'appelle à l'ouverture de la partie du défi. Les départs de défis sont inclus dans l'export RGPD (`challengeStarts`) et supprimés avec le compte, ou avec le défi (évincé ou supprimé avec son auteur).
- **Réponse** (`POST /api/challenges/:id/respond`, corps `{ solved, solution?, timeMs?, moves? }`, zod strict) : sans départ de défi, `422 no_start` (résolu ou non). Le temps = réponse - départ, mesuré par le serveur ; pour `solved: true`, `solution` (même état final et mêmes schémas que `/api/results`) est rejoué sur le puzzle **du jour du défi** via `verifySolution` : `422 invalid_solution`, `422 too_fast` (plancher `MIN_SOLVE_MS`), pénalité Sprint ajoutée, coups dérivés du journal. `timeMs` et `moves` du client sont ignorés (partie ratée : `moves` déclaré). Le verdict est calculé avec ces valeurs.
- **Puzzle déjà joué** : si le répondant a déjà un résultat pour ce jeu et ce jour (le premier résultat fait foi), ce résultat vérifié sert de réponse, sans départ ni solution, et le corps est ignoré (le front fait de même quand le défi porte sur le puzzle du jour déjà joué).
- Limites de débit inchangées (IP et utilisateur). Un défi ne reçoit qu'une réponse (`409 already_answered`).

Planchers de plausibilité (`MIN_SOLVE_MS` dans `server/src/verify.ts`) :

| Jeu | Plancher |
|---|---|
| Entracte | 10 s |
| Pausa | 8 s |
| Respire | 6 s |
| Passerelles | 8 s |
| Sidequest | 4 s par essai |
| Relais | 3 s par étape |
| Focus | 6 s |
| Sprint | 1 s par carte (12 s) |
| Cadence | durée de la séquence (≈ 14 s, jusqu'à la dernière balise + délai de grâce), au moins 10 s |

Limites assumées : le serveur ne peut pas prouver qu'un humain a joué. Les puzzles sont publics (graine du jour) : un script qui appelle `start`, résout avec le solveur, attend le plancher puis soumet sera accepté ; un journal de coups est rejoué mais ne prouve pas qu'un humain l'a joué (un script qui rejoue la solution produit un journal parfait) ; un script peut aussi appeler le départ d'un défi, le résoudre avec le solveur et répondre après le plancher ; le temps inclut les pauses (onglet masqué) et se compte depuis la première ouverture du jeu ce jour-là. Il n'y a plus de mode invité : tout joueur a un compte Orqea.

## Guide de mise en service

Liste unique, à suivre dans l'ordre, par Erwann ou par l'agent Orqea. Aucun secret ne doit être écrit dans le dépôt : tout va dans `.env` (non versionné, modèle `.env.example`) ou dans les secrets du déploiement.

1. **Prérequis** : un serveur avec Docker et Docker Compose v2, un nom de domaine public pour Interlude (ex. `interlude.example.com`) et un reverse proxy TLS (étape 6). Récupérer le dépôt, puis `cp .env.example .env`.
2. **Côté Orqea d'abord** : l'agent Orqea réalise la checklist de la section « À créer côté Orqea » de [`CONTRAT_ORQEA.md`](CONTRAT_ORQEA.md#8-à-créer-côté-orqea-checklist-pour-lagent-orqea) (catalogue, portée `interlude`, routes `/api/apps/interlude/me` et `/agents`, droits d'accès, tuile, déploiement, variable `INTERLUDE_PUBLIC_URL`). Il en tire l'URL de l'API Orqea nécessaire à `ORQEA_API_URL`. Pour un essai sans Orqea, voir « Essai local avec le faux Orqea » après la checklist. Résumé des routes et du jeton : « Contrat Orqea (résumé) » plus bas.
3. **Variables obligatoires** de `.env` (le serveur refuse de démarrer sans elles) :
   - `ORQEA_API_URL` : URL de base de l'API Orqea, sans slash final. À demander à l'agent Orqea (même hôte que l'API d'Orqea). HTTPS exigé ; `http` toléré seulement vers `localhost`, `127.0.0.1`, `[::1]` ou un hôte listé dans `ORQEA_API_PRIVATE_HOSTS`. Aucun défaut.
   - `ORQEA_API_PRIVATE_HOSTS` (facultatif, vide par défaut) : noms d'hôtes **sans point** (donc jamais un domaine public), séparés par des virgules ou des espaces, joignables en `http` parce qu'ils sont sur un réseau Docker privé de la même machine. Sur les VM Oracle d'Orqea, Interlude tourne à côté d'Orqea et l'appelle par `ORQEA_API_URL=http://orqea_backend:5001` avec `ORQEA_API_PRIVATE_HOSTS=orqea_backend` (déploiement : `deploy/oracle/interlude.sh` du dépôt Orqea).
   - `SESSION_SECRET` : secret de scellement du jeton Orqea (AES-256-GCM), 32 caractères minimum. Le générer une fois avec `openssl rand -hex 32` et le conserver (le changer rend les sessions existantes inutilisables : les utilisateurs rouvrent Interlude depuis Orqea). Aucun défaut ; `CHANGE_ME` est refusé. Remplacer la ligne dans `.env` (ex. `sed -i "s|^SESSION_SECRET=.*|SESSION_SECRET=$(openssl rand -hex 32)|" .env`). Le modèle `.env.example` contient aussi `ORQEA_API_URL=https://api.orqea.example` (valeur factice à remplacer) et `FRAME_ANCESTORS="'self'"` (à ne changer que pour un usage en iframe).
4. **Variables à vérifier** (facultatives, mais à régler pour la production) :
   - `COOKIE_SECURE` : défaut `true`. Laisser `true` en production (HTTPS) ; `false` uniquement en HTTP local.
   - `TRUST_PROXY` : défaut `false`. Mettre `true` derrière le reverse proxy (étape 6), qui doit écraser ou ajouter `X-Forwarded-For` ; sinon la limitation de débit voit l'IP du proxy.
   - `FRAME_ANCESTORS` : défaut `'self'` (CSP `frame-ancestors`, jetons séparés par des espaces, caractères `A-Za-z0-9:/.*'_-` seulement). Interlude s'ouvre dans le même onglet, donc `'self'` suffit ; n'ajouter une origine (ex. `'self' https://app.orqea.example`) que pour un usage en iframe.
   - `ORQEA_REVALIDATE_SECONDS` : défaut `300`. Âge maximal de la dernière validation du jeton auprès d'Orqea (`/api/apps/interlude/me`, délai 5 s) avant de servir une route authentifiée ; `0` = à chaque requête. `401`/`403` d'Orqea : session et jeton scellé supprimés, réponse 401 `session_expired`. Erreur réseau, délai ou 5xx : **fail-open** (requête servie, avertissement journalisé sans jeton), donc un jeton révoqué reste utilisable tant qu'Orqea est injoignable (au plus jusqu'à l'expiration de session de 12 h).
   - `INACTIVE_PURGE_DAYS` : défaut `365` (**décision provisoire** : 12 mois). Les comptes sans aucune activité (session, résultat, départ de partie, message, défi, acceptation) depuis ce nombre de jours sont supprimés, avec toutes leurs données, par la tâche périodique du serveur (au plus une passe par heure), via le même code que la suppression de compte (`deleteUser`). `0` désactive la purge. Une session encore valide compte comme une activité. La politique de confidentialité annonce la durée de 12 mois : si cette variable change, mettre à jour `src/ui/legal.ts` et `src/orqea/consent.ts` (donc `NOTICE_VERSION`).
   - `PORT` : défaut `8787`. Port publié sur `127.0.0.1` de l'hôte par `compose.yaml` (c'est celui que vise le reverse proxy).
5. **Variables gérées par l'image ou réservées** (ne rien mettre dans `.env` pour un déploiement Compose standard) :
   - `LISTEN_PORT` : défaut `8787`, port d'écoute dans le conteneur ; fixé à `8787` par `compose.yaml`.
   - `HOST` : défaut `0.0.0.0`, adresse d'écoute.
   - `DB_PATH` : défaut `data/interlude.db` hors Docker ; **forcé à `/data/interlude.db` par `compose.yaml` et l'image**, quelle que soit la valeur de `.env` (la valeur `./data/interlude.db` du modèle ne concerne que le lancement local sans Docker). Voir étape 7.
   - `STATIC_DIR` : défaut `dist` ; `/app/dist` dans l'image.
   - `RATE_LIMIT_PER_MIN` (défaut `60`, par IP sur `/api`), `USER_RATE_LIMIT_PER_MIN` (défaut `60`, par utilisateur connecté), `SESSION_RATE_LIMIT_PER_MIN` (défaut `10`, par IP sur `POST /api/session`) : à ne relever que pour des tests.
   - Variables de **build du front** (préfixe `VITE_`, lues à la construction de l'image, absentes en production normale) : `VITE_ORQEA_APP_URL` (vide ; URL d'Orqea, cible du lien de la page « Interlude s'ouvre depuis Orqea » : à renseigner en production dans `.env`, `compose.yaml` la transmet comme argument de build, donc `docker compose up -d --build` après toute modification ; l'agent Orqea donne l'URL publique de l'application), `VITE_ORQEA_MODE` (défaut `token` ; `iframe` = pont `postMessage`, inactif par défaut), `VITE_AGENTS_POLL_MS` (défaut `10000`, 500 à 300000 ms, intervalle de `GET /api/agents`), `VITE_ORQEA_ORIGINS` (vide ; mode `iframe` uniquement, origines séparées par des virgules).
6. **Reverse proxy TLS et HSTS** : le service n'écoute que sur `127.0.0.1:${PORT:-8787}`. Placer Caddy, nginx ou Traefik devant, avec `TRUST_PROXY=true` et `COOKIE_SECURE=true`, et poser `Strict-Transport-Security: max-age=31536000; includeSubDomains` au proxy (c'est lui qui termine TLS). Exemples Caddy et nginx : [Reverse proxy et en-têtes de sécurité](#reverse-proxy-et-en-têtes-de-sécurité). Ne pas ajouter de second `Content-Security-Policy` au proxy.
7. **Base de données et sauvegardes** : SQLite (`node:sqlite`, mode WAL) dans le volume Docker `interlude-data`, monté sur `/data` (fichier `/data/interlude.db`, plus `-wal` et `-shm` à côté). Le dossier est créé au démarrage. Le conteneur est en lecture seule hors `/data` et `/tmp`. À sauvegarder régulièrement (cron quotidien conseillé), **sans copier le fichier à chaud** : utiliser une copie cohérente.
   ```bash
   docker compose exec interlude node --disable-warning=ExperimentalWarning -e \
     "new (require('node:sqlite').DatabaseSync)('/data/interlude.db').exec(\"VACUUM INTO '/data/backup.db'\")"
   docker compose cp interlude:/data/backup.db "./interlude-$(date +%F).db"
   docker compose exec interlude node -e "require('node:fs').rmSync('/data/backup.db')"
   ```
   La copie intermédiaire est écrite dans `/data` (volume) et non dans `/tmp` : `/tmp` est un `tmpfs`, que `docker compose cp` ne voit pas (« Could not find the file »). Si `VACUUM INTO` échoue parce que `/data/backup.db` existe déjà (copie précédente interrompue), le supprimer avec la dernière commande puis recommencer. Le volume réel porte le nom du projet Compose en préfixe (ex. `<dossier>_interlude-data`, voir `docker volume ls`).
   Restauration : `docker compose down`, remplacer `interlude.db` dans le volume (supprimer les éventuels `-wal` et `-shm`), `docker compose up -d`. Alternative : arrêter le service et archiver le volume entier.
8. **Démarrer** : `docker compose up -d --build`. L'image (multi-stage, Node 22, utilisateur non root, `HEALTHCHECK` sur `/health`) est construite et sondée par le job `docker` de la CI. Le premier build télécharge les dépendances npm (plusieurs minutes) ; le conteneur devient `healthy` après environ 10 s (`start-period`), `docker compose ps` l'indique `starting` avant. Il n'y a pas de déploiement statique : DÉCISION PROVISOIRE (carte 270, « rien de public »), le workflow GitHub Pages `deploy.yml` est supprimé, car une publication statique serait publique et sans cookie de session.
9. **Relier Orqea** : une fois l'URL publique en HTTPS joignable, l'agent Orqea renseigne `INTERLUDE_PUBLIC_URL` (côté Orqea) avec cette URL et redémarre Orqea.
10. **Checklist de vérification finale** (cocher chaque ligne) :
    - [ ] Healthcheck : `curl http://127.0.0.1:8787/health` renvoie `{"ok":true}`, idem en HTTPS via le domaine public, et `docker compose ps` indique `healthy`.
    - [ ] En-têtes : la réponse HTTPS porte `Strict-Transport-Security` (proxy) et `Content-Security-Policy` (application).
    - [ ] Connexion par jeton de fragment (test en ligne de commande : `curl -i -XPOST http://127.0.0.1:8787/api/session -H 'X-Interlude: 1' -H 'Content-Type: application/json' -d '{"orqeaToken":"<jeton>"}'` doit répondre `201` avec `Set-Cookie: interlude_sid=…` ; le cookie `Secure` n'est pas renvoyé par un navigateur en HTTP, d'où `COOKIE_SECURE=false` pour un essai local) : depuis Orqea, ouvrir la tuile Interlude ; l'URL arrive en `#orqea_token=…`, le jeton disparaît aussitôt de la barre d'adresse et l'en-tête affiche « Connecté via Orqea : <nom> » (sans nouvelle connexion).
    - [ ] Un jeu joué : ouvrir un jeu, le terminer, voir l'écran de résultat ; la réponse de `POST /api/results` n'est pas un refus 422.
    - [ ] Classement visible : l'écran Équipe affiche le résultat du joueur dans le classement du jour (ajouter un second compte Orqea du même tableau pour voir l'équipe).
    - [ ] Overlay agents : lancer un agent dans Orqea, la progression apparaît ; une tâche terminée déclenche un toast.
    - [ ] Persistance : `docker compose restart interlude` (attendre `healthy`), rouvrir Interlude (la session, cookie `interlude_sid`, survit aussi au redémarrage), le résultat et la série sont toujours là ; une première sauvegarde (étape 7) a été réalisée.

**Essai local avec le faux Orqea** (sans vrai Orqea, hors production) : `node e2e/fake-orqea-server.mjs` (Node 22.18+) écoute sur `127.0.0.1:4177` (API) et `127.0.0.1:4178` (contrôle). Déclarer un jeton : `curl -XPOST 127.0.0.1:4178/users -d '{"token":"orqea_pat_test","who":{"user":{"id":"u1","displayName":"Test"},"board":{"id":"b1","name":"Equipe"}}}'`, puis mettre `ORQEA_API_URL=http://127.0.0.1:4177` et `COOKIE_SECURE=false` dans `.env`. Un conteneur en réseau `bridge` ne voit pas le `127.0.0.1` de l'hôte, et `http` n'est toléré que vers `localhost`/`127.0.0.1`/`[::1]` (donc pas `host.docker.internal`) : lancer le service avec un fichier de surcharge `compose.override.local.yaml` contenant `services: { interlude: { network_mode: host, ports: !reset [] } }` (`docker compose -f compose.yaml -f compose.override.local.yaml up -d --build`). Dans ce mode le service écoute directement sur l'hôte (`PORT` n'est plus utilisé, c'est `LISTEN_PORT`, 8787).

Dépannage rapide : le conteneur s'arrête au démarrage avec `SESSION_SECRET manquant ou trop court` ou `ORQEA_API_URL manquant ou invalide` si l'étape 3 est incomplète ; `FRAME_ANCESTORS invalide` si la liste contient un caractère interdit ; `502 orqea_invalid_response` à la création de session : Orqea répond autre chose que `{ user: { id, displayName }, board: { id, name }, circle? }` ; `invalid_input` (400) : le corps doit être `{ "orqeaToken": "…" }` ; 401 `session_expired` à répétition : jeton révoqué ou lien refait depuis un autre appareil, rouvrir Interlude depuis Orqea.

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
- fournir `GET /api/apps/interlude/me` (`{ user: { id, displayName }, board: { id, name }, circle?: [{ id, displayName }] }`) et `GET /api/apps/interlude/agents` (`{ tasks, done }`), authentifiées par `Authorization: Bearer <jeton>`, appelées uniquement depuis le serveur d'Interlude ;
- répondre 401/403 pour un jeton invalide, révoqué ou de mauvaise portée.

Interlude n'envoie à Orqea que le jeton ; aucun résultat de jeu ne lui est transmis.

## Mode iframe (optionnel, inactif par défaut)

Le pont `postMessage` (`src/orqea/bridge.ts`, `protocol.ts`, `session.ts`) est conservé mais **n'est démarré que si le front est construit avec `VITE_ORQEA_MODE=iframe`** (et `VITE_ORQEA_ORIGINS`). Dans ce mode, le jeton arrive par `postMessage` (messages `interlude:ready`, `orqea:auth`, `orqea:agent-progress`, `orqea:task-done`, `v: 1`, validés avec zod, origines strictement filtrées, jamais de `'*'`, jeton en mémoire uniquement), puis il est **échangé contre une session serveur** (`POST /api/session`) comme en mode `token` : sans session serveur (jeton refusé, origine non autorisée, aucun message sous 3 s), la page « Interlude s'ouvre depuis Orqea » s'affiche et aucun jeu n'est accessible. La progression des agents vient uniquement du pont. Limite : le cookie de session est `SameSite=Strict`, il n'est donc pas envoyé dans une iframe de site tiers ; ce mode ne fonctionne que si l'hôte et Interlude sont du même site. Le test e2e `e2e/orqea.spec.ts` utilise un build `VITE_ORQEA_MODE=iframe` (`dist-iframe/`, port 4176, `/api` proxifiée vers le vrai serveur) et l'hôte simulé `e2e/host/orqea-host.html`.

## Structure

```
server/src/           serveur HTTP (app, db SQLite, crypto, rate limit, client Orqea, statique)
server/test/          tests serveur + faux Orqea (fake-orqea.ts)
src/core/             graine, chrono, stockage, résultat partageable
src/games/            jeux (registre dans index.ts)
src/orqea/            connexion (token, client API, connexion, agents, ui) + pont iframe historique
src/social/           TeamBackend : HttpTeamBackend (seul backend), écrans
src/i18n/             interface FR (défaut) / EN : dictionnaires typés, détection, bascule
src/main.ts           accueil, jeu, résultat, câblage Orqea
docs/                 guide utilisateur (guide-utilisateur.md, user-guide.md)
demo/                 démo guidée (DEMO.md) et script de la vidéo (SCRIPT-VIDEO.md)
e2e/                  parcours Playwright, faux Orqea, démarrage du serveur de test
```

## Langues (français / anglais)

Le français est la langue par défaut ; l'anglais s'active si `navigator.language` commence par « en » ou par la bascule **English / Français** (choix mémorisé dans `localStorage`, clé `interlude:lang`, conservée à la déconnexion), qui recharge la page. Les textes sont dans `src/i18n/fr.ts` (référence) et `src/i18n/en.ts` (mêmes clés, imposées par le compilateur et par `src/i18n/i18n.test.ts`) ; `t(clé, params)` et `tn(base, n)` (pluriels `.one` / `.other`) les lisent à l'affichage. L'écran sans session du serveur (`server/src/gate.ts`) choisit la langue par `?lang=fr|en`, sinon `Accept-Language`, avec la même CSP (messages du script passés en attributs `data-*`). Les pages légales restent en français, précédées d'un résumé anglais. Les mots de Sidequest et de Relais sont des mots français dans les deux langues ; les cartes de Sprint ont une traduction (`src/games/sprint/catalog-en.ts`). Un nouveau texte affiché s'ajoute aux deux dictionnaires ; `src/i18n/en-screens.test.ts` vérifie qu'aucun français ne fuit en anglais sur les écrans clés. Les e2e tournent en `fr-FR` (`locale` dans les configurations Playwright), `e2e/anglais.spec.ts` en `en-US`.

## Ajouter un jeu

Implémenter `GameDefinition` (`generate(rng)` n'utilise que le PRNG fourni, `solve` borne le nombre de solutions, `mount` appelle `onMove` / `onSolved`), ajouter le jeu à `src/games/index.ts`, et son identifiant à `server/src/games.ts`. Pour la vérification serveur, ajouter aussi le générateur, le schéma de l'état final et la règle de vérification dans `server/src/verify.ts`, le plancher de temps `MIN_SOLVE_MS`, un solveur de test dans `server/test/solvers.ts`, l'icône (`src/ui/icons.ts`) et le texte de présentation (`GAME_BLURBS` dans `src/orqea/gate.ts`). `src/games/server-parity.test.ts` échoue tant que le registre et `GAME_IDS` divergent.

Il n'y a plus de jeu gabarit dans le registre : l'ancien jeu « Demo » (un nombre à deviner, sans plancher de temps ni journal de coups) permettait de gonfler classement et séries ; il est retiré de la production, de `GAME_IDS` et du serveur. Pour un nouveau jeu, partir d'un jeu existant simple (Entracte ou Focus) ; les e2e qui ont besoin d'une victoire jouent l'Entracte du jour avec son solveur (`e2e/play-entracte.ts`, qui attend le plancher de 10 s du serveur).

## Identité

- Charte : `src/theme.css` (jetons clair/sombre, contrastes AA vérifiés par `src/theme.test.ts`).
- Logo : `src/assets/logo.svg`, favicon `public/favicon.svg`, icônes de jeux `src/ui/icons.ts`.
- Sons doux (WebAudio, sans fichier) : désactivés par défaut, préférence dans `localStorage` (`interlude:v1:sound`).
- Accessibilité (AA) : `e2e/accessibilite.spec.ts` (états initiaux) et `e2e/accessibilite-jeu.spec.ts` (axe, clair et sombre, 1280 et 360 px, sur les 10 jeux après quelques coups, les écrans « Raté », le mode détendu, les écrans de défi), `e2e/serveur.spec.ts` (overlay des agents et toasts) ; le titre du document suit l'écran (« Pausa · Interlude ») ; le bouton « Sons » garde un libellé fixe, seul `aria-pressed` change. Avec `prefers-reduced-motion: reduce`, aucune animation ni transition ne tourne (testé en e2e).
- **Mode détendu (WCAG 2.2.1, réglage du délai)** : case « Mode détendu » de l'accueil, pour les deux épreuves chronométrées. Cadence : rythme ralenti (calendrier ×2) et fenêtres de réussite de 300 ms au lieu de 140 ms ; Sprint : aucune pénalité par erreur. Le chrono n'est pas affiché. Le mode est choisi avant la première partie du jour et verrouillé dès le premier coup (`interlude:v1:mode:<jeu>:<jour>`) ; la préférence est dans `interlude:v1:relaxed`. Le client envoie `mode` avec le résultat, le serveur (zod) rejuge la solution avec les règles du mode, stocke `relaxed = 1`, exclut ces résultats du classement mais les compte pour les séries ; ils sont signalés « détendu » dans le texte partagé et ne peuvent pas servir de défi.
- Panneau « Agents Orqea » : dans le flux de la page, sous la zone de jeu (il ne la recouvre jamais, même à 360 px), replié par défaut sur petit écran (≤ 40 rem) avec un résumé d'une ligne ; flottant en bas à droite seulement au-delà de 90 rem. Les toasts ne captent pas les clics.
- Pages légales (provisoires) : `#/mentions-legales`, `#/confidentialite`, `#/cgu`.
