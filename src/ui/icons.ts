/** Icônes SVG originales (24x24, trait currentColor), une par jeu. Contenu statique et sûr. */
import { hasOwn } from '../core/compat';

const W = '<g fill="currentColor" fill-opacity=".2" stroke="none">';

const ICONS: Readonly<Record<string, string>> = {
  // I. Pausa : le pupitre, sa partition et son trépied
  pausa: `${W}<path d="M4.6 3.8l14.9.3-.3 9.2-14.7-.2z"/></g><path d="M4.5 4c4.9-.4 9.9-.3 14.9 0 .2 3 .2 6-.1 9.1-4.9.3-9.8.3-14.7 0-.3-3-.3-6.1-.1-9.1z"/><path d="M7.4 7.2c3 .2 6.1.2 9.2 0M7.3 9.8c3.1-.2 6.2-.1 9.3 0"/><path d="M12 13.3c-.1 1.8.1 3.6 0 5.2M12 18.4c-1.3 1-2.6 2-3.9 3M12 18.4c1.2 1.1 2.6 2.1 3.8 3"/><circle cx="9.6" cy="7.2" r=".9" fill="currentColor"/>`,
  // II. Respire : un souffle, un seul trait
  respire: `<path d="M3.5 17.6c2.4-4.6 5.1-.3 7.2-4.3 2-3.9-1.9-5.2 .3-8.2 1.7-2.2 5.4-1.4 5.6 1.6.2 3.1-3.8 3.4-2.3 6.4 1.2 2.4 4.9 2 6.1-.4"/><circle cx="3.8" cy="17.8" r="1.7" fill="currentColor"/><path d="M19.3 12.4l1.4-.1-.7-1.3"/>`,
  // III. Entracte : deux notes, noire et croche
  entracte: `<ellipse cx="6.6" cy="17.2" rx="2.7" ry="2.1" fill="currentColor" transform="rotate(-18 6.6 17.2)"/><path d="M9.2 16.5c.1-3.8-.1-7.6.1-11.2"/><ellipse cx="16.2" cy="19" rx="2.7" ry="2.1" fill="currentColor" transform="rotate(-18 16.2 19)"/><path d="M18.8 18.3c0-4.2.1-7.4-.1-10.6 1.1.3 2.3 1.2 3 2.3M9.3 5.4c3.2-.8 6.4-1.5 9.4-2.3"/>`,
  // IV. Sidequest : le thermomètre de la température alphabétique
  sidequest: `${W}<path d="M10.1 14.8c-1.2.9-1.8 2-1.7 3.4.2 2 1.9 3.4 3.7 3.3 2-.1 3.5-1.6 3.4-3.6 0-1.3-.7-2.3-1.7-3.1z"/></g><path d="M10 14.6c.1-3.2-.1-6.4.1-9.4 0-1.2 1-2.1 2-2.1s2 .9 2 2.1c.2 3 0 6.2.1 9.4 1.2.8 1.9 1.9 1.9 3.3 0 2.2-1.8 3.9-4 3.9s-4-1.7-4-3.9c0-1.4.7-2.5 1.9-3.3z"/><path d="M12 9.2v8.6M16.6 6.4h2M16.6 9.5h1.4M16.6 12.6h2"/><circle cx="12" cy="18.2" r="1.3" fill="currentColor"/>`,
  // V. Sprint : trois colonnes inégales, un kanban qui penche
  sprint: `${W}<path d="M3.4 4.3h4.6v15.3H3.4zM9.7 4.3h4.6v9.4H9.7zM16 4.3h4.6v12.2H16z"/></g><path d="M3.3 4.4c1.6-.2 3.2-.1 4.9 0 .1 5 .1 10.2 0 15.2-1.6.1-3.2.2-4.8 0-.2-5.1-.2-10.1-.1-15.2zM9.6 4.3c1.6-.2 3.3-.2 4.9 0 .1 3.1.1 6.2 0 9.4-1.6.2-3.3.2-4.9 0-.1-3.1-.1-6.2 0-9.4zM15.9 4.4c1.6-.1 3.3-.2 4.9 0 .1 4 .1 8-.1 12.1-1.6.2-3.2.1-4.8 0-.1-4-.1-8 0-12.1z"/>`,
  // VI. Relais : deux maillons qui s'enlacent
  relais: `<path d="M9.6 8.6c-2.2-.3-4.3-.2-5.5.2C2.2 9.4 1.7 12 2.4 13.7c.6 1.6 2.3 2.1 4 2.1 1.8 0 4.1-.2 5.4-.4"/><path d="M14.4 15.4c2.2.3 4.3.2 5.5-.2 1.9-.6 2.4-3.2 1.7-4.9-.6-1.6-2.3-2.1-4-2.1-1.8 0-4.1.2-5.4.4"/><path d="M8.3 12h7.4" stroke-dasharray="0.1 3"/>`,
  // VII. Focus : deux cartes, l'une retournée
  focus: `${W}<path d="M12.6 5.4l8 .7-1.1 12.3-7.9-.8z"/></g><path d="M3.6 6.6c2.4-.8 5-1.1 7.5-.6.3 4 .1 8.1-.3 12.1-2.5.2-5 .1-7.3-.5-.1-3.7-.1-7.3.1-11z"/><path d="M12.7 5.5c2.7-.4 5.5-.3 8 .5.2 4 .2 8-.2 12-2.6.5-5.3.5-7.9 0-.3-4.1-.2-8.3.1-12.5z"/><path d="M7.2 10.3l.1 3.4M16.6 9.5l.1 3.4"/><circle cx="16.7" cy="15.2" r=".6" fill="currentColor"/>`,
  // VIII. Cadence : le tracé d'un battement
  cadence: `<path d="M1.8 12.3c1.7-.1 3.3.1 4.5-.1.8-1.8 1.3-4.7 2-6.2.8 3.5 1.5 8.4 2.6 12 .9-2.4 1.5-5.3 2.5-7.3.7 1 1.2 2.3 1.8 3.3 1.8-.2 3.6.1 5.3-.1"/><circle cx="21.2" cy="12.3" r="1.3" fill="currentColor"/>`,
  // IX. Passerelles : deux îlots, un pont de cordes
  passerelles: `${W}<circle cx="5" cy="12" r="3.4"/><circle cx="19" cy="12" r="3.4"/></g><path d="M5.1 8.7c1.9-.1 3.4 1.4 3.4 3.3 0 1.9-1.5 3.4-3.3 3.4-1.9 0-3.5-1.5-3.5-3.4 0-1.8 1.5-3.3 3.4-3.3zM19 8.6c1.9 0 3.5 1.5 3.5 3.4s-1.5 3.4-3.4 3.4c-1.9 0-3.4-1.5-3.4-3.4S17.2 8.6 19 8.6z"/><path d="M8.5 10.6c2.3.8 4.7.8 7 0M8.5 13.5c2.3-.8 4.7-.8 7 0"/><path d="M12 19.5v-4M10.8 18.2l1.2-.2"/><circle cx="12" cy="20.2" r="1.2" fill="currentColor"/>`,
  // X. Esquisse : un nonogramme au fusain
  esquisse: `<path d="M9.1 9.2c4 .1 8-.1 12 .1.2 4 .1 8-.1 12-4 .2-8 .1-12 0-.1-4-.2-8 .1-12.1z"/><path d="M15.1 9.1c-.2 4 0 8-.1 12M9 15c4-.2 8 0 12-.1"/><path d="M9.3 9.4h5.6l-.1 5.6H9.2zM15.2 15.2h5.6l-.1 5.6h-5.5z" fill="currentColor"/><path d="M3.1 12.2l2.7-.1M3 18.1l2.8.1M12.1 3.2l.1 2.7M18 3.1l-.1 2.8"/>`,
};

