/** Reflet de la langue sur le document (navigateur uniquement : ce fichier n'est pas compilé pour le serveur). */
import { getLang, t } from './index';

/** Reflète la langue sur le document : attribut `lang`, titre, description et lien d'évitement. */
export function applyLang(doc: Document): void {
  doc.documentElement.lang = getLang();
  const skip = doc.querySelector('.skip');
  if (skip) skip.textContent = t('app.skip');
  const meta = doc.querySelector('meta[name="description"]');
  if (meta) meta.setAttribute('content', t('app.description'));
}
