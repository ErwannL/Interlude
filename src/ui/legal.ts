/** Pages légales statiques (contenu provisoire mais honnête : invité local, ou connecté via Orqea). */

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
        heading: 'Mode invité : tout reste dans votre navigateur',
        text: 'Sans connexion Orqea, Interlude enregistre votre progression, vos séries de jours, votre équipe locale et votre choix de son dans le stockage local de votre navigateur (localStorage). Aucun cookie n’est déposé et rien n’est envoyé à un serveur.',
      },
      {
        heading: 'Connecté via Orqea : données sur le serveur d’Interlude',
        text: 'Quand vous ouvrez Interlude depuis Orqea, le serveur d’Interlude crée une session identifiée par un cookie technique (interlude_sid, HttpOnly, valable 12 h) et conserve : votre identifiant Orqea et votre nom affiché, l’identifiant de votre équipe, vos résultats de jeux, vos messages du fil d’équipe et vos défis. Le jeton Orqea reçu à l’ouverture est conservé chiffré (scellé) côté serveur, n’est jamais renvoyé au navigateur ni journalisé, et ne sert qu’à interroger Orqea, dont à revérifier périodiquement (toutes les 5 minutes environ) que votre identité Orqea est toujours valide. Aucun résultat de jeu n’est transmis à Orqea.',
      },
      {
        heading: 'Finalité et durée de conservation',
        text: 'Ces données servent uniquement au classement d’équipe, aux séries de jours, au fil d’équipe, aux défis et à l’overlay de progression des agents. Elles sont conservées jusqu’à la suppression de votre compte Interlude.',
      },
      {
        heading: 'Aucun suivi',
        text: 'Pas de traceur, pas de statistiques d’audience, pas de publicité, et aucune utilisation de vos données pour entraîner un modèle.',
      },
      {
        heading: 'Vos droits',
        text: 'Connecté, l’écran Équipe permet d’exporter vos données au format JSON et de supprimer votre compte Interlude et ses données. En mode invité, videz les données du site dans votre navigateur pour tout effacer.',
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
