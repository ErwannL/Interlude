/**
 * Page « Interlude s'ouvre depuis Orqea » : seul écran affiché sans session Orqea (avec les pages légales).
 * Aucun jeu, aucune progression locale. Le lien vers Orqea vient de VITE_ORQEA_APP_URL (lue au build).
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

/** Description d'une ligne par jeu (page de présentation publique). Le jeu de démonstration n'y figure pas. */
export const GAME_BLURBS: Readonly<Record<string, string>> = {
  pausa: 'Placez des pièces sur une grille selon les contraintes de lignes, colonnes et zones.',
  respire: 'Reliez des points numérotés en un seul tracé qui couvre toute la grille.',
  entracte: 'Remplissez la grille de deux symboles sans jamais en aligner trois identiques.',
  sidequest: 'Trouvez le mot caché en un nombre d’essais limité, guidé par des indices de proximité.',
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

/**
 * Construit les nœuds de la page de présentation (sans logo ni pied de page, ajoutés par l'appelant).
 * `icon` fabrique l'icône décorative d'un jeu. Rien n'est monté : ni jeu, ni bouton de jeu.
 */
export function buildGate(
  rawUrl: string | undefined,
  doc: Document = document,
  games: readonly GameMeta[] = [],
  icon?: (gameId: string) => HTMLElement,
): HTMLElement[] {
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
  const shown = presentedGames(games);
  if (shown.length > 0) {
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
    nodes.push(about);
  }
  return nodes;
}
