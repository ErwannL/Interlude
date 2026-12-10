/**
 * Pièces de jeu en SVG inline (24x24, trait currentColor), dans l'esprit de icons.ts : notes, pupitre, marques, symboles de Focus.
 * Elles remplacent les emoji et glyphes de la police système, dont le rendu varie d'un appareil à l'autre. Décoratives :
 * l'intitulé accessible reste porté par l'aria-label de la case ou du bouton. Contenu statique et sûr (aucun attribut style : la CSP les refuse).
 */

import { hasOwn } from '../core/compat';

const F = '<g fill="currentColor" fill-opacity=".22" stroke="none">';

const PIECES: Readonly<Record<string, string>> = {
  // Notes
  quarter: '<ellipse cx="9" cy="17.6" rx="4.1" ry="3.1" fill="currentColor" transform="rotate(-20 9 17.6)"/><path d="M12.7 16.4c.1-4.2-.1-8.4 0-12.6"/>',
  eighth:
    '<ellipse cx="8.4" cy="17.6" rx="4.1" ry="3.1" fill="currentColor" transform="rotate(-20 8.4 17.6)"/><path d="M12.1 16.4c.1-4.2-.1-8.4 0-12.6"/><path d="M12.1 3.8c.6 3.1 5.4 4.2 5.2 8.6" />',
  // Pupitre : la partition sur son trépied
  stand: `${F}<path d="M4.6 3.8l14.9.3-.3 9.2-14.7-.2z"/></g><path d="M4.5 4c4.9-.4 9.9-.3 14.9 0 .2 3 .2 6-.1 9.1-4.9.3-9.8.3-14.7 0-.3-3-.3-6.1-.1-9.1z"/><path d="M7.4 7.2c3 .2 6.1.2 9.2 0M7.3 9.8c3.1-.2 6.2-.1 9.3 0"/><path d="M12 13.3c-.1 1.8.1 3.6 0 5.2M12 18.4c-1.3 1-2.6 2-3.9 3M12 18.4c1.2 1.1 2.6 2.1 3.8 3"/>`,
  cross: '<path d="M7.2 7.1c3.2 3.3 6.4 6.6 9.6 9.8M16.8 7c-3.2 3.3-6.4 6.6-9.6 9.9"/>',
  // Respire : pause (tout droit) et virage
  pause: '<rect x="6.4" y="5" width="3.6" height="14" rx="1.1" fill="currentColor" stroke="none"/><rect x="14" y="5" width="3.6" height="14" rx="1.1" fill="currentColor" stroke="none"/>',
  turn: '<path d="M6 19V10.5c0-2.5 1.6-4 4-4h8"/><path d="M14.6 3.2l3.8 3.3-3.8 3.3"/>',
  // Sidequest : effacer
  backspace: '<path d="M9.3 6h10.4c.5 0 .8.3.8.8v10.4c0 .5-.3.8-.8.8H9.3L3.6 12z"/><path d="M12.8 9.6l4.8 4.8M17.6 9.6l-4.8 4.8"/>',
  // Focus : douze objets de bureau
  coffee: `${F}<path d="M4.8 9.5h11l-.6 6.4c-.2 1.7-1.5 2.8-3.2 2.8H8.6c-1.7 0-3-1.1-3.2-2.8z"/></g><path d="M4.8 9.5h11l-.6 6.4c-.2 1.7-1.5 2.8-3.2 2.8H8.6c-1.7 0-3-1.1-3.2-2.8z"/><path d="M15.7 11h1.6c1.5 0 2.4.9 2.4 2.1s-.9 2.2-2.4 2.2h-2"/><path d="M8 3.6c-.8 1 .8 1.7 0 2.8M11.6 3.6c-.8 1 .8 1.7 0 2.8"/>`,
  clip: '<path d="M16.8 8.2l-7.4 7.6c-1 1-2.6 1-3.5 0s-.9-2.5 0-3.5l8-8.2c1.7-1.7 4.3-1.7 5.9 0 1.7 1.6 1.6 4.2 0 5.9l-8.2 8.4c-2.3 2.3-5.7 2.2-7.9 0"/>',
  index: `${F}<path d="M3.6 8.2h16.8v10.6H3.6z"/></g><path d="M3.5 8.4c5.6-.2 11.3-.2 17 0 .2 3.4.2 6.9 0 10.3-5.7.2-11.4.2-17 0-.2-3.4-.2-6.9 0-10.3z"/><path d="M6 5.2h7.5l1.3 3M9.2 12.6h5.6"/>`,
  stopwatch: `${F}<circle cx="12" cy="13.6" r="7"/></g><path d="M12 6.6c3.9 0 7 3.1 7 7s-3.1 7-7 7-7-3.1-7-7 3.1-7 7-7z"/><path d="M10 3.4h4M12 3.6v3M12 13.6l2.8-2.6M18.2 7.6l1.2-1.2"/>`,
  headphones: `<path d="M4.2 15.5v-3.3c0-4.5 3.4-8 7.8-8s7.8 3.5 7.8 8v3.3"/><path d="M4.2 13.4c0-.7.5-1 1.2-1H7v6.6H5.4c-.7 0-1.2-.5-1.2-1.2zM19.8 13.4c0-.7-.5-1-1.2-1H17v6.6h1.6c.7 0 1.2-.5 1.2-1.2z" fill="currentColor" fill-opacity=".3"/>`,
  leaf: `${F}<path d="M5 19C4 9.8 9.6 4.6 19.4 4.6c.4 9.6-4.8 15-14.4 14.4z"/></g><path d="M5 19C4 9.8 9.6 4.6 19.4 4.6c.4 9.6-4.8 15-14.4 14.4z"/><path d="M5 19c3-4.6 6.2-7.8 10.6-10.2"/>`,
  pin: `${F}<path d="M14.6 3.8l5.6 5.6-3 .8-3.6 3.6.2 3-1.6 1.6-3.7-3.7-5.1 5.1-.8-.8 5.1-5.1-3.7-3.7 1.6-1.6 3 .2 3.6-3.6z"/></g><path d="M14.6 3.8l5.6 5.6-3 .8-3.6 3.6.2 3-1.6 1.6-3.7-3.7-5.1 5.1-.8-.8 5.1-5.1-3.7-3.7 1.6-1.6 3 .2 3.6-3.6z"/>`,
  bulb: `${F}<path d="M12 3.6a6 6 0 0 1 3.6 10.8c-.7.6-1 1.2-1 2H9.4c0-.8-.3-1.4-1-2A6 6 0 0 1 12 3.6z"/></g><path d="M12 3.6a6 6 0 0 1 3.6 10.8c-.7.6-1 1.2-1 2H9.4c0-.8-.3-1.4-1-2A6 6 0 0 1 12 3.6z"/><path d="M9.6 19.2h4.8M10.6 21.2h2.8"/>`,
  calendar: `${F}<path d="M4 6.4h16v13.2H4z"/></g><path d="M3.9 6.5c5.3-.2 10.8-.2 16.2 0 .2 4.3.2 8.7 0 13-5.4.2-10.8.2-16.2 0-.2-4.3-.2-8.7 0-13z"/><path d="M3.9 10.6h16.2M8 3.8v4M16 3.8v4"/><path d="M8.4 14.2h.1M12 14.2h.1M15.6 14.2h.1M8.4 17.2h.1M12 17.2h.1" stroke-width="2.2"/>`,
  plant: `${F}<path d="M7.6 15.6h8.8l-1.1 5H8.7z"/></g><path d="M7.6 15.6h8.8l-1.1 5H8.7z"/><path d="M12 15.4V9.6M12 11.4C9.4 11.6 7.6 10 7.4 7.2c2.6-.2 4.2 1.2 4.6 4.2zM12 9.8c.2-3 1.8-4.8 4.6-4.9.1 3-1.5 4.8-4.6 4.9z"/>`,
  pencil: `${F}<path d="M16.4 3.8l3.8 3.8L8.6 19.2l-4.8 1 1-4.8z"/></g><path d="M16.4 3.8l3.8 3.8L8.6 19.2l-4.8 1 1-4.8z"/><path d="M14.2 6l3.8 3.8M4.8 15.4l3.8 3.8"/>`,
  lotus: `<path d="M12 5.2c2.4 2.2 3 5.4 0 9-3-3.6-2.4-6.8 0-9z" fill="currentColor" fill-opacity=".25"/><path d="M12 14.2c-3.4.6-6.4-1-7.6-4.6 3.1-.6 5.6.8 7.6 4.6zM12 14.2c3.4.6 6.4-1 7.6-4.6-3.1-.6-5.6.8-7.6 4.6z"/><path d="M5.2 18.4c4.2 1.4 9.4 1.4 13.6 0"/>`,
};

