/** Pages légales statiques (contenu provisoire mais honnête : compte Orqea obligatoire). Le texte reste en français ; en anglais, un résumé précède la page. */

import { type Lang, type MessageKey, tIn } from '../i18n/index.js';

export interface LegalPage {
  slug: string;
  title: string;
  sections: readonly { heading: string; text: string }[];
}

export const legalPages: readonly LegalPage[] = [
  {
    slug: 'mentions-legales',
    title: 'Mentions légales',
    sections: [
      {
        heading: 'Éditeur',
        text: 'Éditeur : Erwann Laplante, à titre personnel. Directeur de la publication : Erwann Laplante. Adresse : À compléter. Contact : À compléter. Ces informations seront renseignées avant l’ouverture publique du service.',
      },
      {
        heading: 'Hébergement',
        text: 'Hébergeur : À compléter (nom, adresse et contact), dès le choix définitif de l’hébergement.',
      },
      {
        heading: 'Propriété',
        text: 'Le logo, la charte et les puzzles d’Interlude sont des créations originales du projet.',
      },
    ],
  },
  {
    slug: 'confidentialite',
    title: 'Confidentialité',
    sections: [
      {
        heading: 'Compte Orqea obligatoire',
        text: 'Interlude ne se joue qu’avec un compte Orqea : il n’existe aucun mode invité, aucun pseudonyme local et aucune partie sans connexion. Sans session Orqea, seules la page d’invitation à ouvrir Interlude depuis Orqea et les pages légales sont affichées, et rien n’est enregistré.',
      },
      {
        heading: 'Données sur le serveur d’Interlude',
        text: 'Quand vous ouvrez Interlude depuis Orqea, le serveur d’Interlude crée une session identifiée par un cookie technique (interlude_sid, HttpOnly, valable 12 h) et conserve : votre identifiant Orqea et votre nom affiché, l’identifiant et le nom de votre équipe, vos résultats de jeux (temps, coups et instants de départ des parties), vos messages du fil d’équipe, vos défis et la date de votre accord (voir ci-dessous). Le jeton Orqea reçu à l’ouverture est conservé chiffré (scellé) côté serveur, n’est jamais renvoyé au navigateur ni journalisé, et ne sert qu’à interroger Orqea, dont à revérifier périodiquement (toutes les 5 minutes environ) que votre identité Orqea est toujours valide. Aucun résultat de jeu n’est transmis à Orqea.',
      },
      {
        heading: 'Information et accord à la première connexion',
        text: 'À votre première connexion, un écran vous présente les données traitées, la finalité, la durée de conservation et vos droits. Vous devez cliquer sur « J’accepte » pour jouer ; « Refuser et quitter » vous déconnecte sans rien enregistrer. Votre accord (version de la notice et date) est conservé sur le serveur ; il est redemandé si la notice change de façon substantielle. Le traitement repose sur cet accord : vous pouvez le retirer à tout moment en supprimant votre compte.',
      },
      {
        heading: 'Stockage dans votre navigateur',
        text: 'Une fois connecté, votre navigateur garde localement (localStorage) la reprise de la partie en cours, vos jours résolus et votre choix de son. Ces données sont effacées quand vous vous déconnectez, supprimez votre compte ou ouvrez Interlude avec un autre compte Orqea. Aucun autre cookie n’est déposé.',
      },
      {
        heading: 'Finalité et durée de conservation',
        text: 'Ces données servent uniquement au classement d’équipe, au classement de saison (cumul des points du mois, calculé à partir de vos résultats classés) et aux badges (séries de 7 et 30 jours, tous les jeux du jour, premier de l’équipe), visibles par les membres de votre équipe avec votre nom affiché, aux séries de jours, au fil d’équipe, aux défis et à l’overlay de progression des agents. Elles sont conservées jusqu’à la suppression de votre compte Interlude. Un compte sans aucune activité (ni connexion, ni résultat, ni message) pendant 12 mois est supprimé automatiquement, avec toutes ses données, comme par une suppression demandée par vous. Cette durée de 12 mois est provisoire et peut être ajustée.',
      },
      {
        heading: 'Aucun suivi',
        text: 'Pas de traceur, pas de statistiques d’audience, pas de publicité, et aucune utilisation de vos données pour entraîner un modèle.',
      },
      {
        heading: 'Vos droits',
        text: 'L’écran Équipe permet d’exporter vos données au format JSON et de supprimer votre compte Interlude et ses données (la suppression efface aussi les données locales de ce navigateur).',
      },
      {
        heading: 'Hébergement des données',
        text: 'Hébergeur : À compléter (voir les mentions légales).',
      },
    ],
  },
  {
    slug: 'cgu',
    title: 'Conditions d’utilisation',
    sections: [
      {
        heading: 'Usage',
        text: 'Interlude est un divertissement gratuit, fourni tel quel, sans garantie de disponibilité. Un puzzle par jeu et par jour, identique pour tout le monde.',
      },
      {
        heading: 'Comportement',
        text: 'Merci de ne pas détourner le service ni de tenter d’en perturber le fonctionnement.',
      },
      {
        heading: 'Évolution',
        text: 'Ces conditions sont provisoires et seront complétées avant l’ouverture publique du service.',
      },
    ],
  },
];

export function findLegal(slug: string): LegalPage | undefined {
  return legalPages.find((p) => p.slug === slug);
}

/** Titre d'une page dans la langue demandée (le texte de la page, lui, reste en français). */
export function legalTitle(page: LegalPage, lang: Lang): string {
  return tIn(lang, `legal.title.${page.slug}` as MessageKey);
}

/** Résumé anglais d'une page légale, ou null en français (la page est alors lue telle quelle). */
export function legalSummary(page: LegalPage, lang: Lang): string | null {
  return lang === 'fr' ? null : tIn(lang, `legal.summary.${page.slug}` as MessageKey);
}
