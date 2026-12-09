/**
 * Notice d'information de première connexion (RGPD) : affichée après l'ouverture de la session Orqea, tant que le joueur
 * n'a pas accepté la version courante. L'acceptation est enregistrée et contrôlée côté serveur (403 `consent_required`) ;
 * ce module ne fait que présenter la notice. La version vient du serveur (`server/src/consent.ts`) : tout changement de
 * fond du texte ci-dessous exige d'incrémenter NOTICE_VERSION côté serveur.
 */

import { t } from '../i18n';

export interface ConsentContent {
  title: string;
  intro: string;
  sections: readonly { heading: string; items: readonly string[] }[];
  privacyLink: { href: string; label: string };
  accept: string;
  refuse: string;
}

/** Contenu de la notice, lu dans la langue courante à chaque accès (la langue peut changer entre deux écrans). */
export const CONSENT_CONTENT: ConsentContent = {
  get title() {
    return t('consent.title');
  },
  get intro() {
    return t('consent.intro');
  },
  get sections() {
    return [
      { heading: t('consent.h.data'), items: [t('consent.data.1'), t('consent.data.2'), t('consent.data.3'), t('consent.data.4')] },
      { heading: t('consent.h.purpose'), items: [t('consent.purpose')] },
      { heading: t('consent.h.retention'), items: [t('consent.retention')] },
      { heading: t('consent.h.rights'), items: [t('consent.rights')] },
    ];
  },
  get privacyLink() {
    return { href: '#/confidentialite', label: t('consent.privacy') };
  },
  get accept() {
    return t('consent.accept');
  },
  get refuse() {
    return t('consent.refuse');
  },
};

export interface ConsentHandlers {
  onAccept(): void;
  onRefuse(): void;
}

export interface ConsentView {
  nodes: HTMLElement[];
  /** Message d'état (erreur d'enregistrement) lu par les lecteurs d'écran. */
  setStatus(text: string): void;
  /** Bloque ou débloque les deux boutons pendant un appel au serveur. */
  setBusy(busy: boolean): void;
}

/** Construit l'écran de notice : un titre, les rubriques, le lien vers la politique et les deux boutons. */
export function buildConsent(handlers: ConsentHandlers, doc: Document = document, content: ConsentContent = CONSENT_CONTENT): ConsentView {
  const h1 = doc.createElement('h1');
  h1.textContent = content.title;
  const intro = doc.createElement('p');
  intro.textContent = content.intro;
  const article = doc.createElement('article');
  article.className = 'legal consent-notice';
  article.setAttribute('aria-labelledby', 'consent-titre');
  h1.id = 'consent-titre';
  const kicker = doc.createElement('p');
  kicker.className = 'kicker';
  kicker.textContent = t('consent.kicker');
  article.append(kicker, h1, intro);
  for (const s of content.sections) {
    const h2 = doc.createElement('h2');
    h2.textContent = s.heading;
    const ul = doc.createElement('ul');
    for (const item of s.items) {
      const li = doc.createElement('li');
      li.textContent = item;
      ul.append(li);
    }
    article.append(h2, ul);
  }
  const link = doc.createElement('a');
  link.href = content.privacyLink.href;
  link.textContent = content.privacyLink.label;
  const linkP = doc.createElement('p');
  linkP.append(link);

  const accept = doc.createElement('button');
  accept.type = 'button';
  accept.className = 'btn primary';
  accept.textContent = content.accept;
  const refuse = doc.createElement('button');
  refuse.type = 'button';
  refuse.className = 'btn';
  refuse.textContent = content.refuse;
  accept.addEventListener('click', () => handlers.onAccept());
  refuse.addEventListener('click', () => handlers.onRefuse());
  const actions = doc.createElement('div');
  actions.className = 'actions';
  actions.append(accept, refuse);
  const status = doc.createElement('p');
  status.setAttribute('role', 'status');

  return {
    nodes: [article, linkP, actions, status],
    setStatus: (text) => {
      status.textContent = text;
    },
    setBusy: (busy) => {
      accept.disabled = busy;
      refuse.disabled = busy;
    },
  };
}
