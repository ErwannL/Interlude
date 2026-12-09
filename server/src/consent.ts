/**
 * Version de la notice d'information affichée à la première connexion (src/orqea/consent.ts, côté front).
 * À incrémenter à chaque changement de fond de la notice (données traitées, finalités, durée de conservation,
 * droits) : chaque joueur doit alors l'accepter de nouveau avant de jouer.
 */
export const NOTICE_VERSION = 2;
/* v2 : saisons et badges (classement de saison et badges visibles par l'équipe, carte 261). */

/** Routes qui restent accessibles tant que la notice n'est pas acceptée (la session est déjà vérifiée en amont). */
export const CONSENT_EXEMPT_PATHS: readonly string[] = ['/api/me', '/api/me/export', '/api/consent'];
