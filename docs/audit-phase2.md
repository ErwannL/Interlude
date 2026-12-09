# Audit de phase 2 (carte Orqea 256)

Audit indépendant d'Interlude, branche `claude/epic-tesla-fsj06j` (HEAD `d3e0aa3`), réalisé le 9 décembre 2026 par un agent qui n'a pas écrit le code. Références au format `fichier:ligne` (lignes de `d3e0aa3`). Sévérités : **Bloquant** (empêche de livrer ou ouvre une faille exploitable), **Important** (à corriger avant l'ouverture publique ou dans la phase suivante), **Mineur** (amélioration, risque faible).

## 1. Synthèse

**Aucun point Bloquant** n'a été trouvé : aucune route de données n'est accessible sans session, les entrées sont validées, le SQL est paramétré, le jeton Orqea est scellé, les 8 jeux ont une suite d'unicité sur 365 graines, et tous les outils passent. Aucun correctif de code n'a donc été nécessaire.

| Sévérité | Nombre | Principaux points |
|---|---|---|
| Bloquant | 0 | - |
| Important | 8 | pages légales à compléter ; jeu Demo exposé en production (série et classement triviaux) ; rétention illimitée et absence d'information explicite à la première connexion ; solution du jour calculable côté client ; accessibilité testée seulement à l'état initial ; pas de mesure de couverture ; unicité testée hors des jours réellement joués ; garde-fou RGPD par table absent |
| Mineur | 14 | voir sections 2 à 6 |

### Résultats des outils

| Commande | Résultat |
|---|---|
| `npm run lint` | OK, 0 avertissement |
| `npm run typecheck` (front + serveur) | OK |
| `npx vitest run` | 52 fichiers, **517 tests passés** (17 s) |
| `npm run build` | OK : `index.js` 203 ko (69 ko gzip), CSS 13 ko |
| `npm run check:size` | **217 378 octets (0,21 Mo)** pour un budget de 5 Mo |
| `npm audit --omit=dev` et `npm audit` | **0 vulnérabilité** |
| `npx playwright test` | **72 tests passés** (1,1 min), dont axe (clair et sombre, 1280 et 360 px), clavier, sans session, RGPD, multi-onglets |
| Unicité sur 400 jours consécutifs à partir du 2026-12-08 (`UNIQUENESS_DAYS=400`, démarrage décalé temporairement, non commité) | 16 fichiers, 135 tests passés |
| `npx vitest run --coverage` | **Non exécutable** : `@vitest/coverage-v8` n'est pas installé ni déclaré (l'installation a été refusée par l'environnement d'audit). Couverture estimée en section 5. |

## 2. Sécurité

### 2.1 Contrôle d'accès (aucune route sans session)

- Toute route `/api/*` autre que `POST /api/session` et `DELETE /api/session` passe par `authenticate` puis `revalidate` : `server/src/app.ts:311-314`. Sans cookie valide : 401 (y compris pour une route inconnue, donc pas d'énumération). `/health` seul est public : `app.ts:498`.
- Test d'inventaire : `server/test/api.test.ts:253-278` vérifie 401 sur 17 routes, avec et sans cookie inconnu. Côté navigateur, sans session, seuls la page de présentation et les pages légales sont rendues : `src/main.ts:169-179`, e2e `e2e/sans-session.spec.ts`.
- **Mineur** : le serveur sert les fichiers statiques (`dist/`) sans session : `app.ts:507-510`. C'est nécessaire pour afficher la page « Interlude s'ouvre depuis Orqea », mais le bundle contient donc le code de tous les jeux et leur générateur (voir 6.3). Les fichiers cachés, `..`, antislash et liens symboliques sortants sont refusés : `server/src/static.ts:168-181,199-200`.
- **Mineur** : pas de limitation de débit sur le service statique (`app.ts:501-510` ne limite que `/api/`). Le reverse proxy peut s'en charger.

### 2.2 Validation des entrées

- Corps JSON : `Content-Type` imposé (415), 16 Ko maximum, y compris en transfert par morceaux : `app.ts:142-161`. Tous les corps passent par un schéma zod strict : `app.ts:65-94`. Requêtes (`leaderboard`, `challenges`) : `app.ts:68,116-124`, curseur revalidé strictement (`app.ts:97-114`). Dates : regex plus aller-retour calendaire (`app.ts:54-60`) puis fenêtre J-30 / J+1 (`app.ts:249-254`). Les textes sont nettoyés (caractères de contrôle et de format) : `app.ts:46-52`.
- Les états de solution sont validés par zod avant rejeu : `server/src/verify.ts:75-90`. Les réponses d'Orqea sont validées par zod, 256 Kio maximum, sans redirection : `server/src/orqea.ts:223-242,256-270`.
- **Mineur** : le serveur n'impose pas au jeton Orqea le jeu de caractères du contrat (`app.ts:65`, `min(1).max(8192)`), alors que le front le fait (`src/orqea/token.ts:5`). Sans conséquence (le `fetch` refuse un en-tête invalide, l'erreur devient 502), mais un 400 serait plus net.
- **Mineur** : `server/src/orqea.ts:50` lit la réponse entière (`res.text()`) avant de contrôler la limite de 256 Kio ; le délai de 5 s borne le risque. Le `Content-Type` de la réponse n'est pas vérifié.
- **Mineur** : `teamName` (nom du tableau Orqea) est stocké sans nettoyage (`app.ts:274`). Le front l'affiche en `textContent`, donc sans risque d'injection.

