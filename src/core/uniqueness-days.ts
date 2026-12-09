/**
 * Jours testés par les suites d'unicité des solutions (tests uniquement, jamais importé par le code des jeux).
 * `UNIQUENESS_DAYS` (entier 1..3650) fixe le nombre de jours consécutifs à partir du 2026-12-08 (début du chantier : les puzzles joués dès la mise en service sont couverts) ;
 * 365 par défaut (une année complète de graines quotidiennes).
 */
export const UNIQUENESS_START = Date.UTC(2026, 11, 8);

function readCount(): number {
  const raw = process.env.UNIQUENESS_DAYS;
  const n = raw === undefined || raw === '' ? 365 : Number(raw);
  if (!Number.isInteger(n) || n < 1 || n > 3650) throw new Error(`UNIQUENESS_DAYS invalide : ${String(raw)}`);
  return n;
}

export const UNIQUENESS_DAYS = readCount();

/** Clés de jour `YYYY-MM-DD` (UTC), consécutives depuis le 2026-12-08. */
export const uniquenessDays: readonly string[] = Array.from({ length: UNIQUENESS_DAYS }, (_, i) =>
  new Date(UNIQUENESS_START + i * 86_400_000).toISOString().slice(0, 10),
);
