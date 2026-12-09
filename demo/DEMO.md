# Démo d'Interlude (carte Orqea 253)

Une vidéo 1280×720 (webm et MP4), des captures d'écran et une planche contact d'un parcours guidé d'Interlude. **Tout est simulé** : le vrai serveur Interlude tourne avec le faux Orqea des tests e2e (`e2e/fake-orqea-server.mjs`). Aucun Orqea réel, aucun secret, aucune donnée réelle. Les puzzles sont ceux du jour (graine quotidienne) et sont résolus avec les générateurs et solveurs de `src/games/*/logic.ts`, jamais avec des solutions écrites en dur.

Rien dans `src/` ni `server/` n'est modifié par la démo : elle vit dans `demo/` (`demo.spec.ts`, `playwright.config.ts`). Elle n'est **pas** lancée par `npm run test:e2e` ni par la CI (le `testDir` de `playwright.config.ts` est `e2e`).

## Lancer en local

```bash
npm ci
npx playwright install chromium   # une fois ; inutile si PW_CHROMIUM_PATH ou /opt/pw-browsers/chromium existe
npm run demo
```

`npm run demo` construit le front et le serveur, démarre le vrai serveur Interlude (`http://localhost:4173`, base SQLite jetable) et le faux Orqea (4177 et 4178), puis déroule le parcours. Compter environ 3 minutes : la vidéo est volontairement lente, et le serveur impose un temps minimum par jeu (planchers de `server/src/verify.ts`) sous lequel une victoire serait refusée.

Résultats dans `demo/out/` (ignoré par git) :

- `demo/out/interlude-demo.webm` : la vidéo ;
- `demo/out/interlude-demo.mp4` : la même vidéo en H.264, yuv420p, `faststart` (encodée avec `ffmpeg`, à installer : `apt install ffmpeg` ; variable `FFMPEG` pour pointer un autre binaire) ;
- `demo/out/planche.png` : planche contact de toutes les captures (hors pleines pages), pour un coup d'œil rapide ;
- `demo/out/screenshots/NN-nom.png` : les captures, numérotées dans l'ordre du parcours.

Variables utiles : `PW_CHROMIUM_PATH` (Chromium préinstallé), `FFMPEG` (binaire ffmpeg). Si les serveurs des e2e tournent déjà sur 4173 et 4177/4178, ils sont réutilisés hors CI.

## Lancer depuis GitHub Actions

Onglet Actions, workflow **Démo**, « Run workflow » (déclenchement manuel uniquement, `workflow_dispatch`). À la fin, télécharger l'artefact **interlude-demo** (MP4, webm, planche, captures ; conservé 14 jours). Le workflow installe Node 22 et Chromium comme `ci.yml`, ffmpeg s'il manque, puis exécute `npm run demo`.

## Contenu des captures et de la vidéo

La vidéo suit le parcours dans l'ordre : écran sans session, arrivée depuis Orqea, les 10 jeux, badges, partage, défi, équipe, pages légales, déconnexion ; puis, hors vidéo, le mode détendu, le thème sombre et le mobile.

| Capture (dans `demo/out/screenshots/`) | Ce qu'elle montre |
|---|---|
| `sans-session`, `sans-session-pleine-page` | Écran « Interlude s'ouvre depuis Orqea » (carte 270) : visiteur sans session, nom, une phrase, bouton « Ouvrir Orqea », liens légaux ; aucun jeu, aucune présentation |
| `sans-session-confidentialite` | Page légale lisible sans session |
| `notice-premiere-connexion` | Notice d'information de première connexion (après l'échange du jeton par l'écran sans session) |
| `arrivee-orqea-accueil` | Arrivée par `#orqea_token=…` : « Connecté via Orqea », nom et équipe venus d'Orqea, liste des jeux, overlay de progression des agents |
| `jeu-<jeu>-initial` | Écran de départ de chacun des 10 jeux : Pausa, Respire, Entracte, Sidequest, Sprint, Relais, Focus, Cadence, Esquisse, Passerelles |
| `jeu-<jeu>-en-cours` | Partie en cours, résolue pas à pas par le solveur |
| `jeu-<jeu>-resolu` | Écran de résultat après la victoire (accepté par le serveur) : texte partageable, classement du jour, série, partage et défi |
| `resultat-partage` | Résultat publié dans l'espace d'équipe |
| `defi-cree` | Défi créé depuis le résultat de Sprint, avec le lien à envoyer |
| `defi-recu-coequipier`, `defi-verdict` | Le coéquipier (deuxième compte simulé de la même équipe) ouvre le lien, joue la même grille, voit le verdict |
| `resultat-badge-tous-les-jeux` | Résultat du 10e jeu : annonce du badge « Tous les jeux du jour » |
| `accueil-10-jeux-resolus` | Accueil avec les 10 jeux terminés |
| `equipe-classement-serie`, `equipe-pleine-page`, `equipe-defis` | Espace Équipe : classement du jour par jeu, série de jours, fil d'équipe, défis |
| `saison-classement-2-joueurs` | Classement de la saison du mois avec deux joueurs (Alice, Bob) |
| `badges-obtenus` | « Mes badges » d'Alice : « Tous les jeux du jour » et « Premier de l'équipe » (obtenu grâce au résultat plus lent de Bob) |
| `detendu-accueil`, `detendu-cadence-initial`, `detendu-cadence-en-cours`, `detendu-cadence-resultat` | Mode détendu coché, Cadence au rythme ralenti, résultat non classé (Bob) |
| `sombre-accueil`, `sombre-jeu-focus`, `sombre-equipe` | Thème sombre (`prefers-color-scheme: dark`) : accueil, Focus en cours, Équipe |
| `mobile-accueil`, `mobile-overlay-agents-orqea`, `mobile-jeu-entracte-initial`, `mobile-jeu-entracte-en-cours`, `mobile-resultat`, `mobile-equipe` | Mobile 360×780 (tactile) : accueil, overlay « Agents Orqea » déplié, Entracte, résultat, Équipe |
| `mentions-legales` | Page légale publique (provisoire) |
| `deconnecte-sans-session` | Après « Se déconnecter » et rechargement : l'écran sans session servi par le serveur |

