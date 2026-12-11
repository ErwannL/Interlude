/**
 * Faux serveur Orqea (routes /api/apps/interlude/me et /agents), réutilisable par les tests e2e.
 * Usage : const orqea = await startFakeOrqea(); orqea.addUser('tok', {...}); ... await orqea.close();
 */
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';

export interface FakeUser {
  user: { id: string; displayName: string };
  board: { id: string; name: string };
  /** Cercle personnel (facultatif), comme le renvoie Orqea : soi et les collaborateurs ayant accès à Interlude. */
  circle?: { id: string; displayName: string }[];
}

export interface FakeAgents {
  tasks: { id: string; title: string; progress: number }[];
  done: { taskId: string; title: string; at: string }[];
}

export interface FakeOrqea {
  url: string;
  /** Enregistre un jeton valide. */
  addUser(token: string, who: FakeUser): void;
  /** Invalide un jeton (le serveur répond 401). */
  revoke(token: string): void;
  setAgents(a: unknown): void;
  /** Force un statut HTTP sur les deux routes (null pour revenir au comportement normal). */
  forceStatus(status: number | null): void;
  /** Retarde les réponses (ms), pour tester le délai d'attente. */
  setDelay(ms: number): void;
  /** Jetons reçus (en-tête Authorization) par route, dans l'ordre. */
  readonly calls: { route: string; auth: string | undefined }[];
  close(): Promise<void>;
}

export async function startFakeOrqea(port = 0): Promise<FakeOrqea> {
  const users = new Map<string, FakeUser>();
  const calls: { route: string; auth: string | undefined }[] = [];
  let agents: unknown = { tasks: [], done: [] };
  let forced: number | null = null;
  let delay = 0;

  const server: Server = createServer((req, res) => {
    const route = (req.url ?? '').split('?')[0] ?? '';
    const auth = req.headers.authorization;
    calls.push({ route, auth });
    const reply = (): void => {
      const send = (status: number, body: unknown): void => {
        res.writeHead(status, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify(body));
      };
      if (forced !== null) return send(forced, { error: 'forced' });
      const token = /^Bearer (.+)$/.exec(auth ?? '')?.[1];
      const who = token ? users.get(token) : undefined;
      if (!who) return send(401, { error: 'unauthorized' });
      if (req.method === 'GET' && route === '/api/apps/interlude/me') return send(200, who);
      if (req.method === 'GET' && route === '/api/apps/interlude/agents') return send(200, agents);
      send(404, { error: 'not_found' });
    };
    if (delay > 0) setTimeout(reply, delay);
    else reply();
  });
  await new Promise<void>((resolve) => server.listen(port, '127.0.0.1', resolve));
  const { port: actualPort } = server.address() as AddressInfo;

  return {
    url: `http://127.0.0.1:${actualPort}`,
    addUser: (token, who) => void users.set(token, who),
    revoke: (token) => void users.delete(token),
    setAgents: (a) => {
      agents = a;
    },
    forceStatus: (s) => {
      forced = s;
    },
    setDelay: (ms) => {
      delay = ms;
    },
    calls,
    close: () =>
      new Promise<void>((resolve) => {
        server.close(() => resolve());
        server.closeAllConnections();
      }),
  };
}
