# CLAUDE.md — Chantier 48h · Projet Interlude

> Extrait du « Cahier des charges — Chantier 48h » (8 → 10 décembre 2026).
> Contient : Organisation des agents, Protocole Orqea, Règles communes, Projet : Interlude.

## Organisation des agents

Fable dirige, Opus découpe, Sonnet façonne, Haiku vérifie, et la CI tranche.

| Rôle | Modèle | Où il tourne | Responsabilités | Interdits |
|---|---|---|---|---|
| Orchestrateur | Fable | Tâche planifiée toutes les heures | Lire le tableau Orqea, prioriser, répondre aux questions, arbitrer les sujets inter-projets, créer ou reporter des cartes | Écrire du code |
| Chef de projet | Opus (×4) | 1 session Claude Code web par repo | Découper son projet en lots, lancer les sous-agents, relire, valider, merger, rapporter dans Orqea | Toucher aux repos des autres projets |
| Développeur | Sonnet (sous-agent) | Dans la session Opus | Coder un lot et ses tests sur une branche dédiée | Merger, changer l'architecture sans accord |
| Vérificateur | Haiku (sous-agent) | Dans la session Opus | Lancer tests, lint, build, contrôler la checklist du lot, rendre un rapport court | Corriger le code lui-même |
| Juge final | CI (GitHub Actions) | Sur chaque PR | Tests, lint, build obligatoirement verts avant merge | Aucun contournement |

**Cycle d'un lot :**

1. Opus prend une carte Orqea et la découpe en lots de moins de 2 h chacun.
2. Sonnet code le lot sur `feat/<carte>` avec ses tests.
3. Haiku vérifie et rend « OK » ou la liste des écarts.
4. En cas d'écart, retour à Sonnet, avec 3 allers-retours au maximum, puis escalade à Opus.
5. Opus relit le diff, merge si la CI est verte, puis met la carte à jour.

**Escalade :** si un choix touche un autre projet, l'argent, la sécurité ou le juridique, Opus passe la carte en « Bloqué : Fable ». Si Fable ne peut pas trancher, il la passe en « Bloqué : humain ».

## Protocole Orqea

Le tableau « Chantier 48h » est la seule source de vérité. Tout statut, toute question et toute décision y est écrit.

**Colonnes :** À faire → En cours → En vérification → Fait, plus deux colonnes de blocage : « Bloqué : Fable » et « Bloqué : humain ».

**Étiquettes :** `filon`, `interlude`, `manga`, `kalyos`, `inter-projets`, et une priorité P0 / P1 / P2.

**Règles :**

- Seul Fable crée les cartes de premier niveau. Chaque Opus peut créer des sous-cartes dans son propre projet.
- Un Opus ne déplace que les cartes de son étiquette.
- Après chaque lot mergé, Opus commente la carte avec ce format :

```
**Lot :** <nom>  |  **PR :** <lien>  |  **CI :** verte
**Fait :** <1-3 lignes>
**Reste :** <1-2 lignes>
**Question pour Fable :** <ou « aucune »>
```

- Fable répond en commentaire, en commençant par `DÉCISION :` ou `PRIORITÉ :`. Avant chaque nouveau lot, Opus relit les commentaires de ses cartes.
- Une carte en « Bloqué : humain » porte une question fermée, avec 2 ou 3 options et une recommandation, pour qu'Erwann réponde en une ligne depuis son téléphone.
- Toutes les 6 h, Fable publie sur une carte `Point d'étape` un résumé : avancement par projet en %, risques, réaffectations.

**Plan B (si le connecteur Orqea manque dans Claude Code web) :** chaque repo tient un `STATUS.md` au même format. Fable le lit sur GitHub et répond dans `DECISIONS.md`.

## Règles communes

Ces règles s'appliquent aux 4 projets et sont recopiées dans chaque `CLAUDE.md`.

**Qualité**

- TypeScript strict partout où c'est possible. Pas de `any` sans commentaire justificatif.
- Chaque lot livre ses tests : unitaires pour la logique, e2e (Playwright) pour les parcours clés.
- La CI GitHub Actions est obligatoire : lint, tests, build. On ne merge jamais avec une CI rouge.
- Commits conventionnels (`feat:`, `fix:`, `test:`, `docs:`). Une PR par lot.
- Un README à jour à chaque fin de jalon : installation, variables d'environnement, déploiement.

**Sécurité**

