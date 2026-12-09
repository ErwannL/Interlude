/** Client API partagé de l'application : un 401 sur une route authentifiée (session expirée ou révoquée) ramène à la page « Interlude s'ouvre depuis Orqea », un 403 `consent_required` à la notice d'information. */
import { ApiClient } from './client';
import { getConnection, hasServerSession, setConnection } from './connection';

export const api = new ApiClient({
  onUnauthorized: () => {
    if (hasServerSession()) setConnection(null);
  },
  // Notice périmée ou jamais acceptée (403 `consent_required`) : retour à l'écran d'information.
  onConsentRequired: () => {
    const c = getConnection();
    if (c?.consent.accepted) setConnection({ ...c, consent: { ...c.consent, accepted: false } });
  },
});
