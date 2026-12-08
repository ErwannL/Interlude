// Somme la taille de dist/ et échoue au-delà de 5 Mo (budget du projet Interlude).
import { readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

const LIMIT = 5 * 1024 * 1024;
const dir = process.argv[2] ?? 'dist';

function total(d) {
  let sum = 0;
  for (const entry of readdirSync(d, { withFileTypes: true })) {
    const p = join(d, entry.name);
    sum += entry.isDirectory() ? total(p) : statSync(p).size;
  }
  return sum;
}

let size;
try {
  size = total(dir);
} catch {
  console.error(`check-size : dossier "${dir}" introuvable (lancer npm run build avant).`);
  process.exit(1);
}
const mb = (size / 1024 / 1024).toFixed(2);
console.log(`Taille totale de ${dir}/ : ${size} octets (${mb} Mo), limite 5 Mo`);
if (size > LIMIT) {
  console.error('Budget dépassé : plus de 5 Mo.');
  process.exit(1);
}
