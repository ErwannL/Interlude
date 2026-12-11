# Contrat Orqea ↔ Interlude

Document pour l'agent du repo Orqea. Interlude (repo séparé) est branché dans Orqea « comme Filon » (et Poche) : Orqea ouvre Interlude avec un jeton d'accès personnel (PAT) dans le fragment d'URL, Interlude a son propre petit serveur et rappelle Orqea avec ce jeton. Les décisions marquées **provisoire** sont à confirmer ou à remplacer par l'agent Orqea ; Interlude s'adapte en changeant `server/src/orqea.ts` seulement. Référence côté Orqea : carte #216 (lecture seule).

La checklist exécutable des travaux côté Orqea est au §8.

> **État (10 déc. 2026) : fait côté Orqea** (`Docs/INTERLUDE.md` du dépôt Orqea). Décisions prises par l'agent Orqea :
> - **Classement personnel** (décision du propriétaire, déc. 2026, remplace « équipe = plus ancien board partagé ») : `/me` renvoie `circle` = toute personne qui partage au moins un board Orqea avec l'utilisateur (boards chiffrés et gérés par Filon compris, seuls des ids sont lus) ET a l'accès Interlude, plus lui-même, dédoublonné, 500 au plus. `board` vaut toujours `{ id: "orqea", name: "Orqea" }`. Interlude filtre classement, saison, badges, fil et défis sur ce cercle (relu à chaque revalidation) ; chacun voit une liste différente.
> - **`/agents`** : cartes des boards visibles de l'utilisateur, ni chiffrés ni gérés par Filon ; `tasks` = `queued` (progress 0) ou `running` (0,5), 50 au plus ; `done` = passées à `done` depuis 10 min (`updated_at`), 20 au plus.
> - **Octroi** relu à chaque appel : retiré dans la console ⇒ `403 APP_ACCESS_REVOKED` (fin de session côté Interlude).
> - **Hébergement** : à côté d'Orqea sur ses VM (`deploy/oracle/interlude.sh`) ; Interlude appelle `http://orqea_backend:5001` sur le réseau Docker privé, admis par `ORQEA_API_PRIVATE_HOSTS=orqea_backend`. Prod : `https://orqea.dev:8445` ; recette : `https://orqea-recette.unicorn-geological.ts.net:10000`.

## 1. Entrée de catalogue attendue

Le catalogue d'Orqea est du code (`backend/src/apps/appCatalog.js`). Interlude y est une application « liée par jeton », comme Poche et Filon :