### 2.3 SQL

- `server/src/db.ts` : toutes les requêtes sont préparées avec paramètres (`db.ts:153-163`) ; aucune concaténation de valeur utilisateur (les seuls fragments dynamiques sont des constantes). `grep` d'`innerHTML` côté front : seuls `src/ui/icons.ts:36,45` (SVG statiques du dépôt, sans donnée utilisateur). Aucun `eval` ni `document.write`.

### 2.4 Limitation de débit

- Par IP sur `/api` (60/min) : `app.ts:501-503` ; par IP sur `POST /api/session` (10/min) : `app.ts:297-299` ; par utilisateur (60/min) : `app.ts:315-316`. Défauts : `server/src/config.ts:74-76`. Avec `TRUST_PROXY=true`, la dernière entrée de `X-Forwarded-For` est lue (`app.ts:195-202`), correct derrière un seul proxy qui ajoute l'en-tête.
- **Mineur** : fenêtre fixe d'une minute (rafale possible de 2x la limite à la frontière), en mémoire (remise à zéro au redémarrage, pas de partage entre instances). Acceptable pour une instance unique.
- **Mineur** : avec `TRUST_PROXY=false` (défaut) derrière le reverse proxy exigé par le guide, tous les utilisateurs partagent un seul seau d'IP (10 connexions/min). C'est documenté (README:146,186) mais le défaut est dangereux pour un oubli ; un avertissement au démarrage quand `HOST` est en boucle locale ou quand le Dockerfile tourne sans `TRUST_PROXY` éviterait l'erreur.

### 2.5 Cookie, CSRF, en-têtes

- Cookie `interlude_sid` : `HttpOnly; SameSite=Strict; Path=/; Max-Age` et `Secure` par défaut (`app.ts:204-206`, `config.ts:67`). Identifiant de 32 octets aléatoires, stocké haché SHA-256 (`crypto.ts:109-115`), nouveau à chaque connexion (pas de fixation de session). **Mineur** : le préfixe `__Host-` n'est pas utilisé.
- CSRF : en-tête `X-Interlude: 1` exigé sur toute méthode autre que GET/HEAD (`app.ts:291-293`), en plus de `SameSite=Strict` et du `Content-Type` JSON.
- En-têtes : `Content-Security-Policy` (`default-src 'self'; img-src 'self' data:; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors …`, `app.ts:193`), `nosniff`, `Referrer-Policy: no-referrer`, `Permissions-Policy` (`app.ts:490-493`), posés sur toutes les réponses y compris 404 et erreurs (test `server/test/headers.test.ts`). `Cache-Control: no-store` sur l'API (`app.ts:136`).
- **Mineur** : `.env.example:27` propose `FRAME_ANCESTORS="'self' https://app.orqea.example"` alors que `CONTRAT_ORQEA.md` §1 et §6 disent qu'Interlude s'ouvre dans le même onglet et que `FRAME_ANCESTORS` reste `'self'`. Autoriser Orqea à encadrer Interlude élargit inutilement la surface de détournement de clic. Aligner l'exemple sur le contrat.
- **Mineur** : HSTS est laissé au reverse proxy (documenté, README:157,186), assumé.

