/** Icônes SVG originales (24x24, trait currentColor), une par jeu. Contenu statique et sûr. */

const ICONS: Readonly<Record<string, string>> = {
  // Pausa : grille avec pièces posées
  pausa: '<rect x="3" y="3" width="18" height="18" rx="3"/><path d="M12 3v18M3 12h18"/><circle cx="7.5" cy="7.5" r="1.6" fill="currentColor"/><circle cx="16.5" cy="16.5" r="1.6" fill="currentColor"/>',
  // Respire : tracé continu
  respire: '<path d="M4 18c0-6 6-2 6-8s6 0 6-5M16 5l4 1M16 5l1 4"/><circle cx="4" cy="18" r="1.5" fill="currentColor"/>',
  // Entracte : deux symboles, soleil et lune
  entracte: '<circle cx="8" cy="8" r="3.5"/><path d="M20 14.5A5 5 0 0 1 13.5 8a5.5 5.5 0 1 0 6.5 6.5z" transform="translate(0 3)"/>',
  // Sidequest : loupe
  sidequest: '<circle cx="10.5" cy="10.5" r="6"/><path d="M15 15l6 6"/>',
  // Sprint : colonnes kanban
  sprint: '<rect x="3" y="4" width="5" height="16" rx="1.5"/><rect x="9.5" y="4" width="5" height="10" rx="1.5"/><rect x="16" y="4" width="5" height="13" rx="1.5"/>',
  // Relais : maillons de chaîne
  relais: '<rect x="2.5" y="8.5" width="11" height="7" rx="3.5"/><rect x="10.5" y="8.5" width="11" height="7" rx="3.5"/>',
  // Focus : cartes en paire
  focus: '<rect x="3" y="6" width="9" height="13" rx="2"/><rect x="12" y="5" width="9" height="13" rx="2"/><path d="M7.5 11v3M16.5 10v3"/>',
  // Cadence : onde de rythme
  cadence: '<path d="M2 12h4l2-6 3 12 3-9 2 3h6"/>',
  // Passerelles : deux îlots reliés par un pont double
  passerelles: '<circle cx="5" cy="12" r="3"/><circle cx="19" cy="12" r="3"/><path d="M8 10.5h8M8 13.5h8"/><circle cx="12" cy="19" r="1.6" fill="currentColor"/><path d="M12 17.4V13.5"/>',
  // Esquisse : grille de nonogramme, indices et cases noircies
  esquisse: '<rect x="9" y="9" width="12" height="12" rx="1.5"/><path d="M15 9v12M9 15h12"/><rect x="9" y="9" width="6" height="6" fill="currentColor"/><rect x="15" y="15" width="6" height="6" fill="currentColor"/><path d="M3 12h3M3 18h3M12 3v3M18 3v3"/>',
  // Demo : dé
  demo: '<rect x="4" y="4" width="16" height="16" rx="3"/><circle cx="9" cy="9" r="1.3" fill="currentColor"/><circle cx="15" cy="15" r="1.3" fill="currentColor"/><circle cx="12" cy="12" r="1.3" fill="currentColor"/>',
};

const FALLBACK = '<circle cx="12" cy="12" r="8"/>';

export function hasIcon(gameId: string): boolean {
  return Object.hasOwn(ICONS, gameId);
}

/** Élément <span aria-hidden> contenant l'icône du jeu. Le nom du jeu reste en texte à côté. */
export function gameIcon(gameId: string): HTMLSpanElement {
  const span = document.createElement('span');
  span.className = 'icon';
  span.setAttribute('aria-hidden', 'true');
  const body = hasIcon(gameId) ? (ICONS[gameId] ?? FALLBACK) : FALLBACK;
  span.innerHTML = `<svg viewBox="0 0 24 24" width="1em" height="1em" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" focusable="false">${body}</svg>`;
  return span;
}

/** Logo Interlude inline (décoratif : le titre porte le nom). */
export function logo(): HTMLSpanElement {
  const span = document.createElement('span');
  span.className = 'logo';
  span.setAttribute('aria-hidden', 'true');
  span.innerHTML =
    '<svg viewBox="0 0 64 64" width="100%" height="100%" focusable="false"><rect width="64" height="64" rx="16" fill="var(--accent)"/><rect x="19" y="14" width="9" height="28" rx="4.5" fill="var(--accent-fg)"/><rect x="36" y="14" width="9" height="28" rx="4.5" fill="var(--accent-fg)"/><path d="M14 51c6-5 12-5 18 0s12 5 18 0" fill="none" stroke="var(--accent-fg)" stroke-opacity=".7" stroke-width="4" stroke-linecap="round"/></svg>';
  return span;
}