| Champ | Valeur |
|---|---|
| `key` | `interlude` |
| Nom affiché | Interlude |
| Libellé | « Détendez-vous pendant que vos agents traitent vos tâches. » |
| `link` | `'token'` |
| `tokenName` | `'Interlude (liaison)'` |
| `tokenScope` | `'interlude'` (voir §5) |
| `urlEnv` | `'INTERLUDE_PUBLIC_URL'` (URL publique d'Interlude, ex. `https://interlude.orqea.example`) |
| Mode d'ouverture | même onglet (`location.assign` depuis la page `/apps`, comme les autres apps liées). Aucune iframe : `FRAME_ANCESTORS` d'Interlude reste `'self'`. |

Visibilité (côté Orqea, déjà en place pour les autres apps) : l'app n'apparaît que si `INTERLUDE_PUBLIC_URL` est configurée (`isAppConfigured`) **et** que l'utilisateur a un droit dans `app_access_grants` (console admin, `/api/admin/app-access*`). Sans droit : `404` ; sans URL configurée : `503`. Comme les autres apps compagnes, Interlude n'apparaît jamais dans la barre latérale ; elle a une tuile sur la page `/apps`.

## 2. Liaison par jeton (fragment d'URL)

Au clic sur la tuile, Orqea mint un jeton dédié (`mintLink`, `backend/src/apps/pocheLink.js`) : un PAT nommé `tokenName` avec la portée `tokenScope`, en révoquant le précédent de même nom, puis redirige vers :

```
https://<interlude>/#orqea_token=<PAT>
```

- Le PAT a la forme `orqea_pat_<64 hex>` ; Orqea n'en conserve que le SHA-256. Il est présenté en `Authorization: Bearer <PAT>`.
- Le jeton est dans le **fragment** (`#`), jamais dans la query : il n'est donc ni envoyé au serveur d'Interlude à l'ouverture, ni dans les journaux de proxy, ni dans `Referer`. Le nom du paramètre est exactement `orqea_token`.
- Sans session, le serveur d'Interlude ne sert que l'écran « Interlude s'ouvre depuis Orqea » (voir §7), dont un petit script en ligne lit le fragment, l'efface aussitôt de l'URL (`history.replaceState`), l'envoie une fois à `POST /api/session` (en-tête `X-Interlude: 1`, corps JSON `{ "orqeaToken": "<jeton>" }`), puis recharge la page : avec le cookie de session, le serveur sert alors l'application. Le flux côté Orqea ne change pas (même redirection `#orqea_token=`).
- Le serveur d'Interlude valide le jeton auprès d'Orqea (§3), crée sa propre session (cookie `HttpOnly`, 12 h) et conserve le jeton **scellé** (AES-256-GCM, jamais renvoyé ni journalisé) pour appeler `/agents`.
- Format toléré par Interlude : `[A-Za-z0-9._~+/=-]`, 8192 caractères maximum (le PAT Orqea y entre largement).

## 3. Routes qu'Interlude appelle (côté serveur, jamais depuis le navigateur)

Base : `ORQEA_API_URL` (sans slash final). Authentification : `Authorization: Bearer <jeton>`. Délai d'attente d'Interlude : 5 s, pas de redirection suivie. Réponses : `Content-Type: application/json`, 256 Kio maximum.

Codes : `200` succès ; `401` ou `403` jeton invalide, révoqué ou de mauvaise portée (`403 TOKEN_SCOPE`) (Interlude termine alors la session) ; tout autre statut ou une réponse hors schéma est traité comme « Orqea indisponible » (Interlude répond 502 à son navigateur). Tout champ supplémentaire est ignoré.

Revalidation : Interlude rappelle `/me` avec le jeton au plus toutes les 5 min (`ORQEA_REVALIDATE_SECONDS`, défaut 300) tant que la session est utilisée. `401`/`403` termine immédiatement la session Interlude. Erreur réseau, délai de 5 s ou `5xx` : Interlude continue de servir (disponibilité d'abord) et journalise un avertissement sans jeton. Charge : environ un appel `/me` par session active toutes les 5 min.

### `GET /api/apps/interlude/me`

```json
{
  "user":  { "id": "string (1..128, imprimable)", "displayName": "string (1..200)" },
  "board": { "id": "string (1..200)", "name": "string (1..200)" },
  "circle": [{ "id": "string (1..128)", "displayName": "string (1..200)" }]
}
```

- `user.id` : identifiant stable de l'utilisateur Orqea, 1 à 128 caractères imprimables (aucun caractère de contrôle ; au-delà, Interlude répond 502) (clé de ses résultats, séries et défis).
- `user.displayName` : nom affiché (Interlude le nettoie et le tronque à 24 caractères).
- `board.id` / `board.name` : l'espace d'Interlude (constant `orqea` aujourd'hui). Deux utilisateurs avec le même `board.id` partagent les mêmes tables.
- `circle` (optionnel, 1000 au plus) : les personnes que l'utilisateur voit dans classement, saison, badges, fil et défis (lui-même ajouté s'il manque). Absent : tout l'espace `board.id` (ancien comportement). Un défi d'un auteur hors du cercle répond 404.

### `GET /api/apps/interlude/agents`

Tâches d'agents en cours de l'utilisateur et tâches récemment terminées, pour l'overlay de progression et les notifications.

```json
{
  "tasks": [ { "id": "string (1..200)", "title": "string (1..300)", "progress": 0.0 } ],
  "done":  [ { "taskId": "string (1..200)", "title": "string (1..300)", "at": "2026-12-09T11:00:00Z" } ]
}
```

- `tasks` : 50 éléments maximum ; `progress` nombre entre 0 et 1.
- `done` : 50 éléments maximum, tâches terminées récemment (fenêtre libre, conseil : 10 dernières minutes ou les 20 dernières) ; `at` en ISO 8601 avec fuseau (`Z` ou décalage). Interlude interroge environ toutes les 5 à 10 s et déduplique par `taskId`.
- Les deux tableaux sont obligatoires (vides si rien).
- Seules les tâches de l'utilisateur du jeton doivent être renvoyées (ou celles de son tableau, au choix de l'agent Orqea, à documenter).
- **Source côté Orqea** : `cards.agent_run_status` ∈ `idle | queued | running | done | error | cancelled`. `tasks` = cartes de l'utilisateur en `queued` ou `running` ; `done` = cartes passées à `done` récemment. Orqea n'émet aujourd'hui aucune notification « run d'agent terminé » et les apps compagnes n'ont pas d'accès socket : cette route **pollable** est donc la seule voie, à créer côté Orqea. `progress` : `0` pour `queued`, la valeur du run si disponible, sinon `0.5` pour `running` (indicatif).

## 4. Équipe : proposition « membres du tableau » (provisoire)

Orqea n'a pas de notion d'équipe. Le plus proche est le tableau et ses membres (`GET /api/boards/:id/members`). Proposition retenue provisoirement par Interlude : **équipe = membres d'un tableau Orqea**, `team.id = board.id`. Conséquences :

- `/me` doit renvoyer le tableau « courant » de l'utilisateur (son tableau principal, ou le dernier utilisé) ; l'identifiant du tableau est la clé d'isolation des données d'équipe. Comme la liaison se fait depuis la page `/apps` (pas depuis un tableau), il n'y a pas de tableau « d'origine » : la règle de choix est à fixer côté Orqea et à documenter.
- Un utilisateur qui change de tableau voit un autre classement (ses résultats restent rattachés au tableau où ils ont été joués).
- Alternatives possibles, au choix de l'agent Orqea : espace de travail / organisation, ou un nouvel objet « équipe ». Il suffit que `/me` expose un `board.id` stable qui représente le groupe ; Interlude n'a besoin d'aucun autre changement.

## 5. Jeton : portée et durée de vie

- **Portée dédiée `interlude`** (à ajouter dans `backend/src/auth/tokenScopes.js`, avec les clés i18n `settings.api_tokens.scope.*`) : comme la portée de Filon donne `/api/filon` + `/api/v1/me`, celle d'Interlude donne **uniquement** `/api/apps/interlude/*` (+ `/api/v1/me`). Toute autre route répond `403 TOKEN_SCOPE`. Lecture seule.
- **Durée de vie** : le PAT est **longue durée** (pas d'expiration à 12 h) ; il vit jusqu'à révocation. Il est révoqué quand `users.token_version` change (changement de mot de passe, déconnexion globale), quand l'utilisateur le supprime dans ses réglages, ou quand une nouvelle liaison est créée (`mintLink` révoque le PAT précédent de même nom : ouvrir Interlude depuis un second appareil invalide le premier).
- **Conséquence pour Interlude** : un `401` peut survenir à tout moment, pas seulement après 12 h. Le serveur traite tout `401`/`403` d'Orqea comme une fin de session : il supprime le jeton scellé et la session, répond `401` au navigateur, qui affiche la page « Interlude s'ouvre depuis Orqea » et invite à rouvrir Interlude depuis Orqea (nouvelle liaison, nouveau PAT). Les 12 h sont uniquement la durée de la **session Interlude** (cookie), pas celle du jeton ; passé ce délai, la session expire même si le PAT est encore valide, et l'utilisateur relie à nouveau.
- **Révocation effective** : la révocation d'un jeton côté Orqea est effective dans Interlude sous `ORQEA_REVALIDATE_SECONDS` (5 min par défaut), sauf si Orqea est injoignable ; `/me` doit donc répondre `401`/`403` de façon fiable pour un jeton révoqué.
- **Usage multiple** : le PAT est présenté plusieurs fois (une fois pour `/me`, puis à chaque appel `/agents`) ; il n'est pas à usage unique.
- Interlude ne demande jamais de rafraîchissement ; il ne stocke le jeton que scellé et le supprime à la déconnexion, à l'expiration de session, à la suppression du compte, ou à un `401`/`403` d'Orqea.

## 6. Variables d'environnement

Côté Interlude (voir `.env.example`) :

| Variable | Valeur |
|---|---|
| `ORQEA_API_URL` | URL de base de l'API Orqea (HTTPS en production) |
| `ORQEA_API_PRIVATE_HOSTS` | Facultatif : hôtes sans point joignables en HTTP sur un réseau Docker privé (`orqea_backend` sur les VM d'Orqea) |
| `FRAME_ANCESTORS` | `'self'` (défaut) : Interlude est ouvert dans le même onglet, pas en iframe |
| `ORQEA_APP_URL` (serveur ; repli : `VITE_ORQEA_APP_URL`, déjà dans `.env`) | URL d'Orqea, cible du bouton « Ouvrir Orqea » de l'écran « Interlude s'ouvre depuis Orqea » (visiteur sans session). À donner par l'agent Orqea : l'URL publique d'Orqea. |
| `SESSION_SECRET`, `COOKIE_SECURE`, `DB_PATH`, `PORT`, `TRUST_PROXY` | propres à Interlude, sans lien avec Orqea |

Côté Orqea (à définir par son agent) : `INTERLUDE_PUBLIC_URL` (URL publique d'Interlude, utilisée par le catalogue et pour la redirection `#orqea_token=`). Aucun réglage de durée : le PAT est révoqué, pas expiré.

## 7. Sécurité et RGPD

- **Compte Orqea obligatoire** (décision produit, carte 233) : aucun visiteur anonyme, aucun mode invité ni pseudonyme local. Toute route de l'API exige la session issue de la liaison Orqea (sinon `401`), sauf `GET /health` et `POST /api/session` (qui exige un jeton Orqea valide). Sans session, **toute URL** (pages, jeux, ressources du build) ne renvoie que l'écran « Interlude s'ouvre depuis Orqea » (nom, une phrase, bouton « Ouvrir Orqea », liens légaux ; `200` sur `/`, `401` ailleurs), servi par le serveur sans aucun fichier du build ni nom de jeu ; seuls restent atteignables `/mentions-legales`, `/confidentialite`, `/cgu`, `/robots.txt` et `GET /health`. La présentation d'Interlude (principe, jeux) n'existe qu'une fois connecté. Aucune progression n'est écrite.
- **Module interne, rien de public** (décision produit, carte 270) : aucune indexation. `X-Robots-Tag: noindex, nofollow` sur toute réponse, `<meta name="robots" content="noindex, nofollow">` sur toute page HTML, `robots.txt` = `User-agent: *` / `Disallow: /`.
- Interlude n'envoie à Orqea que le jeton ; Orqea ne reçoit aucun résultat de jeu.
- Données conservées par Interlude : identifiant et nom affiché Orqea, résultats, messages du fil, défis. Export (`GET /api/me/export`) et suppression (`DELETE /api/me`) disponibles pour l'utilisateur connecté.
- CORS : non nécessaire, tous les appels vers Orqea partent du serveur d'Interlude.
- CSP d'Interlude : `default-src 'self'`, aucune requête du navigateur vers Orqea. L'écran sans session ajoute `script-src` et `style-src` limités aux empreintes SHA-256 de son script et de son CSS en ligne (pas de `unsafe-inline`).

## 8. À créer côté Orqea (checklist pour l'agent Orqea)

Toutes les tâches sont dans le repo Orqea ; rien n'est à changer dans Interlude si elles sont faites telles quelles (les routes et schémas ci-dessous sont exactement ceux que valide `server/src/orqea.ts`).

1. **Entrée de catalogue** dans `backend/src/apps/appCatalog.js` : `{ key: 'interlude', link: 'token', tokenName: 'Interlude (liaison)', tokenScope: 'interlude', urlEnv: 'INTERLUDE_PUBLIC_URL' }` + nom et libellé (§1), sur le modèle de Poche et Filon (`isAppConfigured`, `mintLink`).
2. **Nouvelle portée `interlude`** dans `backend/src/auth/tokenScopes.js` : autorise `/api/apps/interlude/*` et `/api/v1/me`, rien d'autre (`403 TOKEN_SCOPE` sinon) ; ajouter les clés i18n `settings.api_tokens.scope.interlude` (et sa description) dans toutes les langues.
3. **Routes** (auth `Authorization: Bearer <PAT>`, portée `interlude` obligatoire, `Content-Type: application/json`, 256 Kio max) :

   `GET /api/apps/interlude/me` répond `200` :
   ```json
   {
     "user":  { "id": "string, 1..128 caractères imprimables (id stable)", "displayName": "string, 1..200" },
     "board": { "id": "string, 1..200 (stable)", "name": "string, 1..200" },
     "circle": [{ "id": "string, 1..128", "displayName": "string, 1..200" }]
   }
   ```

   `GET /api/apps/interlude/agents` répond `200` :
   ```json
   {
     "tasks": [ { "id": "string 1..200", "title": "string 1..300", "progress": 0.5 } ],
     "done":  [ { "taskId": "string 1..200", "title": "string 1..300", "at": "2026-12-09T11:00:00Z" } ]
   }
   ```
   `tasks` et `done` : obligatoires, 50 éléments max chacun ; `progress` entre 0 et 1 ; `at` en ISO 8601 avec `Z` ou décalage. Source : `cards.agent_run_status` (§3). `done` : les 20 dernières tâches terminées ou celles des 10 dernières minutes.
   Erreurs : `401` jeton absent, invalide ou révoqué ; `403` mauvaise portée. Tout autre statut = « indisponible » pour Interlude. Ne pas rediriger (Interlude refuse les redirections).
4. **Choix de l'équipe** : trancher (tableau principal de l'utilisateur recommandé ; autres options au §4) et documenter la règle ; `board.id` doit rester stable, il isole les données d'équipe d'Interlude. Données à partir de `GET /api/boards/:id/members` si besoin.
5. **Droits d'accès** : ajouter `interlude` aux apps gérables dans `app_access_grants` et la console admin (`/api/admin/app-access*`) ; accorder le droit aux utilisateurs voulus. Sans droit : `404` ; sans `INTERLUDE_PUBLIC_URL` : `503`.
6. **Tuile et logo** : entrée dans `frontend/src/config/companionAppBrands.js` + logo dans `frontend/public/companion-apps/` (SVG, à reprendre du logo d'Interlude). Ouverture dans le même onglet via `location.assign` (`frontend/src/hooks/useCompanionApps.js`) ; jamais dans la barre latérale.
7. **Déploiement** : héberger Interlude à côté d'Orqea sur les VM Oracle, sur le modèle de `deploy/oracle/filon.sh` (image Docker d'Interlude, `compose.yaml`, volume `/data` à sauvegarder, reverse proxy HTTPS avec `TRUST_PROXY=true`).
8. **Variables d'environnement** :
   - Orqea : `INTERLUDE_PUBLIC_URL`.
   - Interlude : `ORQEA_API_URL` (HTTPS), `SESSION_SECRET` (32 caractères minimum), `COOKIE_SECURE=true`, `TRUST_PROXY=true`, `FRAME_ANCESTORS='self'`, `DB_PATH`, `PORT`.
9. **Tests côté Orqea** : lien sans droit (404), non configuré (503), mauvaise portée (403), PAT révoqué après changement de `token_version` (401), schémas ci-dessus respectés.