/** Correspondance symbole de Focus (emoji, identifiant logique des cartes) vers pièce dessinée. */
const FOCUS: Readonly<Record<string, string>> = {
  '☕': 'coffee',
  '📎': 'clip',
  '🗂️': 'index',
  '⏱️': 'stopwatch',
  '🎧': 'headphones',
  '🌿': 'leaf',
  '📌': 'pin',
  '💡': 'bulb',
  '📅': 'calendar',
  '🪴': 'plant',
  '✏️': 'pencil',
  '🧘': 'lotus',
};

export function focusPieceId(symbol: string): string | null {
  return FOCUS[symbol] ?? null;
}

const FALLBACK = '<circle cx="12" cy="12" r="6"/>';

function svg(body: string): string {
  return `<svg viewBox="0 0 24 24" width="1em" height="1em" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" focusable="false" aria-hidden="true">${body}</svg>`;
}

/** Élément <span aria-hidden> portant la pièce. */
export function piece(id: string, className = ''): HTMLSpanElement {
  const span = document.createElement('span');
  span.className = `pc pc-${id}${className ? ` ${className}` : ''}`;
  span.setAttribute('aria-hidden', 'true');
  span.innerHTML = svg(hasOwn(PIECES, id) ? (PIECES[id] ?? FALLBACK) : FALLBACK);
  return span;
}

