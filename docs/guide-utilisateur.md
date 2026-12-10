# Guide utilisateur d’Interlude

> English version: [user-guide.md](user-guide.md)

## Qu’est-ce qu’Interlude ?

Interlude est l’espace de mini-jeux d’Orqea : *« Détendez-vous pendant que vos agents traitent vos tâches. »*

- **Dix jeux**, un puzzle par jeu et par jour, **le même pour toute l’équipe**, à résoudre en 2 à 5 minutes.
- Un **classement d’équipe** par jeu et par jour, des **séries de jours**, une **saison** mensuelle et des **badges**.
- Un **espace d’équipe** pour partager un résultat et lancer des **défis** à un collègue.
- Pendant que vous jouez, un panneau « Agents Orqea » montre la progression de vos agents et vous prévient quand une tâche se termine. Cochez « Me prévenir même si l’onglet est en arrière-plan » dans ce panneau pour recevoir aussi une notification de votre navigateur (il vous demande alors l’autorisation) ; cliquer dessus ramène la fenêtre. Un « (1) » s’affiche devant le titre de l’onglet tant que vous n’avez pas vu la fin d’une tâche, et un petit carillon retentit si les sons sont activés. Si les notifications sont bloquées dans votre navigateur, la case est grisée et seul le « (1) » reste.

Interlude **n’a pas de page publique** : il s’ouvre depuis Orqea, avec votre compte Orqea, sans nouvelle connexion. Si vous arrivez sans session, vous ne voyez qu’une page « Interlude s’ouvre depuis Orqea » (avec un bouton pour ouvrir Orqea) et les pages légales.

### Premiers pas

1. Ouvrez Interlude depuis votre espace Orqea.
2. À la première connexion, lisez la **notice d’information** (données traitées, finalité, durée de conservation, vos droits) et cliquez sur **J’accepte**. « Refuser et quitter » vous déconnecte sans rien enregistrer.
3. Sur l’accueil, le **programme du jour** liste les dix jeux. Un jeu terminé affiche ✓ et votre temps (✕ s’il est raté) ; un clic dessus rouvre votre résultat.
4. Le puzzle change à **minuit UTC**. L’écran de résultat indique l’heure du prochain puzzle dans votre heure locale.

### Langue, thème, sons, mode détendu

- **Français ou anglais** : l’interface suit la langue de votre navigateur (anglais si elle commence par « en », français sinon). Le bouton **English / Français** en haut de l’accueil change de langue et mémorise votre choix. Les pages légales restent en français, précédées d’un résumé en anglais. Les mots de **Sidequest** et de **Relais** sont toujours des mots français.
- **Thème clair** : Interlude est sombre par défaut ; le bouton « Thème clair » bascule et mémorise votre choix.
- **Sons** : doux, activables et désactivables depuis l’accueil.
- **Mode détendu** (case à cocher sur l’accueil, pour **Cadence** et **Sprint**) : aucune pression du temps. Cadence ralentit son rythme et élargit ses fenêtres, Sprint ne pénalise plus les erreurs. Le réglage s’applique aux parties pas encore commencées. Un résultat détendu **n’est pas classé** et ne peut pas servir de défi, mais il **compte pour votre série de jours** et pour le badge « Tous les jeux du jour ».
- **Mobile** : tout se joue au doigt ; clavier et lecteur d’écran sont aussi pris en charge.

## Les dix jeux

Un chrono tourne pendant la partie (masqué en mode détendu). Votre progression est sauvegardée : vous pouvez quitter et reprendre. Le classement compare d’abord les parties résolues, puis le **temps**, puis le **nombre de coups**.

### Pausa : les pupitres de l’orchestre

Une grille (7 × 7) est découpée en **sections** colorées (Cordes, Bois, Cuivres…), avec des trames pour ne pas dépendre de la couleur.

- Installez autant de pupitres 🎼 que la grille a de lignes : **un par ligne, un par colonne et un par section**.
- Deux pupitres **ne se touchent jamais**, même en diagonale.
- Certaines cases sont des **sièges** : le chiffre indique **combien de pupitres l’entourent** (les 8 cases voisines). On ne pose rien sur un siège.
- Un clic (ou Espace) fait passer une case de **vide** à **croix** (pour vous souvenir qu’elle est exclue) puis à **pupitre**, puis revient à vide. Les conflits sont signalés.
- Clavier : flèches pour se déplacer, Espace pour changer l’état.

### Respire : le souffle

Des repères numérotés de **1** à *N* sont placés sur la grille.

- Tracez **un seul chemin** qui part de 1, passe par les repères **dans l’ordre**, finit sur *N* et **couvre toutes les cases**.
- Sur une case **pause** ⏸, le tracé **va tout droit**. Sur une case **virage** ↱, il **tourne**.
- Souris ou doigt : glissez. Clavier : Entrée sur le 1, puis les flèches. Retour arrière (ou « Annuler le dernier pas ») recule d’un pas, « Recommencer » efface tout.

