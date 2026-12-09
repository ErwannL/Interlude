/** Titre du document : reflète l'écran courant (« Pausa · Interlude »), pour l'onglet et les lecteurs d'écran. */

export const APP_TITLE = 'Interlude';

export function titleFor(page?: string): string {
  return page ? `${page} · ${APP_TITLE}` : APP_TITLE;
}

export function setPageTitle(page?: string, doc: Document = document): void {
  doc.title = titleFor(page);
}
