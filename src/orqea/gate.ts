/**
 * Écran de repli « Interlude s'ouvre depuis Orqea » du front : affiché si la session disparaît en cours d'utilisation
 * (le serveur sert lui-même l'écran sans session, voir server/src/gate.ts). Aucun jeu, aucune progression locale.
 * Le lien vers Orqea vient de VITE_ORQEA_APP_URL (lue au build).
 * La présentation (principe, jeux) n'existe que derrière la session : voir buildPresentation.
 */

/** URL d'Orqea valide (http ou https, sans identifiants), normalisée ; `null` si absente ou refusée. */
export function parseOrqeaAppUrl(raw: string | undefined): string | null {
  const value = raw?.trim();
  if (!value) return null;
  try {
    const url = new URL(value);
    if ((url.protocol !== 'https:' && url.protocol !== 'http:') || url.username || url.password) return null;
    return url.href;
  } catch {
    return null;
  }
}

export interface GateContent {
  title: string;
  message: string;
  /** Lien vers Orqea, ou null si VITE_ORQEA_APP_URL n'est pas configurée. */
  link: { href: string; label: string } | null;
}

export function gateContent(rawUrl: string | undefined): GateContent {
  const href = parseOrqeaAppUrl(rawUrl);
  return {
    title: 'Interlude s’ouvre depuis Orqea',
    message:
      'Interlude se joue avec votre compte Orqea : ouvrez-le depuis votre espace Orqea, sans nouvelle connexion. Si votre session a expiré, rouvrez Interlude depuis Orqea.',
    link: href ? { href, label: 'Ouvrir Orqea' } : null,
  };
}

/** Un jeu tel que la présentation le décrit : seules les métadonnées du registre, jamais de `mount`. */
export interface GameMeta {
  id: string;
  name: string;
}

/** Description d'une ligne par jeu (présentation de l'accueil, derrière la session). Le jeu de démonstration n'y figure pas. */
export const GAME_BLURBS: Readonly<Record<string, string>> = {
  pausa: 'Installez les pupitres de l’orchestre : un par ligne, colonne et section, jamais voisins, selon les chiffres des sièges.',
  respire: 'Tracez le souffle : un seul chemin par les repères dans l’ordre, qui couvre la grille, tout droit sur les pauses, en virage sur les virages.',
  entracte: 'Remplissez la portée de deux notes, ♩ et ♪, sans jamais en aligner trois identiques, selon le nombre de ♩ de chaque ligne et colonne.',
  sidequest: 'Trouvez le mot caché en huit essais, guidé par une température alphabétique : plus c’est chaud, plus il est proche dans le dictionnaire.',
  sprint: 'Rangez les cartes de tâches dans la bonne colonne du kanban, le plus vite possible.',
  relais: 'Passez d’un mot à un autre en ne changeant qu’une lettre à la fois.',
  focus: 'Retrouvez toutes les paires de cartes en un minimum de coups.',
  cadence: 'Tapez au bon moment sur une séquence qui accélère.',
  passerelles: 'Reliez les îlots par des ponts jusqu’à former un seul réseau.',
  esquisse: 'Révélez l’image cachée en noircissant les cases d’après les indices.',
};

export const TAGLINE = 'Détendez-vous pendant que vos agents traitent vos tâches.';

export const EXPLANATION =
  'Chaque jeu propose un puzzle par jour, le même pour toute l’équipe, à résoudre en 2 à 5 minutes. Comparez vos temps dans le classement d’équipe, gardez votre série de jours et lancez des défis à vos collègues.';

/** Jeux présentés : ceux du registre qui ont une description (donc sans le jeu de démonstration). */
export function presentedGames(games: readonly GameMeta[]): GameMeta[] {
  return games.filter((g) => Object.hasOwn(GAME_BLURBS, g.id));
}

/** Nœuds de l'écran de repli (sans logo ni pied de page, ajoutés par l'appelant) : titre, message, lien vers Orqea. */
export function buildGate(rawUrl: string | undefined, doc: Document = document): HTMLElement[] {
  const c = gateContent(rawUrl);
  const h1 = doc.createElement('h1');
  h1.textContent = c.title;
  const p = doc.createElement('p');
  p.textContent = c.message;
  const nodes: HTMLElement[] = [h1, p];
  if (c.link) {
    const a = doc.createElement('a');
    a.href = c.link.href;
    a.className = 'btn primary';
    a.textContent = c.link.label;
    a.rel = 'noopener noreferrer';
    const wrap = doc.createElement('p');
    wrap.append(a);
    nodes.push(wrap);
  }
  return nodes;
}

/**
 * Section de présentation de l'accueil (principe, puis les jeux avec icône et description). Réservée aux sessions Orqea :
 * jamais servie ni construite sans session. `icon` fabrique l'icône décorative d'un jeu. Retourne null s'il n'y a rien à présenter.
 */
export function buildPresentation(
  games: readonly GameMeta[],
  doc: Document = document,
  icon?: (gameId: string) => HTMLElement,
): HTMLElement | null {
  const shown = presentedGames(games);
  if (shown.length === 0) return null;
  const about = doc.createElement('section');
  about.className = 'presentation';
  about.setAttribute('aria-labelledby', 'presentation-titre');
  const h2 = doc.createElement('h2');
  h2.id = 'presentation-titre';
  h2.textContent = 'Un puzzle par jour, pour toute l’équipe';
  const text = doc.createElement('p');
  text.textContent = EXPLANATION;
  const h2b = doc.createElement('h2');
  h2b.id = 'presentation-jeux';
  h2b.textContent = `${shown.length} jeux à découvrir`;
  const ul = doc.createElement('ul');
  ul.className = 'presentation-games';
  ul.setAttribute('aria-labelledby', 'presentation-jeux');
  for (const g of shown) {
    const li = doc.createElement('li');
    li.className = 'presentation-game';
    li.dataset.game = g.id;
    const h3 = doc.createElement('h3');
    if (icon) h3.append(icon(g.id));
    h3.append(doc.createTextNode(g.name));
    const d = doc.createElement('p');
    d.textContent = GAME_BLURBS[g.id] ?? '';
    li.append(h3, d);
    ul.append(li);
  }
  about.append(h2, text, h2b, ul);
  return about;
}