Le préfixe numérique (`01-`, `02-`…) donne l'ordre d'apparition.

Notes de pilotage : Cadence (y compris en mode détendu, au rythme ralenti) est le seul jeu où les taps partent de la page elle-même, calés sur le calendrier du jour (la latence de Playwright ferait sortir des fenêtres de ±140 ms). Les jeux avec plancher serveur (valeurs de `MIN_SOLVE_MS` dans `server/src/verify.ts`, importées par la démo : Entracte 10 s, Pausa 8 s, Respire 6 s, Focus 6 s, Esquisse 12 s, Passerelles 8 s, Sprint 1 s par carte, Sidequest 4 s par essai, Relais 3 s par étape) attendent avant le dernier geste.

## Ce qui ne marche pas encore

À dire franchement avant de montrer la démo :

- **Le côté Orqea réel n'existe pas encore.** La démo n'utilise que le faux Orqea des tests. Tout ce que `CONTRAT_ORQEA.md` §8 demande à l'agent Orqea reste à faire : entrée de catalogue `interlude`, portée de jeton `interlude`, routes `GET /api/apps/interlude/me` et `/agents`, droits d'accès, tuile et logo, `INTERLUDE_PUBLIC_URL`. Tant que ce n'est pas fait, on ne peut pas lancer Interlude depuis la vraie application Orqea.
- **Le choix de l'équipe est provisoire** : équipe = tableau Orqea (`team.id = board.id`), règle de choix du « tableau courant » à fixer côté Orqea (`CONTRAT_ORQEA.md` §4).
- **Les notifications de fin de tâche dépendent d'une route à créer** : Orqea n'émet pas d'événement « run d'agent terminé » ; Interlude interroge `/agents` (polling). Dans la démo, l'overlay et la notification sont alimentés par le faux Orqea.
- **Le mode iframe ne fonctionne qu'entre sites identiques** (même site hôte/Interlude) : le cookie de session est `SameSite=Strict`. Il est inactif par défaut ; le contrat retient l'ouverture dans le même onglet. La démo n'utilise pas ce mode.
- **Un bot patient est accepté.** Le serveur rejoue le journal des coups et impose un temps minimum, mais il ne peut pas prouver qu'un humain a joué : un script qui appelle `start`, résout avec le solveur, attend le plancher puis soumet est accepté (c'est exactement ce que fait cette démo). Les puzzles du jour sont publics (graine connue).
- **Pages légales à compléter** : dans les mentions légales, l'adresse, le contact et l'hébergeur sont marqués « À compléter » (à renseigner avant l'ouverture publique). La politique de confidentialité et les CGU sont provisoires.
- **Déploiement non réalisé** : l'hébergement (VM Oracle à côté d'Orqea, reverse proxy HTTPS, `SESSION_SECRET`, volume de données) reste à faire ; `VITE_ORQEA_APP_URL` vaut `https://app.orqea.example` dans la démo (adresse fictive : le lien « Ouvrir Orqea » ne mène nulle part).
- **Côté démo** : le Chromium doit être disponible, la durée est longue (planchers du serveur), et la démo s'appuie sur la date UTC du jour : un lancement autour de minuit UTC peut échouer (le puzzle change en cours de route).