- Aucun secret dans le code. Uniquement des `.env.example` et les secrets du déploiement.
- Toutes les entrées sont validées côté serveur (zod ou équivalent), les requêtes sont paramétrées et les routes sensibles ont un rate limiting.
- Mots de passe hachés (argon2 ou bcrypt), sessions sécurisées, contrôle d'accès vérifié côté serveur.
- Les clés d'API IA restent côté serveur, avec un quota par utilisateur.

**RGPD**

- Données personnelles minimales, consentement explicite, export et suppression du compte disponibles.
- Les CV et documents importés sont chiffrés au repos. On ne s'en sert jamais pour entraîner un modèle sans accord explicite.
- Mentions légales, politique de confidentialité et CGU/CGV sur chaque produit public.

**Compatibilité**

- Cibles : les navigateurs des 5 dernières années (Chrome, Edge, Firefox, Safari), avec un mode dégradé au-delà.
- Toute 3D ou animation lourde détecte les capacités (WebGL, FPS, `prefers-reduced-motion`) et bascule en version légère.
- Responsive mobile obligatoire. Accessibilité : contrastes AA, navigation clavier.

**Exécution**

- Tout tourne dans le cloud (sessions Claude Code web, CI, hébergeurs). Rien ne dépend du PC d'Erwann.
- Le déploiement suit ce qu'utilise déjà chaque repo. À défaut, Fable choisit et l'inscrit dans Orqea.

## Projet : Interlude

Interlude est l'espace de mini-jeux d'Orqea : *« Détendez-vous pendant que vos agents traitent vos tâches. »* Il propose 5 à 10 puzzles quotidiens courts, dans l'esprit LinkedIn Games, avec une couche sociale d'équipe façon Discord Activities.

**Principes**

- Un puzzle par jeu et par jour, le même pour toute l'équipe, résolu en 2 à 5 minutes.
- Rendu en DOM et Canvas 2D uniquement, sans dépendance 3D. Moins de 5 Mo au total, fluide sur un vieux PC et sur mobile.
- Puzzles générés par algorithme à partir d'une graine quotidienne, avec un solveur qui garantit une solution unique.
- Identité propre : logo Interlude en SVG, charte (couleurs, typo, sons doux désactivables), un nom et une icône par jeu.

**Jeux (8 visés, 5 au minimum)**

| Nom | Type | Principe |
|---|---|---|
| Pausa | Logique de placement | Installer des pupitres d'orchestre sur une grille : un par ligne, colonne et section, jamais voisins, avec des sièges à chiffre qui comptent les pupitres voisins |
| Respire | Chemin | Tracer un souffle par des repères numérotés en un seul chemin qui couvre la grille, tout droit sur les pauses, en virage sur les virages |
| Entracte | Binaire | Remplir la grille de deux notes (♩ ♪) sans trois identiques alignés, selon le nombre de ♩ affiché en bordure de chaque ligne et colonne |
| Sidequest | Mots | Trouver un mot caché en huit essais, avec une température alphabétique (brûlant à glacial) et une direction avant/après |
| Sprint | Tri rapide | Ranger des cartes de tâches dans la bonne colonne du kanban le plus vite possible |
| Relais | Mots en chaîne | Passer d'un mot à un autre en changeant une lettre à la fois |
| Focus | Mémoire | Retrouver des paires de cartes dans un minimum de coups |
| Cadence | Réflexe et rythme | Taper au bon moment sur une séquence qui accélère |

**Backlog**

| Prio | Lot | Critère de fin |
|---|---|---|
| P0 | Socle : moteur de graine quotidienne, chrono, sauvegarde de progression, écran de résultat partageable | Utilisé par tous les jeux |
| P0 | Les 5 premiers jeux, chacun avec générateur, solveur et tests d'unicité de solution | 100 graines testées par jeu, toutes avec une solution unique |
| P0 | Intégration Orqea : entrée « Interlude » dans l'app, auth Orqea, overlay de progression des agents, notification quand une tâche se termine | Lancement d'un jeu depuis Orqea sans nouvelle connexion |
| P1 | Social : classement d'équipe du jour, séries de jours, résultat partagé dans l'espace d'équipe | Classement visible par équipe |
| P1 | Jeux 6 à 8 | Mêmes critères que les jeux P0 |
| P1 | Identité : logo, charte, icônes, page de présentation | Validée par Fable |
| P2 | Mode défi entre deux membres | Défi envoyé et reçu |

**Dépendance :** demander à Fable le repo Orqea et le point d'intégration (module, iframe ou micro-front) avant le lot « Intégration Orqea ».