### 2.6 Secrets et jeton Orqea (PAT)

- Aucun secret dans le dépôt (recherche de motifs, `.env*` ignorés, `.env.example` factice) ; `SESSION_SECRET=CHANGE_ME` est refusé au démarrage (32 caractères minimum, `config.ts:49-50`). L'URL Orqea doit être en HTTPS hors boucle locale (`config.ts:51-59`).
- Scellement : AES-256-GCM, IV aléatoire de 12 octets, clé dérivée par HKDF, **AAD lié au hash de session** (`server/src/crypto.ts:82-107`) ; un scellé copié vers une autre session ne s'ouvre pas. Le jeton n'est jamais renvoyé ni journalisé : le journal ne contient que méthode, chemin sans requête et statut (`app.ts:25,494`). Suppression à la déconnexion, à l'expiration, à la suppression du compte et sur 401/403 (`app.ts:243,302-303,329,411-419`).
- Côté navigateur, le jeton est lu dans le fragment, effacé de l'URL, jamais stocké (`src/orqea/token.ts`, README:55).
- **Mineur** : l'entropie de `SESSION_SECRET` n'est pas vérifiée (32 caractères identiques passent). Changer le secret invalide toutes les sessions (comportement correct : `session_expired`), à signaler dans la procédure de rotation.
- **Mineur** : `Dockerfile` : image `node:22-slim` non épinglée par condensat ; conteneur non root, système de fichiers en lecture seule, `cap_drop: ALL` (`compose.yaml`) : bon.

### 2.7 Fuite d'erreurs et robustesse

- Les erreurs renvoient un code court (`{ "error": "invalid_input" }`) ; l'erreur interne n'est journalisée que par son nom et répond `{ "error": "internal" }` (`app.ts:511-519`). Pas de trace d'appels exposée.
- **Mineur** : la tâche de balayage `setInterval` (`app.ts:525-531`) n'a pas de `try/catch` : une erreur SQLite (base verrouillée au-delà de `busy_timeout`) y serait une exception non interceptée qui arrête le processus. Peu probable, facile à protéger.
- Délais serveur : `requestTimeout` 15 s, `headersTimeout` 10 s (`app.ts:522-523`).

### 2.8 Dépendances

- `npm audit --omit=dev` et `npm audit` : 0 vulnérabilité. Une seule dépendance d'exécution (`zod`). Le dictionnaire (`an-array-of-french-words`) est une dépendance de développement utilisée par les tests uniquement.

### 2.9 Intégrité du classement (voir aussi 6.3)

- Le temps vient du serveur (départ enregistré, premier départ fait foi : `app.ts:354-368`), la solution est rejouée (`server/src/verify.ts`), un plancher de plausibilité existe (`verify.ts:30-47`). Limite assumée et documentée au README : un robot qui calcule la solution peut attendre le plancher.

## 3. RGPD

### 3.1 Données minimales

- Données stockées : identifiant et nom affiché Orqea, identifiant et nom de l'équipe, résultats, instants de départ, messages du fil, défis (`server/src/db.ts:54-122`). Pas d'adresse IP, pas de journal d'accès nominatif, pas de traceur (`src/ui/legal.ts:49-53`).
- **Mineur** : l'API de classement renvoie l'identifiant Orqea des coéquipiers (`db.ts:251-256`) ; utile au front pour repérer « moi » mais un identifiant opaque côté serveur suffirait.

### 3.2 Export et suppression sur toutes les tables

Le schéma compte 6 tables. Couverture vérifiée :

| Table (`db.ts`) | Export (`exportUser`, `db.ts:387-411`) | Suppression (`deleteUser`, `db.ts:414-433`) |
|---|---|---|
| `sessions` (L55) | non (voir ci-dessous) | oui (L427) |
| `results` (L68) | oui | oui (L417) |
| `starts` (L80) | oui | oui (L418) |
| `challenge_starts` (L88) | oui | oui (L421-422, orphelins compris) |
| `feed` (L94) | oui | oui (L419) |
| `challenges` (L103) | oui (envoyés et répondus) | oui pour ceux envoyés (L420) ; réponses à des défis tiers effacées et défi remis en attente (L423-426) |

