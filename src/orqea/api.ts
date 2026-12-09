/** Client API partagé de l'application : un 401 sur une route authentifiée (session expirée ou révoquée) ramène à la page « Interlude s'ouvre depuis Orqea ». */
import { ApiClient } from './client';
import { hasServerSession, setConnection } from './connection';

export const api = new ApiClient({
  onUnauthorized: () => {
    if (hasServerSession()) setConnection(null);
  },
});
