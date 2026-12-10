import { expect, test, type Frame } from '@playwright/test';
import { acceptNotice, registerUser } from './orqea-login';

// Build « iframe » d'Interlude (4176) dans l'hôte Orqea simulé (4174). Voir orqea.spec.ts.
const HOST = 'http://localhost:4174/orqea-host.html';
const APP_ORIGIN = 'http://localhost:4176';

const setHidden = (frame: Frame, hidden: boolean): Promise<void> =>
  frame.evaluate((h) => {
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => h });
    document.dispatchEvent(new Event('visibilitychange'));
  }, hidden);

test('réglage de notification système et pastille « (n) » dans le titre', async ({ page, context, request }) => {
  // Chromium évalue la permission d'une iframe d'après la page hôte : on l'accorde aux deux origines.
  await context.grantPermissions(['notifications'], { origin: APP_ORIGIN });
  await context.grantPermissions(['notifications'], { origin: 'http://localhost:4174' });
  const { token } = await registerUser(request, 'Alice Martin');
  await page.goto(`${HOST}?token=${token}`);
  const app = page.frameLocator('#interlude');
  await acceptNotice(app);
  await expect(app.getByText('Connecté via Orqea : Alice Martin')).toBeVisible();
  await page.getByRole('button', { name: 'Envoyer progression' }).click();

  const frame = page.frames().find((f) => f.url().startsWith(APP_ORIGIN));
  if (!frame) throw new Error('iframe Interlude introuvable');

  // Opt-in : désactivé au départ, mémorisé après le clic.
  const toggle = app.getByRole('checkbox', { name: 'Me prévenir même si l’onglet est en arrière-plan' });
  await expect(toggle).not.toBeChecked();
  await toggle.check();
  await expect(toggle).toBeChecked();
  expect(await frame.evaluate(() => localStorage.getItem('interlude:v1:notify'))).toBe('on');

  // Onglet visible : pas de pastille.
  await page.getByRole('button', { name: 'Envoyer task-done' }).click();
  await expect(app.getByText('Tâche terminée : Rédiger le rapport')).toBeVisible();
  await expect.poll(() => frame.title()).toBe('Interlude');

  // Onglet caché : pastille, effacée au retour.
  await setHidden(frame, true);
  await page.getByRole('button', { name: 'Envoyer task-done' }).click();
  await expect.poll(() => frame.title()).toBe('(1) Interlude');
  await setHidden(frame, false);
  await expect.poll(() => frame.title()).toBe('Interlude');

  // Décochage : choix mémorisé.
  await toggle.uncheck();
  expect(await frame.evaluate(() => localStorage.getItem('interlude:v1:notify'))).toBe('off');
});

test('notifications refusées par le navigateur : réglage désactivé avec explication', async ({ page, request }) => {
  const { token } = await registerUser(request, 'Bob Durand');
  await page.addInitScript(() => {
    Object.defineProperty(Notification, 'permission', { configurable: true, get: () => 'denied' });
  });
  await page.goto(`${HOST}?token=${token}`);
  const app = page.frameLocator('#interlude');
  await acceptNotice(app);
  await page.getByRole('button', { name: 'Envoyer progression' }).click();
  await expect(app.getByRole('checkbox', { name: /Me prévenir/ })).toBeDisabled();
  await expect(app.getByText('Notifications bloquées dans les réglages du navigateur.')).toBeVisible();
});