La suppression est transactionnelle, couvre toutes les équipes, supprime les sessions et vide le cookie (`app.ts:328-333`). Tests : `server/test/recette.test.ts:84-102`, `verified.test.ts:260-266`, `challenges-verified.test.ts:213-220`.

- **Mineur** : `sessions` n'est pas dans l'export (elle ne contient que nom affiché, équipe, dates et jeton scellé) ; à mentionner ou inclure (dates de connexion).
- **Mineur** : le nom d'un joueur supprimé peut subsister dans le champ libre `to_name` des défis d'autrui (`db.ts:110`).
- **Important** : aucun garde-fou ne force à couvrir une future table. Si une table est ajoutée sans mise à jour de `exportUser` et `deleteUser`, rien n'échoue. Un test qui lit `sqlite_master` et exige que chaque table portant une colonne utilisateur soit traitée éviterait la dérive.

### 3.3 Consentement, information, durée de conservation

- **Important** : pas d'information ni de consentement explicite à la première connexion (la règle commune exige « consentement explicite »). La politique de confidentialité n'est qu'un lien de pied de page (`src/main.ts:125-128`). Le cookie est strictement technique (pas de bannière nécessaire), mais le traitement des résultats, du fil et des défis visibles par l'équipe mérite un écran d'information au premier lancement et la base légale (exécution du service ou consentement) dans la politique.
- **Important** : conservation « jusqu'à la suppression de votre compte » (`legal.ts:55-57`) : aucune purge des comptes inactifs, les résultats et le fil sont gardés indéfiniment (seuls les départs de plus de 31 jours sont purgés, `app.ts:529`). Définir une durée (par exemple suppression après 12 mois sans connexion).
- **Mineur** : la politique ne cite pas les instants de départ (`starts`, `challenge_starts`) ni le nom de l'équipe parmi les données conservées (`legal.ts:41-43`).

### 3.4 Pages légales

- Mentions légales, confidentialité et CGU existent et sont publiques (`src/ui/legal.ts`, e2e `sans-session.spec.ts:100`).
- **Important** : l'adresse, le contact de l'éditeur et l'hébergeur sont « À compléter » (`legal.ts:16,20,58`), et les CGU se disent « provisoires » (`legal.ts:84-85`). Ces mentions sont obligatoires sur un produit public et ne peuvent pas être inventées : décision et données à fournir par Erwann (bloque l'ouverture publique, pas le développement).
- **Mineur** : le contact pour exercer les droits RGPD (et la possibilité de saisir la CNIL) ne figure pas dans la politique.

## 4. Accessibilité AA

