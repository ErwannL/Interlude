# Remise d'Interlude (cartes 292 puis 297)

État au 10 décembre 2026 (carte 297, lot de clôture). Le gros de la remise date du 9 décembre, commit `587aab8` de la branche `claude/epic-tesla-fsj06j` ; les lots faits depuis sont listés au §1 bis. CI verte sur `587aab8` : [run 48421301417](https://github.com/ErwannL/Interlude/actions/runs/48421301417) (workflow [`ci.yml`](../.github/workflows/ci.yml) : lint, typecheck, tests avec couverture, build, taille, e2e, image Docker). Recette indépendante du même commit, en local : lint propre, 815 tests unitaires et serveur verts, build et `check:size` OK (0,38 Mo pour 5 Mo), 120 e2e verts en environnement isolé (sans réseau), plus 28 e2e mobiles dont 390 px.

## 1. Livré

| Sujet (cartes) | Contenu | Preuve |
|---|---|---|
| Socle (180) | graine quotidienne UTC, chrono, sauvegarde de reprise, résultat partageable | [`src/core/`](../src/core) |
| 10 jeux (181, 184, 260, 301) | Pausa, Respire, Entracte, Sidequest, Sprint, Relais, Focus, Cadence, Esquisse, Passerelles. Générateur et solveur par jeu ; unicité de la solution testée sur **365 graines consécutives** (du 2026-12-08 au 2027-12-07) pour chacun | [`src/games/`](../src/games), [`uniqueness-days.ts`](../src/core/uniqueness-days.ts) |
| Quatre jeux réinventés (301) | Pausa (pupitres d'orchestre), Entracte (partition ♩/♪), Respire (souffle avec pauses et virages), Sidequest (température alphabétique) ; solveurs et tests d'unicité refaits | [`pausa`](../src/games/pausa), [`entracte`](../src/games/entracte), [`respire`](../src/games/respire), [`sidequest`](../src/games/sidequest) |
| Direction artistique « Entracte » (300, 290, 310) | thème **sombre par défaut** (clair par bouton), police Fraunces, programme du jour, emblèmes, pièces en SVG, plateaux en relief, reflet de victoire. Contrastes AA testés sur chaque paire de jetons, clair et sombre | [`theme.css`](../src/theme.css), [`theme.test.ts`](../src/theme.test.ts) |
| Français / anglais (289) | FR par défaut, détection du navigateur, bascule FR/EN ; la **notice d'information et les pages légales restent en français** (résumé anglais en tête) ; guides FR et EN | [`src/i18n/`](../src/i18n), [`guide-utilisateur.md`](guide-utilisateur.md), [`user-guide.md`](user-guide.md) |
| Saisons et badges (261) | saison = mois UTC, points 10/7/5/2, 4 badges, calculés à la demande (aucune table) | [`server/src/season.ts`](../server/src/season.ts), [README](../README.md#saisons-et-badges) |
| Serveur (218, 230 à 233) | sessions, API d'équipe, SQLite, classement vérifié (solution rejouée, temps mesuré par le serveur), défis vérifiés, compte Orqea obligatoire | [`server/`](../server), [README](../README.md#classement-vérifié) |
| RGPD (276) | notice acceptée à la première connexion (version 2), export, suppression, purge à 12 mois, garde-fou par table | [`consent.ts`](../server/src/consent.ts), [`rgpd-tables.test.ts`](../server/test/rgpd-tables.test.ts) |
| Accessibilité (236, 275) | axe (clair et sombre, 1280 et 360 px, en jeu), clavier, parcours complets au clavier seul sur les **10 jeux** ([`clavier.spec.ts`](../e2e/clavier.spec.ts), Entracte dans [`entracte.spec.ts`](../e2e/entracte.spec.ts)), mouvement réduit, mode détendu Cadence et Sprint | [`e2e/accessibilite*.spec.ts`](../e2e) |
| Mobile (recette) | aucun défilement horizontal sur tous les écrans à 360 et 390 px | [`e2e/recette.spec.ts`](../e2e/recette.spec.ts) |
| Rien de public (270) | voir §5 | [`gate.ts`](../server/src/gate.ts), [`gate.test.ts`](../server/test/gate.test.ts) |
| Déploiement (231) | image Docker, `compose.yaml`, guide de mise en service | [README](../README.md#guide-de-mise-en-service), [`Dockerfile`](../Dockerfile) |
| Démo (253, 291) | parcours vidéo et captures, **lancement manuel** | [`demo/DEMO.md`](../demo/DEMO.md), [`demo.yml`](../.github/workflows/demo.yml) |
| Audit (256) | aucun point bloquant ; 10 points Important, traités sauf ceux de §2 | [`audit-phase2.md`](audit-phase2.md) |

## 1 bis. Lots faits depuis la carte 292

- **Parcours au clavier seul** : Pausa, Respire et Sidequest d'abord, puis Sprint, Relais, Focus, Cadence, Esquisse et Passerelles (carte 297). **La couverture clavier est désormais complète : 10 jeux sur 10.** Tab, flèches, Entrée, Espace et saisie seulement ; la solution vient des solveurs du dépôt et chaque test attend le plancher de temps du serveur. Cadence, jeu de réflexe, se joue en mode détendu (rythme ralenti, fenêtres élargies), avec de vrais appuis sur Espace cadencés depuis la page. Aucun défaut d'accessibilité n'a été trouvé : aucun jeu n'a eu besoin de correctif.
- **Notifications (carte 330)** : notification système en option, carillon, pastille dans le titre (§2).
- **Firefox et WebKit en CI (carte 340)** : job `e2e-navigateurs` sur le sous-ensemble `@multi` ; WebKit tourne en mouvement réduit, limite connue (§3).
- **Limiteur de débit SQLite (carte 350)** : persistant, clés hachées (§2).
- **Lot de clôture (carte 297)** : couverture clavier des 10 jeux et cette remise mise à jour.

## 2. Ne fonctionne pas encore

- **Pages légales incomplètes** : adresse, contact et hébergeur valent « À compléter » ; les CGU sont « provisoires » ([`legal.ts`](../src/ui/legal.ts)). Bloque toute ouverture au public.
- **Solution du jour calculable** : puzzles générés côté client à partir d'une graine publique, donc quiconque lit le code peut calculer la solution ; seul un plancher de temps limite la triche ([audit §6.3](audit-phase2.md), [`verify.ts`](../server/src/verify.ts)). Arbitrage de Fable attendu.
- **Notification de fin de tâche** : toast dans la page, plus (en option, case « Me prévenir même si l'onglet est en arrière-plan » dans le panneau des agents) notification système du navigateur quand l'onglet est caché, carillon doux si les sons sont activés, et pastille « (n) » dans le titre jusqu'au retour sur l'onglet ([`notifications.ts`](../src/orqea/notifications.ts)). Limites : permission demandée au seul clic sur la case, choix gardé en localStorage ; sans API Notification ou si refusée, seule la pastille reste ; en mode jeton l'interrogation des agents continue onglet caché (et seulement alors) ; en mode iframe, tout dépend des messages de l'hôte. Éprouvé en CI sur Firefox et WebKit (sous-ensemble de fumée) mais ni sur un vrai Safari, ni sur un vrai téléphone, ni avec un vrai Orqea.
- **Limiteur de débit** : adossé à SQLite (table `rate_limits`, fenêtre fixe d'une minute par clé et par route, upsert atomique, clés hachées en HMAC avec `SESSION_SECRET`, purge périodique) : il survit au redémarrage et quelques instances partageant un même fichier SQLite sont couvertes. Un vrai multi-hôte (fichier non partagé) exigerait Redis ou équivalent. Sans `TRUST_PROXY=true` derrière le reverse proxy, tous les joueurs partagent un seau d'IP.
- Mode iframe : optionnel, inactif, non retenu par le contrat.

## 3. Jamais essayé pour de vrai

**Rien de ceci n'a jamais été essayé pour de vrai : un vrai Orqea, un vrai Safari, un vrai iPhone.** Tout le côté Orqea est simulé. Aucun Orqea réel n'a jamais appelé ni été appelé par Interlude : les e2e et la démo utilisent un faux Orqea ([`fake-orqea-server.mjs`](../e2e/fake-orqea-server.mjs), [`fake-orqea.ts`](../server/test/fake-orqea.ts)) bâti d'après [`CONTRAT_ORQEA.md`](../CONTRAT_ORQEA.md). Donc non éprouvés : la liaison par jeton `#orqea_token`, la portée `interlude`, `/me` et `/agents` réels, le choix de l'équipe (= tableau, provisoire), la révocation de jeton. Jamais tentés non plus : un déploiement réel (Docker testé en CI seulement : build et `/health`), HTTPS et reverse proxy réels, une charge réelle, un vrai Safari et un vrai iPhone (Firefox et WebKit ne tournent qu'en CI, sur le sous-ensemble de fumée `@multi`), la démo vidéo en CI.

### Navigateurs (carte 340)

- Limite connue : en CI, les projets WebKit tournent en mouvement réduit (`reducedMotion: reduce`), car avec les animations un élément du parcours anglais ne devenait jamais « stable » pour Playwright. Les animations sous Safari restent à vérifier sur un vrai appareil.

- Le job CI `e2e-navigateurs` ([`ci.yml`](../.github/workflows/ci.yml)) installe Firefox et WebKit puis exécute, sur les projets Playwright `firefox`, `webkit` et `webkit-mobile` (iPhone 13), seulement les tests marqués `@multi` : accueil, ouverture des 10 jeux, Pausa, Respire et Focus au clavier, partie d'Entracte et résultat, Équipe, consentement, bascule FR/EN ([`navigateurs.spec.ts`](../e2e/navigateurs.spec.ts) et parcours balisés). La suite complète reste sur Chromium (`npm run test:e2e`). Ces projets n'ont pas pu être lancés en local (seul Chromium y est installé) : leur premier passage aura lieu en CI.
- Replis ajoutés ([`compat.ts`](../src/core/compat.ts), CSS) : `webkitAudioContext`, `AbortSignal.timeout`, `Object.hasOwn`, `Notification.requestPermission` à rappel (Safari avant 15.4), `:has()` remplacé par une classe (Firefox avant 121), `color-mix()` avec valeurs de repli.
- **Toujours non testés** : un vrai Safari (macOS), un vrai iPhone (WebKit de Playwright n'est pas Safari : barre d'adresse, audio, notifications, PWA).

## 4. État de la branche

- **La branche `main` existe.** Elle est mise à jour à chaque lot vert et correspond actuellement à la branche de session `claude/epic-tesla-fsj06j`. Il reste à la définir comme branche par défaut dans GitHub (§6) et à nettoyer les branches de lots fusionnées (une quarantaine).
- Les branches de lot (dont `lot/297-cloture`) sont locales et non poussées ; rien n'est publié. Workflows : seulement `ci.yml` (push et PR) et `demo.yml` (`workflow_dispatch`). Aucun déploiement ni publication.

## 5. Rien de public (vérifié)

[`.github/workflows`](../.github/workflows) ne contient que `ci.yml` et `demo.yml` ; aucune occurrence de pages, deploy ou publish. `X-Robots-Tag: noindex, nofollow` sur toute réponse, `<meta name="robots">` sur toute page ([`index.html`](../index.html), [`gate.ts`](../server/src/gate.ts)), [`robots.txt`](../public/robots.txt) = `Disallow: /`. Sans session : écran « Interlude s'ouvre depuis Orqea » (200 sur `/`, 401 ailleurs), plus `/mentions-legales`, `/confidentialite`, `/cgu`, `/robots.txt`, `/health` ; toute route d'API répond 401 ([`gate.test.ts`](../server/test/gate.test.ts), [`sans-session.spec.ts`](../e2e/sans-session.spec.ts)).

## 6. À faire, dans l'ordre

1. **Agent Orqea** : implémenter la checklist du [§8 de `CONTRAT_ORQEA.md`](../CONTRAT_ORQEA.md) (entrée de catalogue, portée `interlude`, routes `/me` et `/agents`, règle de choix de l'équipe, droits, tuile, `INTERLUDE_PUBLIC_URL`).
2. **Erwann** : définir `main` comme branche par défaut dans GitHub (Settings, Branches) ; supprimer ensuite les branches de lots fusionnées.
3. **Erwann** : fournir les informations légales (adresse, contact, hébergeur, contact RGPD), à reporter dans [`legal.ts`](../src/ui/legal.ts) ; relire les CGU. Si le fond de la notice change, incrémenter `NOTICE_VERSION`.
4. **Erwann et agent Orqea** : héberger Interlude à côté d'Orqea ([guide](../README.md#guide-de-mise-en-service) : `SESSION_SECRET`, `COOKIE_SECURE=true`, `TRUST_PROXY=true`, `ORQEA_API_URL`, `ORQEA_APP_URL`), puis tester **une vraie liaison** de bout en bout.
5. **Fable** : trancher la solution du jour calculable (§2) et confirmer l'équipe = tableau.
6. Essais manuels sur un vrai Safari et sur un vrai iPhone (Firefox et WebKit sont déjà couverts en CI par la fumée).

## 7. Décisions prises

- Interlude est un module interne : compte Orqea obligatoire, aucune page publique, aucune indexation (carte 270, 233).
- Équipe = tableau Orqea (`board.id`) : **provisoire** ([contrat §4](../CONTRAT_ORQEA.md)).
- Thème sombre par défaut pour tous ; clair uniquement par bouton.
- Français de référence ; anglais en option ; notice d'information et pages légales toujours en français.
- Saison = mois UTC rattaché à la date du puzzle ; points 10/7/5/2 ; résultats détendus jamais classés (carte 261, provisoire).
- Classement sans confiance envers le navigateur : solution rejouée, temps mesuré par le serveur.
- Purge des comptes inactifs à 12 mois (provisoire) ; jeu Demo retiré de la production.
- Démo et workflows : manuels uniquement, rien ne se publie seul.
