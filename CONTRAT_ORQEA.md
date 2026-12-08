# Contrat Orqea ↔ Interlude

Document pour l'agent du repo Orqea. Interlude (repo séparé) est branché dans Orqea « comme Filon » : Orqea ouvre Interlude avec un jeton dans le fragment d'URL, Interlude a son propre petit serveur et rappelle Orqea avec ce jeton. Les décisions marquées **provisoire** sont à confirmer ou à remplacer par l'agent Orqea ; Interlude s'adapte en changeant `server/src/orqea.ts` seulement.

## 1. Entrée de catalogue attendue

Une application « Interlude » dans le catalogue des apps branchées, sur le modèle de Filon :

| Champ | Valeur |
|---|---|
| `key` | `interlude` |
| Nom affiché | Interlude |
| Libellé | « Détendez-vous pendant que vos agents traitent vos tâches. » |
| URL d'ouverture | URL publique d'Interlude (ex. `https://interlude.orqea.example`), configurable côté Orqea |
| Mode d'ouverture | nouvel onglet ou iframe ; si iframe, l'origine d'Orqea doit figurer dans `FRAME_ANCESTORS` d'Interlude |

## 2. Liaison par jeton (fragment d'URL)

Orqea émet un jeton **dédié à Interlude** (scope `app:interlude`, voir §5) et ouvre :

```
https://<interlude>/#orqea_token=<jeton>
```

- Le jeton est dans le **fragment** (`#`), jamais dans la query : il n'est donc ni envoyé au serveur d'Interlude à l'ouverture, ni dans les journaux de proxy, ni dans `Referer`.
- Le navigateur d'Interlude lit le fragment, l'efface aussitôt de l'URL (`history.replaceState`), puis l'envoie une fois à `POST /api/session` (corps JSON `{ "orqeaToken": "<jeton>" }`).
- Le serveur d'Interlude valide le jeton auprès d'Orqea (§3), crée sa propre session (cookie `HttpOnly`) et conserve le jeton **scellé** (AES-256-GCM, jamais renvoyé ni journalisé) pour appeler `/agents` pendant 12 h au plus.
- Charset conseillé du jeton : `[A-Za-z0-9._~+/=-]`, 8192 caractères maximum.

## 3. Routes qu'Interlude appelle (côté serveur, jamais depuis le navigateur)

Base : `ORQEA_API_URL` (sans slash final). Authentification : `Authorization: Bearer <jeton>`. Délai d'attente d'Interlude : 5 s, pas de redirection suivie. Réponses : `Content-Type: application/json`, 256 Kio maximum.

Codes : `200` succès ; `401` ou `403` jeton invalide, expiré ou révoqué (Interlude termine alors la session) ; tout autre statut ou une réponse hors schéma est traité comme « Orqea indisponible » (Interlude répond 502 à son navigateur). Tout champ supplémentaire est ignoré.

### `GET /api/apps/interlude/me`

```json
{
  "user":  { "id": "string (1..200)", "displayName": "string (1..200)" },
  "board": { "id": "string (1..200)", "name": "string (1..200)" }
}
```

- `user.id` : identifiant stable de l'utilisateur Orqea (clé de ses résultats, séries et défis).
- `user.displayName` : nom affiché (Interlude le nettoie et le tronque à 24 caractères).
- `board.id` / `board.name` : l'équipe d'Interlude (voir §4). Deux utilisateurs avec le même `board.id` partagent classement, fil et défis.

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

## 4. Équipe : proposition « membres du tableau » (provisoire)

Orqea n'a pas de notion d'équipe. Proposition retenue provisoirement par Interlude : **équipe = membres d'un tableau Orqea**, `team.id = board.id`. Conséquences :

- `/me` doit renvoyer le tableau « courant » de l'utilisateur (celui depuis lequel il a ouvert Interlude, ou son tableau principal) ; l'identifiant du tableau est la clé d'isolation des données d'équipe.
- Un utilisateur qui change de tableau voit un autre classement (ses résultats restent rattachés au tableau où ils ont été joués).
- Alternatives possibles, au choix de l'agent Orqea : espace de travail / organisation, ou un nouvel objet « équipe ». Il suffit que `/me` expose un `board.id` stable qui représente le groupe ; Interlude n'a besoin d'aucun autre changement.

## 5. Jeton : portée et durée de vie attendues

- **Portée dédiée** (`app:interlude`) : le jeton ne donne accès qu'à `/api/apps/interlude/me` et `/api/apps/interlude/agents`, pas au reste de l'API Orqea. En lecture seule.
- **Durée** : au moins 12 h (durée de la session Interlude), idéalement 12 h exactes avec expiration absolue. Si Orqea impose moins, Interlude traite le `401` suivant comme une fin de session : le navigateur doit alors rouvrir Interlude depuis Orqea (nouveau jeton).
- **Usage multiple** : le jeton est présenté plusieurs fois (une fois pour `/me`, puis à chaque appel `/agents`) : il ne doit pas être à usage unique.
- **Révocation** : une déconnexion Orqea ou un retrait du tableau doit rendre le jeton invalide (`401`).
- Interlude ne demande jamais de rafraîchissement ; il ne stocke le jeton que scellé et le supprime à la déconnexion, à l'expiration de session, ou à un `401` d'Orqea.

## 6. Variables d'environnement

Côté Interlude (voir `.env.example`) :

| Variable | Valeur |
|---|---|
| `ORQEA_API_URL` | URL de base de l'API Orqea (HTTPS en production) |
| `FRAME_ANCESTORS` | origine(s) d'Orqea si Interlude est ouvert en iframe |
| `SESSION_SECRET`, `COOKIE_SECURE`, `DB_PATH`, `PORT`, `TRUST_PROXY` | propres à Interlude, sans lien avec Orqea |

Côté Orqea (à définir par son agent) : URL publique d'Interlude pour construire le lien d'ouverture, et réglage de la durée du jeton.

## 7. Sécurité et RGPD

- Interlude n'envoie à Orqea que le jeton ; Orqea ne reçoit aucun résultat de jeu.
- Données conservées par Interlude : identifiant et nom affiché Orqea, résultats, messages du fil, défis. Export (`GET /api/me/export`) et suppression (`DELETE /api/me`) disponibles pour l'utilisateur connecté.
- CORS : non nécessaire, tous les appels vers Orqea partent du serveur d'Interlude.
- CSP d'Interlude : `default-src 'self'`, aucune requête du navigateur vers Orqea.