const FALLBACK = '<circle cx="12" cy="12" r="8"/>';

export function hasIcon(gameId: string): boolean {
  return hasOwn(ICONS, gameId);
}

/** Élément <span aria-hidden> contenant l'icône du jeu. Le nom du jeu reste en texte à côté. */
export function gameIcon(gameId: string): HTMLSpanElement {
  const span = document.createElement('span');
  span.className = 'icon';
  span.setAttribute('aria-hidden', 'true');
  const body = hasIcon(gameId) ? (ICONS[gameId] ?? FALLBACK) : FALLBACK;
  span.innerHTML = `<svg viewBox="0 0 24 24" width="1em" height="1em" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" focusable="false">${body}</svg>`;
  return span;
}

/** Logo Interlude inline (décoratif : le titre porte le nom). */
export function logo(): HTMLSpanElement {
  const span = document.createElement('span');
  span.className = 'logo';
  span.setAttribute('aria-hidden', 'true');
  span.innerHTML =
    '<svg viewBox="0 0 64 64" width="100%" height="100%" focusable="false"><rect x="1.5" y="1.5" width="61" height="61" rx="12" fill="var(--raise)" stroke="var(--brass)" stroke-width="2"/><rect x="6" y="6" width="52" height="52" rx="8" fill="none" stroke="var(--brass)" stroke-opacity=".35" stroke-width="1"/><path d="M13 52V31C13 18 21 11 32 11s19 7 19 20v21" fill="none" stroke="var(--brass)" stroke-width="2.4" stroke-linecap="round"/><path d="M15 31C15 19 22 13 32 13c-4 6-6 14-6 25-3 5-7 8-11 9zM49 31c0-12-7-18-17-18 4 6 6 14 6 25 3 5 7 8 11 9z" fill="var(--brass)" fill-opacity=".22"/><rect x="26.5" y="30" width="4" height="13" rx="2" fill="var(--brass)"/><rect x="33.5" y="30" width="4" height="13" rx="2" fill="var(--brass)"/></svg>';
  return span;
}
