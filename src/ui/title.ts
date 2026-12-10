/** Titre du document : reflète l'écran courant (« Pausa · Interlude »), pour l'onglet et les lecteurs d'écran. */

export const APP_TITLE = 'Interlude';

let badge = 0;
let currentPage: string | undefined;

export function titleFor(page?: string): string {
  return page ? `${page} · ${APP_TITLE}` : APP_TITLE;
}

export function setPageTitle(page?: string, doc: Document = document): void {
  currentPage = page;
  render(doc);
}

/** Pastille « (n) » devant le titre : tâches terminées pendant que l'onglet était caché. 0 l'enlève. */
export function setTitleBadge(count: number, doc: Document = document): void {
  badge = Math.max(0, Math.floor(count));
  render(doc);
}

function render(doc: Document): void {
  const base = titleFor(currentPage);
  doc.title = badge > 0 ? `(${badge}) ${base}` : base;
}
