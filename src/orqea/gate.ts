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

/** Construit les nœuds de la page (sans logo ni pied de page, ajoutés par l'appelant). */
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
