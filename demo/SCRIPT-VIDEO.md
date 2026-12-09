# Script de la vidéo de démonstration d’Interlude / Interlude demo video script

Durée visée / target length : **90 s**. Format : 1280 × 720, 16:9, sous-titres incrustés FR et EN. Rien de public : la vidéo est un livrable interne (voir `demo/DEMO.md`), tout est simulé (faux Orqea, comptes Alice Martin et Bob Durand).

## Production / How to make it

1. `npm run demo` produit `demo/out/interlude-demo.mp4` (voir `demo/DEMO.md`). La vidéo brute dure environ 3 minutes : les temps d’attente imposés par le serveur avant une victoire (planchers de `MIN_SOLVE_MS` : 6 à 12 s par jeu) et les pauses de lisibilité (`beat`) sont à **accélérer (× 4 à × 8)** ou à couper au montage. Les plans ci-dessous sont des extraits de ce fichier, **dans l’ordre du parcours** de `demo/demo.spec.ts`.
2. Les captures `demo/out/screenshots/NN-nom.png` servent de plans fixes de secours ou d’inserts (légendes, zooms).
3. **Version française** : voix off FR sur la vidéo brute. **Version anglaise** : même vidéo (l’interface y est en français, `demo.spec.ts` est écrit pour elle), voix off EN et sous-titres EN incrustés qui nomment les éléments à l’écran. L’interface existe aussi en anglais (bouton English / Français) : pour une vidéo à l’interface anglaise, il faudrait une variante du scénario avec les libellés anglais (non fournie).
4. Voix off posée, environ 150 mots par minute. Aucun fond sonore protégé : les sons doux d’Interlude (désactivables) ou une nappe libre de droits, à faible volume.

## Plan de tournage / Shot list

| # | Temps / Time | Étape de `demo.spec.ts` (capture) | À l’écran / On screen | Montage / Edit |
|---|---|---|---|---|
| 1 | 0:00 – 0:07 | 1. Sans session (`sans-session`, `sans-session-confidentialite`) | Écran « Interlude s’ouvre depuis Orqea », bouton « Ouvrir Orqea », puis la page Confidentialité | Plan fixe 4 s, puis clic sur le lien légal 3 s |
| 2 | 0:07 – 0:15 | 2. Arrivée depuis Orqea (`notice-premiere-connexion`, `arrivee-orqea-accueil`) | Notice d’information, clic sur « J’accepte », accueil « Connecté via Orqea : Alice Martin », liste des 10 jeux, panneau « Agents Orqea » avec 2 tâches | Notice 3 s, accueil 5 s ; zoom léger sur le panneau des agents |
| 3 | 0:15 – 0:21 | 2. Présentation (`arrivee-orqea-accueil`) | Clic sur « À propos d’Interlude » : principe et description des jeux | 6 s, défilement lent |
| 4 | 0:21 – 0:25 | 3. Pausa (`jeu-pausa-initial`, `-en-cours`) | Grille 7 × 7 par sections colorées, sièges chiffrés, pupitres 🎼 posés | Résolution accélérée × 6, 4 s |
| 5 | 0:25 – 0:29 | 3. Respire (`jeu-respire-*`) | Tracé qui suit les repères 1 à N, cases pause ⏸ et virage ↱ | Accélération × 6, 4 s |
| 6 | 0:29 – 0:33 | 3. Entracte (`jeu-entracte-*`) | Notes ♩ et ♪, chiffres de bordure | Accélération × 6, 4 s |
| 7 | 0:33 – 0:37 | 3. Sidequest (`jeu-sidequest-*`) | Essais avec températures brûlant à glacial, flèches ▲ ▼ | 4 s, un essai raté puis le bon |
| 8 | 0:37 – 0:42 | 3. Sprint (`jeu-sprint-*`, `defi-cree`) | Cartes rangées dans Bug, Fonctionnalité, Doc ; **notification « Tâche terminée »** d’un agent Orqea | 5 s ; insert : toast de fin de tâche |
| 9 | 0:42 – 0:50 | 3. Résultat de Sprint, défi (`jeu-sprint-resolu`, `defi-cree`, `defi-recu-coequipier`, `defi-verdict`) | Écran « Bravo ! », texte partageable, classement du jour, « Défier un membre », lien du défi, puis le verdict côté coéquipier | 8 s : résultat 3 s, lien 2 s, verdict de Bob 3 s |
| 10 | 0:50 – 0:54 | 3. Relais, Focus (`jeu-relais-*`, `jeu-focus-*`) | Chaîne de mots, paires de cartes retournées | 2 s chacun, accélération × 8 |
| 11 | 0:54 – 0:58 | 3. Cadence (`jeu-cadence-*`) | Marqueur qui accélère vers la zone verte, taps au rythme | 4 s, vitesse réelle (le rythme est le sujet) |
| 12 | 0:58 – 1:02 | 3. Esquisse, Passerelles (`jeu-esquisse-*`, `jeu-passerelles-*`) | Nonogramme qui se noircit, îlots reliés par des ponts | 2 s chacun, accélération × 8 |
| 13 | 1:02 – 1:07 | 3. Partage (`resultat-partage`) puis badge (`resultat-badge-tous-les-jeux`) | « Résultat publié dans l’espace d’équipe » ; annonce « Nouveau badge obtenu : Tous les jeux du jour » | 5 s ; le badge en insert plein cadre |
| 14 | 1:07 – 1:19 | 4. Équipe (`equipe-classement-serie`, `saison-classement-2-joueurs`, `badges-obtenus`, `equipe-defis`) | Série de jours, classement du jour par jeu, saison à 2 joueurs (Alice, Bob), « Mes badges », défis | 12 s, défilement lent de haut en bas |
| 15 | 1:19 – 1:25 | 5. Légal (`mentions-legales`) | Mentions légales ; bouton d’export et de suppression du compte dans Équipe | 6 s |
| 16 | 1:25 – 1:30 | 5. Déconnexion (`deconnecte-sans-session`) | « Se déconnecter », retour à l’écran « Interlude s’ouvre depuis Orqea », logo | 5 s, fondu sur le logo |

