import { expect, test } from '@playwright/test';
import { login } from './orqea-login';

test('Respire : tracé au clavier et à la souris, annulation, reset', async ({ page }) => {
  await login(page);
  await page.getByRole('button', { name: /Respire/ }).click();

  const cells = page.locator('.respire-cell');
  const count = await cells.count();
  const n = Math.round(Math.sqrt(count));
  expect(n * n).toBe(count);
  expect([5, 6]).toContain(n);
  const status = page.getByRole('status');
  await expect(status).toContainText('Commencez par la case 1');

  // Le puzzle du jour est inconnu : on repère la case 1 et un voisin sans numéro dans le DOM.
  const start = await cells.evaluateAll((els) => els.findIndex((el) => (el as HTMLElement).dataset.num === '1'));
  expect(start).toBeGreaterThanOrEqual(0);
  const col = start % n;
  const row = Math.floor(start / n);
  const dirs: [string, number, boolean][] = [
    ['ArrowRight', start + 1, col < n - 1],
    ['ArrowLeft', start - 1, col > 0],
    ['ArrowDown', start + n, row < n - 1],
    ['ArrowUp', start - n, row > 0],
  ];
  let chosen: [string, number] | null = null;
  for (const [key, idx, ok] of dirs) {
    if (ok && (await cells.nth(idx).getAttribute('data-num')) === '') {
      chosen = [key, idx];
      break;
    }
  }
  expect(chosen).not.toBeNull();
  const [key, next] = chosen as [string, number];

  // Souris : un clic sur le 1 démarre le tracé.
  await cells.nth(start).click();
  await expect(cells.nth(start)).toHaveAttribute('data-head', 'true');
  await expect(status).toContainText(`Tracé : 1 / ${count}`);

  // Clavier : la flèche prolonge le tracé et déplace le focus.
  await cells.nth(start).focus();
  await page.keyboard.press(key);
  await expect(cells.nth(next)).toBeFocused();
  await expect(cells.nth(next)).toHaveAttribute('data-path', 'true');
  await expect(status).toContainText(`Tracé : 2 / ${count}`);

  // Retour arrière annule le dernier pas.
  await page.keyboard.press('Backspace');
  await expect(cells.nth(next)).toHaveAttribute('data-path', 'false');
  await expect(status).toContainText(`Tracé : 1 / ${count}`);

  // Retour sur le 1 puis glisser vers le voisin.
  const a = await cells.nth(start).boundingBox();
  const b = await cells.nth(next).boundingBox();
  expect(a).not.toBeNull();
  expect(b).not.toBeNull();
  await page.mouse.move((a?.x ?? 0) + (a?.width ?? 0) / 2, (a?.y ?? 0) + (a?.height ?? 0) / 2);
  await page.mouse.down();
  await page.mouse.move((b?.x ?? 0) + (b?.width ?? 0) / 2, (b?.y ?? 0) + (b?.height ?? 0) / 2, { steps: 5 });
  await page.mouse.up();
  await expect(cells.nth(next)).toHaveAttribute('data-path', 'true');

  // Recommencer efface le tracé.
  await page.getByRole('button', { name: 'Recommencer' }).click();
  await expect(cells.nth(start)).toHaveAttribute('data-path', 'false');
  await expect(status).toContainText('Commencez par la case 1');
  await expect(cells.first()).toHaveAttribute('aria-label', /Ligne 1, colonne 1/);
});