/** Glyphes d'un texte remplacés par leur pièce dessinée (les phrases de règle citent les pièces). */
const GLYPHS: Readonly<Record<string, string>> = { '♩': 'quarter', '♪': 'eighth', '🎼': 'stand', '⏸': 'pause', '↱': 'turn' };
const GLYPH_RE = /(♩|♪|🎼|⏸|↱)/;

/** Remplit `el` avec `text`, chaque glyphe connu devenant une pièce en ligne (un espace insécable les sépare du mot voisin). */
export function withPieces(el: HTMLElement, text: string): void {
  el.replaceChildren(
    ...text.split(GLYPH_RE).map((part) => {
      const id = GLYPHS[part];
      if (id === undefined) return document.createTextNode(part);
      const p = piece(id, 'pc-inline');
      p.setAttribute('data-glyph', part);
      return p;
    }),
  );
}

/** Jauge à cinq segments (Sidequest) : `filled` segments pleins, le reste en creux. */
export function meter(filled: number): HTMLSpanElement {
  const span = document.createElement('span');
  span.className = 'pc pc-meter';
  span.setAttribute('aria-hidden', 'true');
  let body = '';
  for (let i = 0; i < 5; i++) {
    body += `<rect x="${1 + i * 4.6}" y="${5.5 - i * 0.5}" width="3.4" height="${13 + i}" rx="1" fill="currentColor" ${i < filled ? '' : 'fill-opacity=".22" '}stroke="none"/>`;
  }
  span.innerHTML = `<svg viewBox="0 0 24 24" width="1.6em" height="1.6em" fill="none" stroke="currentColor" stroke-width="1.2" focusable="false" aria-hidden="true">${body}</svg>`;
  return span;
}

/** Retourne la pièce (tel un tampon) : animation « se pose » sur un élément, sauf si l'utilisateur préfère moins de mouvement. */
export function settle(el: Element | null | undefined): void {
  if (!el || typeof window.matchMedia !== 'function' || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  el.classList.remove('settle');
  void (el as HTMLElement).offsetWidth;
  el.classList.add('settle');
  el.addEventListener('animationend', () => el.classList.remove('settle'), { once: true });
}
