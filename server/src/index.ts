import { createApp } from './app.js';
import { loadConfig } from './config.js';
import { Store } from './db.js';
import { createOrqeaClient } from './orqea.js';

const config = loadConfig();
const store = new Store(config.dbPath);
const app = createApp({ config, store, orqea: createOrqeaClient(config.orqeaApiUrl, config.orqeaTimeoutMs) });

app.server.listen(config.port, config.host, () => {
  console.log(`Interlude à l'écoute sur ${config.host}:${config.port}`);
});

function shutdown(): void {
  void app.close().then(() => {
    store.close();
    process.exit(0);
  });
}
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
