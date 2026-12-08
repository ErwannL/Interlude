/** Client API partagé de l'application : un 401 sur une route authentifiée ramène en mode invité. */
import { ApiClient } from './client';
import { hasServerSession, setConnection } from './connection';

export const api = new ApiClient({
  onUnauthorized: () => {
    if (hasServerSession()) setConnection(null);
  },
});