Hors vidéo, en inserts facultatifs : `detendu-*` (mode détendu), `sombre-*` (thème sombre), `mobile-*` (360 × 780).

## Voix off — français (≈ 195 mots)

**[1, 0:00]** Interlude, c’est l’espace de détente d’Orqea. Il n’a pas de page publique : il s’ouvre depuis Orqea, avec votre compte, sans nouvelle connexion.

**[2, 0:07]** À la première visite, une notice claire explique quelles données sont utilisées, pourquoi, et combien de temps. Vous acceptez, et le programme du jour apparaît. Pendant que vous jouez, vos agents continuent de travailler : leur progression reste visible.

**[3, 0:15]** Un puzzle par jeu et par jour, le même pour toute l’équipe, à résoudre en deux à cinq minutes.

**[4–7, 0:21]** Dix jeux. Posez les pupitres de l’orchestre avec Pausa. Tracez le souffle d’un seul trait avec Respire. Remplissez la portée de croches et de noires avec Entracte. Devinez un mot grâce à la température alphabétique de Sidequest.

**[8–9, 0:37]** Rangez les tâches dans le bon tableau avec Sprint : quand un agent termine sa tâche, vous êtes prévenu. Un résultat à battre ? Lancez un défi à un collègue.

**[10–12, 0:50]** Relais, Focus, Cadence, Esquisse, Passerelles : mots, mémoire, rythme, dessin et réseau.

**[13, 1:02]** Partagez votre résultat avec l’équipe. Les dix jeux résolus, un badge vous récompense.

**[14, 1:07]** L’espace Équipe réunit le classement du jour, votre série, la saison du mois et vos badges.

**[15–16, 1:19]** Vos données restent les vôtres : export et suppression du compte à tout moment. Interlude : détendez-vous pendant que vos agents traitent vos tâches.

## Voice-over — English (≈ 190 words)

**[1, 0:00]** Interlude is Orqea’s place to unwind. It has no public page: it opens from Orqea, with your account, without signing in again.

**[2, 0:07]** On your first visit, a clear notice explains which data is used, why, and for how long. You accept, and today’s programme appears. While you play, your agents keep working: their progress stays in view.

**[3, 0:15]** One puzzle per game per day, the same for the whole team, to solve in two to five minutes.

**[4–7, 0:21]** Ten games. Set up the orchestra’s music stands with Pausa. Trace the breath in a single stroke with Respire. Fill the staff with quarter and eighth notes in Entracte. Guess a word from the alphabetical temperature in Sidequest.

**[8–9, 0:37]** Sort tasks into the right board with Sprint: when an agent finishes its task, you are notified. A score to beat? Challenge a colleague.

**[10–12, 0:50]** Relais, Focus, Cadence, Esquisse, Passerelles: words, memory, rhythm, drawing and networks.

**[13, 1:02]** Share your result with the team. Solve all ten games and a badge is your reward.

**[14, 1:07]** The Team space brings together today’s ranking, your streak, this month’s season and your badges.

**[15–16, 1:19]** Your data stays yours: export or delete your account at any time. Interlude: unwind while your agents handle your tasks.

## Sous-titres incrustés / Burned-in captions

Un sous-titre court (5 mots au plus) par plan, dans la langue de la voix off, aux emplacements de la colonne « À l’écran » : par exemple « Notice d’information » / “Information notice”, « Température alphabétique » / “Alphabetical temperature”, « Tâche terminée » / “Task completed”, « Tous les jeux du jour » / “All of today’s games”.