### Entracte : la portée

Une grille (6 × 6) à remplir de deux notes : ♩ (noire) et ♪ (croche).

- **Jamais trois notes identiques de suite**, en ligne comme en colonne.
- Le chiffre en bordure donne le **nombre exact de ♩** de la ligne ou de la colonne (pas forcément moitié-moitié).
- Quelques cases sont déjà posées (indices). Un clic fait passer une case de vide à ♩, puis à ♪, puis à vide. Les règles non respectées sont surlignées.

### Sidequest : le mot caché

Trouvez un **mot français de 5 lettres** en **8 essais** maximum. Pas de lettres colorées : chaque essai donne une **température alphabétique**.

- La température dépend du nombre de mots qui séparent votre essai du mot caché dans le dictionnaire : **brûlant** (au plus 2 mots entre les deux), **chaud** (8), **tiède** (25), **froid** (70), **glacial** (au-delà). Elle est aussi marquée par des barres ▰▱ et un style de bordure.
- Une flèche dit si le mot caché vient **avant ▲** ou **après ▼** votre essai dans l’alphabet ; une ligne résume l’encadrement du mot (« vient après X et avant Y »).
- Le mot doit figurer dans la liste de mots acceptés. Saisissez-le au clavier ou avec le clavier à l’écran.

### Sprint : le tri des tâches

Douze cartes de tâches (quatre par colonne) à ranger dans le bon **kanban** : **Bug**, **Fonctionnalité** ou **Doc**.

- Chaque carte commence par un **verbe-indice** (« Corriger », « Ajouter », « Documenter »…) qui désigne une seule colonne.
- Cliquez une carte puis une colonne, glissez-la, ou utilisez les touches **1**, **2**, **3** pour ranger la carte en cours.
- Chaque erreur **ajoute 5 secondes** au chrono et compte comme un coup (aucune pénalité en mode détendu).

### Relais : mot à mot

Passez d’un mot français de 4 lettres à un autre **en changeant une seule lettre à chaque étape**, chaque étape étant un mot existant.

- La longueur optimale est indiquée (4 à 6 étapes). Vous pouvez faire plus long, mais chaque mot ajouté est un coup.
- « Annuler le dernier mot » retire la dernière étape.

### Focus : les paires

Une grille 4 × 4 de 16 cartes cachées (8 paires de symboles).

- Retournez deux cartes : si elles sont identiques, elles restent visibles ; sinon, elles se recachent après un court instant.
- Trouvez toutes les paires en **un minimum de coups** (un coup = deux cartes retournées).

### Cadence : le rythme

Une séquence de 20 balises qui **s’accélère**.

- Le premier tap (clic, toucher ou Espace) **lance la séquence**. Tapez ensuite quand le marqueur atteint la **zone verte**. Si vous réduisez les animations (préférence du système), un indicateur ○ → ● remplace le marqueur.
- Chaque balise accepte un tap dans une fenêtre de ±140 ms. Les taps hors fenêtre comptent comme des **taps parasites** : marteler ne paie pas.
- Il faut **70 %** de précision (réussites moins taps parasites, sur le nombre de balises).
- Mode détendu : rythme deux fois plus lent, fenêtres de ±300 ms.

### Esquisse : l’image cachée

Un nonogramme (grille de 8 à 10 cases de côté) : chaque nombre en bordure est la **longueur d’un bloc de cases noires consécutives**, dans l’ordre.

- Un clic : case **noire** ; deux : **croix** (case vide connue) ; trois : vide.
- Les indices d’une ligne ou d’une colonne se grisent et sont barrés quand ils sont satisfaits.

### Passerelles : les ponts

Des îlots numérotés sont posés sur une grille.

- Reliez-les par des **ponts droits** (horizontaux ou verticaux), **sans croisement**, avec **au plus deux ponts** entre deux îlots.
- Chaque îlot doit porter **autant de ponts que son numéro**, et tous les îlots doivent former **un seul réseau**.
- Touchez un îlot, puis un voisin : un pont ; encore : deux ponts ; encore : retiré. Clavier : Tab ou flèches pour changer d’îlot, Espace pour le sélectionner, puis une flèche pour poser un pont ; Échap désélectionne.

## L’écran de résultat

Après chaque partie : **Bravo !** (ou **Raté…**), un texte de résultat prêt à partager (`Interlude · Pausa · 2026-12-09 · 1:42 · 🔥3`), puis :

- **Copier le résultat** dans le presse-papiers ;
- le **classement d’équipe du jour** pour ce jeu et votre **série** ;
- **Partager dans l’espace d’équipe** : publie le résultat dans le fil de l’équipe ;
- **Défier un membre** (parties résolues et classées) : crée un lien à envoyer à un collègue (voir « Défis »).

