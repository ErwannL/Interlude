/** Texte de résultat partageable et copie presse-papier. */

import { t } from '../i18n';
import { formatDuration } from './timer';

export interface ResultInfo {
  gameName: string;
  day: string;
  timeMs: number;
  streak?: number;
  /** Partie ratée : ✕ à la place du temps, pas de série. */
  failed?: boolean;
  /** Partie en mode détendu (non classée) : signalé dans le texte partagé. */
  relaxed?: boolean;
}

export function formatResult({ gameName, day, timeMs, streak, failed, relaxed }: ResultInfo): string {
  if (failed) return ['Interlude', gameName, day, '✕', ...(relaxed ? [t('result.relaxedTag')] : [])].join(' · ');
  const parts = ['Interlude', gameName, day, formatDuration(timeMs)];
  if (relaxed) parts.push(t('result.relaxedTag'));
  if (streak !== undefined && streak > 0) parts.push(`🔥${streak}`);
  return parts.join(' · ');
}

export interface ClipboardLike {
  writeText(text: string): Promise<void>;
}

export type CopyMethod = 'clipboard' | 'execCommand' | 'failed';

/** Copie via l'API Clipboard, puis execCommand en repli. */
export async function copyText(
  text: string,
  clipboard: ClipboardLike | undefined = globalThis.navigator?.clipboard,
  doc: Document | undefined = globalThis.document,
): Promise<CopyMethod> {
  try {
    if (clipboard) {
      await clipboard.writeText(text);
      return 'clipboard';
    }
  } catch {
    /* repli ci-dessous */
  }
  if (doc?.body) {
    const area = doc.createElement('textarea');
    area.value = text;
    area.setAttribute('readonly', '');
    area.style.position = 'fixed';
    area.style.opacity = '0';
    doc.body.appendChild(area);
    area.select();
    try {
      if (doc.execCommand('copy')) return 'execCommand';
    } catch {
      /* échec */
    } finally {
      area.remove();
    }
  }
  return 'failed';
}
