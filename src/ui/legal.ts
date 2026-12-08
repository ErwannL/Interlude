/** Pages légales statiques (contenu provisoire mais honnête : tout reste dans le navigateur). */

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
        text: 'Interlude est un espace de mini-jeux proposé avec Orqea. Les coordonnées complètes de l’éditeur et de l’hébergeur seront publiées avant l’ouverture publique du service.',
      },
      {
        heading: 'Hébergement',
        text: 'Site statique, sans serveur applicatif. L’hébergeur sera indiqué ici dès son choix définitif.',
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
        heading: 'Vos données restent chez vous',
        text: 'Interlude enregistre votre progression, vos séries de jours et votre choix de son dans le stockage local de votre navigateur (localStorage). Rien n’est envoyé à un serveur.',
      },
      {
        heading: 'Aucun suivi',
        text: 'Pas de cookie, pas de traceur, pas de statistiques d’audience, pas de publicité.',
      },
      {
        heading: 'Vos droits',
        text: 'Vous pouvez tout effacer à tout moment en vidant les données du site dans votre navigateur. Aucun compte n’est nécessaire pour l’instant.',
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
        text: 'Ces conditions sont provisoires et seront complétées lors de l’intégration à Orqea.',
      },
    ],
  },
];

export function findLegal(slug: string): LegalPage | undefined {
  return legalPages.find((p) => p.slug === slug);
}
