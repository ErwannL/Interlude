// Connexion de test via le faux Orqea (e2e/fake-orqea-server.mjs) : compte Orqea obligatoire, aucun mode invité.
// Le faux Orqea est piloté par HTTP sur 4178 ; le vrai serveur Interlude (4173) l'appelle sur 4177.
import { expect, type APIRequestContext, type Page } from '@playwright/test';

const CONTROL = 'http://127.0.0.1:4178';

let counter = 0;
export function unique(): string {
  counter += 1;
  return `${Date.now().toString(36)}${counter}${Math.random().toString(36).slice(2, 6)}`;
}

export async function control(request: APIRequestContext, path: string, body: unknown): Promise<void> {
  const res = await request.post(`${CONTROL}${path}`, { data: body });
  expect(res.ok()).toBe(true);
}

/** Enregistre un utilisateur auprès du faux Orqea et renvoie son jeton. */
export async function registerUser(
  request: APIRequestContext,
  displayName: string,
  sharedBoardId?: string,
): Promise<{ token: string; userId: string; boardId: string }> {
  const id = unique();
  const token = `tok-${id}`;
  const userId = `user-${id}`;
  const boardId = sharedBoardId ?? `board-${id}`;
  await control(request, '/users', {
    token,
    who: { user: { id: userId, displayName }, board: { id: boardId, name: 'Équipe e2e' } },
  });
  return { token, userId, boardId };
}

/** Accepte la notice d'information de première connexion (RGPD) quand elle s'affiche. */
export async function acceptNotice(page: Pick<Page, 'getByRole'>): Promise<void> {
  const accept = page.getByRole('button', { name: 'J’accepte' });
  await expect(accept).toBeVisible();
  await accept.click();
  await expect(accept).toBeHidden();
}

/**
 * Ouvre Interlude comme Orqea le fait : `#orqea_token=<jeton>`, puis accepte la notice. Par défaut, un nouvel utilisateur dans sa propre équipe.
 */
export async function login(
  page: Page,
  opts: { name?: string; boardId?: string; acceptNotice?: boolean } = {},
): Promise<{ token: string; userId: string; boardId: string; name: string }> {
  const name = opts.name ?? 'Alice Martin';
  const user = await registerUser(page.request, name, opts.boardId);
  await page.goto(`/#orqea_token=${user.token}`);
  // Par défaut, la notice d'information de première connexion est acceptée ; `acceptNotice: false` la laisse affichée.
  if (opts.acceptNotice === false) return { ...user, name };
  await acceptNotice(page);
  await expect(page.getByText(`Connecté via Orqea : ${name}`)).toBeVisible();
  return { ...user, name };
}