## Équipe

Le bouton **Équipe** de l’accueil ouvre l’espace d’équipe :

- **Mon nom** : fourni par votre compte Orqea (non modifiable ici).
- **Séries de jours** : votre série en cours et votre meilleure série.
- **Saison** et **Badges** (voir ci-dessous).
- **Classement du jour** : pour chacun des dix jeux, les résultats de l’équipe.
- **Espace d’équipe** : le fil des résultats partagés.
- **Défis** : vos défis envoyés et reçus, avec leur état (en attente, gagné, perdu, égalité).
- **Mon compte Interlude** : export de vos données (JSON), suppression du compte, déconnexion.

### Défis

1. Depuis l’écran de résultat d’une partie résolue, cliquez sur **Défier un membre** (le destinataire est facultatif), puis sur **Créer le défi**.
2. Envoyez le lien affiché : le destinataire joue **la même grille** et voit s’il **bat votre score** (temps puis coups). S’il a déjà joué ce puzzle aujourd’hui, son résultat est comparé directement.
3. Le verdict (gagné, perdu, égalité) s’affiche pour le destinataire, et le défi est listé avec son état dans l’espace Équipe.

Les parties jouées en mode détendu ne sont pas comparables : elles ne servent pas de score à battre.

## Séries, saisons et badges

- **Série de jours** : nombre de jours UTC consécutifs où vous avez résolu au moins un jeu (mode détendu compris). La série reste vivante si votre dernier jour résolu est aujourd’hui ou hier.
- **Saison** : un mois calendaire UTC. Le classement repart à zéro à chaque nouveau mois ; l’écran indique les jours restants. Pour chaque jeu et chaque jour, le classement de l’équipe rapporte des points : **1er : 10 pts, 2e : 7 pts, 3e : 5 pts, tout autre joueur ayant résolu : 2 pts**, partie ratée : 0. Les points se cumulent sur le mois ; les parties en mode détendu ne sont pas classées et ne rapportent aucun point. La saison rattache chaque point au jour du puzzle, pas au jour où vous jouez.
- **Badges** (visibles par les membres de l’équipe, avec votre nom affiché) :
  - **Série de 7 jours** : au moins un jeu résolu 7 jours de suite ;
  - **Série de 30 jours** : idem sur 30 jours ;
  - **Tous les jeux du jour** : les 10 jeux résolus le même jour ;
  - **Premier de l’équipe** : première place du classement du jour d’un jeu résolu par au moins 2 membres de l’équipe (un résultat détendu ne compte pas).

  Un badge obtenu est annoncé sur l’écran de résultat de la partie qui l’a débloqué.

## Confidentialité et vos données

- **Compte Orqea obligatoire** : pas de mode invité, pas de pseudonyme local. Interlude ne reçoit de votre compte Orqea que votre identifiant, votre nom affiché et votre équipe.
- **Ce que le serveur d’Interlude conserve** : vos résultats (temps, coups, instants de départ), vos messages du fil d’équipe, vos défis et la date de votre accord. Ces données servent uniquement aux classements, saisons, badges, séries, au fil d’équipe, aux défis et à la progression de vos agents. **Aucun suivi, aucune publicité, aucun entraînement de modèle.**
- **Dans votre navigateur** : la reprise de la partie en cours, vos jours résolus, vos préférences (son, thème, mode détendu) et votre langue. Seul cookie : un cookie technique de session (`interlude_sid`, HttpOnly, 12 h). Ces données locales sont effacées à la déconnexion ou à la suppression du compte (la langue est une simple préférence d’affichage, conservée).
- **Durée de conservation** : jusqu’à la suppression de votre compte, ou 12 mois sans aucune activité (suppression automatique, durée provisoire).
- **Vos droits** : depuis l’écran **Équipe**, **exportez** vos données (fichier JSON) ou **supprimez** votre compte et toutes ses données ; vous pouvez retirer votre accord en supprimant le compte.
- Les pages **Mentions légales**, **Confidentialité** et **Conditions d’utilisation** sont accessibles en bas de chaque écran. Leur contenu est provisoire.

## Dépannage

| Problème | Que faire |
|---|---|
| « Interlude s’ouvre depuis Orqea » | Rouvrez Interlude depuis Orqea (la session a expiré ou le lien est invalide). |
| « Le puzzle du jour a changé » | Minuit UTC est passé pendant que l’onglet restait ouvert : cliquez sur « Charger le nouveau puzzle ». |
| Une victoire n’apparaît pas au classement | Le serveur vérifie chaque résultat en rejouant votre partie et refuse les temps impossibles ; rejouez normalement. |
| Les animations vous gênent | Activez « réduire les animations » dans votre système ; Cadence passe en indicateur fixe. |
