// Faux Orqea pour les tests e2e (jamais déployé). Réutilise server/test/fake-orqea.ts (Node >= 22.18 retire les types).
// API Orqea simulée : 127.0.0.1:4177. Contrôle pour les tests (Playwright) : 127.0.0.1:4178
//   GET /health | POST /users {token, who} | POST /revoke {token} | POST /agents {tasks, done}
import { createServer } from 'node:http';
import { startFakeOrqea } from '../server/test/fake-orqea.ts';

const orqea = await startFakeOrqea(4177);

const control = createServer((req, res) => {
  const chunks = [];
  req.on('data', (c) => chunks.push(c));
  req.on('end', () => {
    const send = (status, body) => {
      res.writeHead(status, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(body));
    };
    try {
      const body = chunks.length > 0 ? JSON.parse(Buffer.concat(chunks).toString('utf8')) : {};
      if (req.method === 'GET' && req.url === '/health') return send(200, { ok: true });
      if (req.method === 'POST' && req.url === '/users') orqea.addUser(body.token, body.who);
      else if (req.method === 'POST' && req.url === '/revoke') orqea.revoke(body.token);
      else if (req.method === 'POST' && req.url === '/agents') orqea.setAgents(body);
      else return send(404, { error: 'not_found' });
      send(200, { ok: true });
    } catch {
      send(400, { error: 'bad_request' });
    }
  });
});
control.listen(4178, '127.0.0.1');

function shutdown() {
  control.close();
  void orqea.close().then(() => process.exit(0));
}
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
