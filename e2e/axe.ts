// Aide commune des audits d'accessibilité (axe-core, WCAG 2.0/2.1 A et AA).
import AxeBuilder from '@axe-core/playwright';
import { expect, type Page } from '@playwright/test';

// wcag22aa : WCAG 2.2 AA (dont la taille minimale des cibles, 2.5.8).
export const TAGS = ['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'];
export const THEMES = ['light', 'dark'] as const;
export const WIDTHS = [
  { label: '1280 px', width: 1280, height: 800 },
  { label: '360 px', width: 360, height: 640 },
];

/** Échoue avec le détail des violations axe de l'état courant de la page. */
export async function audit(page: Page, where: string): Promise<void> {
  const { violations } = await new AxeBuilder({ page }).withTags(TAGS).analyze();
  const report = violations.map(
    (v) => `${v.id} (${v.impact}) : ${v.help}\n` + v.nodes.map((n) => `   ${n.target.join(' ')} -> ${n.failureSummary?.split('\n').slice(1).join(' ')}`).join('\n'),
  );
  expect(report, `${where} : violations axe`).toEqual([]);
}
