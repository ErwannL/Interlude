/**
 * Notice d'information de première connexion (RGPD) : affichée après l'ouverture de la session Orqea, tant que le joueur
 * n'a pas accepté la version courante. L'acceptation est enregistrée et contrôlée côté serveur (403 `consent_required`) ;
 * ce module ne fait que présenter la notice. La version vient du serveur (`server/src/consent.ts`) : tout changement de
 * fond du texte ci-dessous exige d'incrémenter NOTICE_VERSION côté serveur.
 */

import { getLang, t, tIn } from '../i18n';

export interface ConsentContent {
  title: string;
  kicker: string;
  intro: string;
  /** Résumé anglais placé au-dessus de la notice (null en français). */
  summary: string | null;
  sections: readonly { heading: string; items: readonly string[] }[];
  privacyLink: { href: string; label: string };
  accept: string;
  refuse: string;
}

/**
 * Texte de référence de la notice : toujours en français, quelle que soit la langue de l'interface (comme les pages
 * légales). En anglais, un court résumé et les libellés des boutons sont ajoutés ; le texte français porte lang="fr".
 */
export const CONSENT_CONTENT: ConsentContent = {
  title: 'Avant de jouer : vos données dans Interlude',
  kicker: 'Avant le lever de rideau',
  intro:
    'Interlude utilise votre compte Orqea. Avant votre première partie, voici ce que le serveur d’Interlude enregistre et pourquoi. Vous devez accepter pour jouer.',
  get summary() {
    return getLang() === 'fr' ? null : tIn(getLang(), 'consent.summary');
  },
  sections: [
    {
      heading: 'Données traitées',
      items: [
        'Votre identifiant Orqea et votre nom affiché, reçus d’Orqea.',
        'Votre équipe (identifiant et nom du tableau Orqea).',
        'Vos résultats, temps et journaux de coups, et les instants de départ de vos parties.',
        'Vos défis et vos messages du fil d’équipe, visibles par les membres de votre équipe.',
      ],
    },
    {
      heading: 'Finalité',
      items: ['Classement d’équipe et de saison, badges, séries de jours, fil d’équipe, défis et progression de vos agents. Aucun suivi, aucune publicité, aucun entraînement de modèle.'],
    },
    { heading: 'Durée de conservation', items: ['Jusqu’à la suppression de votre compte Interlude, ou après 12 mois sans aucune activité (suppression automatique).'] },
    {
      heading: 'Vos droits',
      items: ['Export de vos données et suppression de votre compte à tout moment depuis l’écran Équipe ; vous pouvez retirer votre accord en supprimant votre compte.'],
    },
  ],
  privacyLink: { href: '#/confidentialite', label: 'Lire la politique de confidentialité' },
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
  const body = doc.createElement('div');
  if (content.summary !== null) body.lang = 'fr';
  h1.textContent = content.title;
  const intro = doc.createElement('p');
  intro.textContent = content.intro;
  const article = doc.createElement('article');
  article.className = 'legal consent-notice';
  article.setAttribute('aria-labelledby', 'consent-titre');
  h1.id = 'consent-titre';
  const kicker = doc.createElement('p');
  kicker.className = 'kicker';
  kicker.textContent = content.kicker;
  body.append(kicker, h1, intro);
  if (content.summary !== null) {
    const summary = doc.createElement('p');
    summary.className = 'legal-summary';
    summary.lang = 'en';
    summary.textContent = content.summary;
    article.append(summary);
  }
  article.append(body);
  for (const s of content.sections) {
    const h2 = doc.createElement('h2');
    h2.textContent = s.heading;
    const ul = doc.createElement('ul');
    for (const item of s.items) {
      const li = doc.createElement('li');
      li.textContent = item;
      ul.append(li);
    }
    body.append(h2, ul);
  }
  const link = doc.createElement('a');
  link.href = content.privacyLink.href;
  link.textContent = content.privacyLink.label;
  const linkP = doc.createElement('p');
  if (content.summary !== null) link.lang = 'fr';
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
