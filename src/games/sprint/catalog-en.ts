/**
 * Texte anglais des cartes de Sprint, dans le même ordre que `CATALOG` (l'indice sert d'identifiant de carte : le
 * puzzle du jour est identique dans les deux langues, seul le texte affiché change). Comme en français, chaque carte
 * commence par un mot-indice qui désigne une seule colonne : Fix, Regression, Crash, Repair (Bug) ;
 * Add, Create, Allow, Integrate (Feature) ; Document, Write, Describe, Illustrate (Docs).
 */
export const CATALOG_EN: readonly string[] = [
  'Fix the Send button that no longer responds to clicks',
  'Fix the 500 error on login',
  'Regression: filters reset on reload',
  'Crash when opening an empty file',
  'Fix the date displayed one day too early',
  'Repair the duplicate e-mail notifications',
  'Fix the text cut off on small screens',
  'Crash when uploading an image that is too large',
  'Regression: alphabetical sorting ignores accents',
  'Repair the expired password reset link',
  'Fix the wrong cart total with a promo code',
  'Regression: dark mode makes the text unreadable',
  'Add a CSV export of tasks',
  'Create a team statistics dashboard',
  'Allow dragging and dropping cards between columns',
  'Add full-text search in comments',
  'Integrate sign-in with a work account',
  'Create reusable project templates',
  'Allow assigning a task to several people',
  'Add a keyboard shortcut to create a card',
  'Integrate reminders into the calendar',
  'Create an optional dark theme',
  'Allow duplicating an entire board',
  'Add a progress indicator per batch',
  'Document the local installation step by step',
  'Write the repository contribution guide',
  'Describe the environment variables in the README',
  'Document the public API routes',
  'Illustrate the sign-up flow with screenshots',
  'Write the FAQ for newcomers',
  'Describe the production deployment procedure',
  'Document the branch naming conventions',
  'Write the December release notes',
  'Illustrate the architecture with an up-to-date diagram',
  'Describe how the permissions system works',
  'Write the incident management policy',
];