Couverture existante : `e2e/accessibilite.spec.ts` (axe, thèmes clair et sombre, 1280 et 360 px : présentation, 3 pages légales, accueil, chaque jeu, résultat, Équipe) et `e2e/a11y.spec.ts` (clavier et focus visible sur l'accueil et sur le contrôle principal des 8 jeux), plus une partie d'Entracte au clavier seul. Tout est vert.

Constats et lacunes :

- **Important** : axe n'audite que l'état initial de chaque jeu (`accessibilite.spec.ts:47-55`). Ne sont pas audités : états en cours de partie (erreurs, indices de Sidequest, cartes appariées de Focus, cases signalées), écran « Raté », écrans de défi, overlay et toasts de progression des agents, états de chargement et d'erreur 422. Les couleurs portant un sens (indices de proximité, erreurs) doivent aussi avoir un indicateur non coloré.
- **Important** : Cadence (réflexe et rythme) et le chrono de Sprint sont des épreuves chronométrées sans alternative (WCAG 2.2.1 Réglage du délai, 2.5.x). Prévoir une option « mode détendu » (fenêtre de tolérance élargie ou sans pénalité) ou documenter l'exception. La version `prefers-reduced-motion` de Cadence remplace l'animation par un indicateur ● / ○ (`src/games/cadence/index.ts:30-39,83-86`), bon point.
- **Pas de Canvas** : aucun jeu n'utilise `<canvas>` (tout est en DOM), donc la lacune « canvas non accessible » ne s'applique pas ; les grilles utilisent `role="grid"`/`gridcell` ou `group` avec boutons (`entracte/index.ts:44,121-126`, `respire/index.ts:64,246-251`).
- Régions vives : présentes (`role="status"` sur Entracte, Pausa, Respire, Cadence, Sidequest, Focus ; `aria-live="polite"` sur Relais, Sprint, toasts et overlay Orqea : `src/orqea/ui.ts:37,49`). **Mineur** : pas de test automatisé qui vérifie que l'annonce de fin de partie ou d'erreur est effectivement émise.
- Mouvement réduit : règle globale qui coupe animations et transitions (`src/style.css:41-43`), plus les cas spécifiques Respire, Sprint, Cadence, toasts. Pas de test e2e avec `reducedMotion: 'reduce'`. **Mineur**.
- **Mineur** : le titre de document est statique (`index.html:6`, aucun `document.title` dans `src/`) : un changement de route (jeu, Équipe, page légale) n'est pas reflété dans l'onglet ni annoncé. Le focus est bien replacé sur `#app` à chaque rendu (`main.ts:63-69`).
- **Mineur** : le bouton Sons change à la fois son libellé et `aria-pressed` (`main.ts:111-115`), ce qui peut être lu deux fois (« Sons : activés, bouton à bascule, enfoncé »). Garder un libellé fixe avec `aria-pressed`.
- Non testé : zoom 200 % et reflow à 320 px, mode contraste élevé forcé (le CSS utilise `Canvas`/`Highlight`, ce qui est favorable).

## 5. Poids, fluidité mobile, couverture, unicité

### 5.1 Poids

- `dist/` : **0,21 Mo** (budget 5 Mo, soit 4 % du budget) ; JS 203 ko brut, 69 ko gzip ; aucune police ni image externe, sons synthétisés (WebAudio, `src/core/sound.ts`). Le contrôle `npm run check:size` est exécuté par la CI (`.github/workflows/ci.yml`).

### 5.2 Fluidité mobile et détection de capacités

- Rendu DOM uniquement, aucune 3D : la détection WebGL/FPS exigée pour les animations lourdes ne s'applique pas. Seule boucle lourde : `requestAnimationFrame` de Cadence, arrêtée à la fin (`cadence/index.ts:92,100-107`), et un `setInterval` de 500 ms pour le chrono (`main.ts:205`, nettoyé par `cleanup`). Le chrono se met en pause quand l'onglet est caché (`main.ts:208-213`), de même que l'interrogation des agents (`src/orqea/agents.ts:49,75-77`).
- Génération des puzzles, mesurée sur 60 jours (machine d'audit) : moyenne et maximum en ms : Respire 10,7 / **64,3**, Pausa 1,6 / 13,3, Entracte 1,7 / 12,2, Relais 1,8 / 8,0, les autres moins de 1 ms. Le pire cas (Respire) pourrait approcher 300 à 400 ms sur un mobile d'entrée de gamme, sur le fil principal. **Mineur**.
- **Mineur** : le serveur régénère aussi le puzzle (cache de 64 entrées, `verify.ts:67-77`) de façon synchrone ; la fenêtre de dates et l'exigence d'un départ bornent l'abus.
- **Mineur** : pas de mesure de fluidité réelle sur appareil (pas de test de performance mobile en CI).

### 5.3 Couverture de tests

- La couverture n'est pas configurée (aucun `coverage` dans `vite.config.ts`, paquet absent) : **Important** (une règle commune demande des tests pour la logique ; sans mesure on ne voit pas la dérive). Ajouter `@vitest/coverage-v8`, un seuil minimal et une étape CI.
- Estimation : 52 fichiers de test et 517 tests unitaires et serveur, plus 72 e2e. Tous les modules `logic.ts` des 8 jeux, tout `src/core`, `src/orqea` (sauf `client.ts`, `api.ts`, `connection.ts`, `mode.ts` couverts indirectement par e2e), `src/social` (sauf `ui.ts`, `backend.ts`, `store.ts`) et tout `server/src` (via harnais HTTP réel) sont exercés. Les fichiers les moins couverts en unitaire sont `src/main.ts` (466 lignes d'orchestration, couvert par e2e) et `src/social/ui.ts`.
- Typage : TypeScript strict avec `noUncheckedIndexedAccess` ; un seul `any`, justifié par commentaire (`src/core/game.ts:46-48`), conforme à la règle.

### 5.4 Unicité des solutions

Chaque jeu a une suite d'unicité sur `uniquenessDays` : **365 jours consécutifs** (règle : 100 minimum) à partir du 2027-01-01, `UNIQUENESS_DAYS` réglable (`src/core/uniqueness-days.ts`). Les 8 suites passent :

| Jeu | Test | Nature de la preuve |
|---|---|---|
| Entracte | `entracte/entracte.test.ts:17` | solveur, solution unique et conforme aux règles |
| Pausa | `pausa/logic.test.ts:29` | énumération indépendante du solveur : exactement 1 solution |
| Respire | `respire/logic.test.ts:33,42` | solveur confirmé par énumération sur 5x5, et deux jeux de graines |
| Sidequest | `sidequest/sidequest.test.ts:73` | mot valide, solution unique |
| Relais | `relais/relais.test.ts:46` | plus court chemin de 4 à 6 étapes, et unique |
| Sprint | `sprint/sprint.test.ts:12` | chaque carte a exactement une colonne |
| Focus | `focus/focus.test.ts:12` | disposition valide (`solve = 1`) |
| Cadence | `cadence/cadence.test.ts:20` | calendrier valide, solution unique |

- **Important** : la fenêtre testée par défaut commence le 2027-01-01, donc les puzzles réellement joués entre le 2026-12-09 et le 2026-12-31 ne sont pas couverts par la CI. Vérification manuelle faite pendant cet audit : 400 jours à partir du 2026-12-08 passent (16 fichiers, 135 tests). Corriger en démarrant la fenêtre à la date du jour de mise en service, ou en testant aussi les 31 jours précédant le 2027-01-01.
- **Mineur** : pour Focus et Sprint, « solution unique » est triviale ou structurelle (appariement, colonne unique par carte) et non une preuve de solveur ; c'est cohérent avec la nature du jeu, à le dire dans le README.

## 6. Écarts par rapport au cahier des charges et au contrat Orqea

### 6.1 Backlog (CLAUDE.md)

| Lot | État |
|---|---|
| P0 Socle (graine, chrono, sauvegarde, résultat partageable) | Fait : `src/core/{seed,timer,storage,result,session}.ts` |
| P0 Cinq premiers jeux, 100 graines, solution unique | Fait, **8 jeux** (365 graines chacun) |
| P0 Intégration Orqea (entrée, auth, overlay, notification) | Fait côté Interlude (jeton par fragment, session, `/api/agents`, overlay, toasts). Côté Orqea : dépend du dépôt Orqea (voir 6.2) |
| P1 Social (classement, séries, partage) | Fait : classement d'équipe, séries, fil |
| P1 Jeux 6 à 8 | Fait (Sprint, Relais, Focus, Cadence en plus) |
| P1 Identité (logo, charte, icônes, présentation) | Fait (`src/assets/logo.svg`, `theme.css`, `icons.ts`, page de présentation `gate.ts`) ; la validation par Fable n'est pas tracée dans le dépôt |
| P2 Défi entre deux membres | Fait, avec défis vérifiés par le serveur |

### 6.2 Principes

- Un puzzle par jeu et par jour, graine quotidienne UTC, identique pour l'équipe : conforme (`seed.ts`, tests de bascule `day-switch`).
- DOM et Canvas 2D uniquement, moins de 5 Mo : conforme (0,21 Mo).
- Sons doux désactivables, désactivés par défaut : conforme (`sound.ts:1,9-14`).
- **Important** : le jeu « Demo » (gabarit) figure dans le registre de production (`src/games/index.ts:16`) et dans `GAME_IDS` (`server/src/games.ts:3`). Il apparaît parmi « Les jeux du jour », compte dans le classement et dans les séries, et se résout en neuf essais sans plancher de temps (`verify.ts:32`, `demo.ts`). Cela fausse le classement et permet d'entretenir une série en quelques secondes. Le retirer du build de production, en le gardant pour les e2e.
- **Mineur** : la notification « tâche terminée » est un toast dans la page, suspendue quand l'onglet est caché (`agents.ts:49,75-77`) ; pas d'API Notification du navigateur. Acceptable tant qu'il s'agit de jouer dans l'onglet, à documenter.

### 6.3 Intégrité : solution du jour calculable

- **Important** : les puzzles sont générés côté client à partir d'une graine publique (`dailySeed(gameId, jour)`, `src/core/seed.ts:23-25`) et le même code est servi à tous (y compris sans session, voir 2.1). N'importe qui peut donc calculer la solution du jour, puis la soumettre après le plancher de plausibilité. Le README reconnaît cette limite. Une graine secrète côté serveur changerait l'architecture (le front ne pourrait plus générer hors ligne) : décision à arbitrer par Fable.

### 6.4 Contrat Orqea (`CONTRAT_ORQEA.md`)

Conforme sur : liaison par fragment `#orqea_token` effacé aussitôt, `POST /api/session`, session de 12 h en cookie `HttpOnly`, jeton scellé AES-256-GCM, routes `/me` et `/agents` avec schémas zod identiques (`server/src/orqea.ts:230-242`), délai de 5 s, aucune redirection, 256 Kio, 401/403 qui terminent la session, revalidation toutes les 5 min avec disponibilité d'abord, `/health` public, export et suppression, CSP `default-src 'self'`.

Écarts :
- **Mineur** : incohérence interne du contrat : `user.id` « 1..200 » au §3 contre « 1..128 caractères imprimables » au §8 ; le serveur applique 128 (`orqea.ts:224-228`). Harmoniser le texte.
- **Mineur** : `.env.example:27` autorise le cadrage par Orqea, contraire au §1 et §6 (voir 2.5).
- **Mineur** : le contrat dit que le serveur « conserve le jeton » pour `/agents` ; le front appelle `/api/agents` toutes les 10 s par onglet, soit 6 appels Orqea par minute et par onglet actif (la limite utilisateur de 60/min tient, mais plusieurs onglets multiplient la charge). La charge est annoncée (« environ un appel /me par session toutes les 5 min ») sans mentionner `/agents` ; à préciser pour l'équipe Orqea.
- Dépendances côté Orqea (entrée de catalogue, portée `interlude`, routes, choix de l'équipe : §8 du contrat) : hors dépôt, non vérifiables ici.

## 7. Correctifs appliqués dans cette carte

Aucun point Bloquant : aucun correctif de code. Ce document est le seul changement.

## 8. Sous-cartes proposées

1. **Compléter les pages légales** : renseigner éditeur, adresse, contact, hébergeur, contact RGPD et CNIL, et lever le statut « provisoire » des CGU (nécessite les informations d'Erwann, bloque l'ouverture publique).
2. **Retirer le jeu Demo de la production** : exclure Demo du registre et de `GAME_IDS` en production (le garder pour les e2e) afin d'éviter le classement et les séries triviaux.
3. **Information et rétention RGPD** : écran d'information au premier lancement, base légale dans la politique, durée de conservation et purge des comptes inactifs, mention des départs et du nom d'équipe.
4. **Garde-fou RGPD par table** : test qui lit `sqlite_master` et échoue si une table portant une colonne utilisateur n'est pas couverte par `exportUser` et `deleteUser` ; ajouter `sessions` à l'export.
5. **Unicité sur les jours réellement joués** : commencer la fenêtre de `uniqueness-days.ts` au 2026-12-08 (ou ajouter les 31 jours précédant le 2027-01-01).
6. **Couverture de tests mesurée** : ajouter `@vitest/coverage-v8`, un seuil minimal et une étape CI, puis combler `src/main.ts` et `src/social/ui.ts`.
7. **Accessibilité en cours de partie** : étendre les audits axe aux états de jeu (erreur, victoire, échec, défi, overlay et toasts), ajouter un test `reducedMotion`, et vérifier qu'aucun sens ne repose sur la seule couleur.
8. **Mode détendu pour Cadence et Sprint** : tolérance élargie ou chrono sans pénalité, pour respecter WCAG 2.2.1, et mettre à jour `document.title` à chaque route.
9. **Intégrité du classement** : arbitrage de Fable sur une graine secrète côté serveur (ou un autre durcissement) face à la solution du jour calculable par n'importe qui.
10. **Durcissement serveur mineur** : `try/catch` du balayage périodique, validation du charset du jeton, avertissement si `TRUST_PROXY=false` derrière un proxy, vérification de l'entropie de `SESSION_SECRET`, aligner `FRAME_ANCESTORS` de `.env.example` sur le contrat, harmoniser la longueur de `user.id` dans le contrat.
