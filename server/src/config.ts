import path from 'node:path';

export interface Config {
  port: number;
  host: string;
  orqeaApiUrl: string;
  sessionSecret: string;
  dbPath: string;
  cookieSecure: boolean;
  frameAncestors: string;
  staticDir: string;
  /** URL d'Orqea (cible du bouton « Ouvrir Orqea » de l'écran sans session) ; null si absente ou invalide. */
  orqeaAppUrl: string | null;
  trustProxy: boolean;
  sessionTtlMs: number;
  orqeaTimeoutMs: number;
  /** Âge maximal (ms) de la dernière validation du jeton auprès d'Orqea avant revalidation (0 = à chaque requête). */
  orqeaRevalidateMs: number;
  /** Requêtes par minute et par IP (routes /api). */
  rateLimitPerMin: number;
  /** Requêtes par minute et par utilisateur connecté. */
  userRateLimitPerMin: number;
  /** Requêtes par minute et par IP sur POST /api/session. */
  sessionRateLimitPerMin: number;
  /** Purge des comptes sans activité depuis ce nombre de jours (0 = désactivée). Décision provisoire : 365. */
  inactivePurgeDays: number;
}

function bool(v: string | undefined, fallback: boolean): boolean {
  if (v === undefined || v === '') return fallback;
  return !['false', '0', 'no', 'off'].includes(v.toLowerCase());
}

function int(v: string | undefined, fallback: number): number {
  if (v === undefined || v === '') return fallback;
  const n = Number(v);
  if (!Number.isInteger(n) || n < 0) throw new Error(`Valeur numérique invalide : ${v}`);
  return n;
}

const SOURCE_RE = /^[A-Za-z0-9:/.*'_-]+$/;

/** Valide la liste de sources frame-ancestors (jetons séparés par des espaces). */
export function parseFrameAncestors(v: string | undefined): string {
  const raw = (v ?? '').trim();
  if (raw === '') return "'self'";
  const tokens = raw.split(/\s+/);
  if (!tokens.every((t) => SOURCE_RE.test(t))) throw new Error('FRAME_ANCESTORS invalide');
  return tokens.join(' ');
}

/** URL http(s) sans identifiants, normalisée ; null sinon. */
export function parseAppUrl(raw: string | undefined): string | null {
  const value = raw?.trim();
  if (!value) return null;
  try {
    const u = new URL(value);
    if ((u.protocol !== 'https:' && u.protocol !== 'http:') || u.username || u.password) return null;
    return u.href;
  } catch {
    return null;
  }
}

const HOST_RE = /^[a-z0-9]([a-z0-9_-]{0,62})$/;

/**
 * ORQEA_API_PRIVATE_HOSTS : noms d'hôtes (sans point, donc jamais un domaine public) joignables en HTTP
 * parce qu'ils vivent sur un réseau Docker privé de la même machine (ex. `orqea_backend` sur la VM
 * qui héberge Orqea et Interlude côte à côte). Vide par défaut : HTTPS obligatoire hors boucle locale.
 */
export function parsePrivateHosts(v: string | undefined): string[] {
  const raw = (v ?? '').trim();
  if (raw === '') return [];
  const hosts = raw.split(/[\s,]+/).map((h) => h.toLowerCase());
  if (!hosts.every((h) => HOST_RE.test(h))) throw new Error('ORQEA_API_PRIVATE_HOSTS invalide (noms sans point)');
  return hosts;
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const sessionSecret = env['SESSION_SECRET'] ?? '';
  if (sessionSecret.length < 32) throw new Error('SESSION_SECRET manquant ou trop court (32 caractères minimum)');
  const orqeaApiUrl = (env['ORQEA_API_URL'] ?? '').replace(/\/+$/, '');
  const privateHosts = parsePrivateHosts(env['ORQEA_API_PRIVATE_HOSTS']);
  try {
    const u = new URL(orqeaApiUrl);
    const loopback = ['localhost', '127.0.0.1', '[::1]'].includes(u.hostname);
    const clearOk = loopback || privateHosts.includes(u.hostname);
    // Le jeton Orqea part en Bearer : jamais en clair hors boucle locale ou réseau privé déclaré.
    if (u.protocol !== 'https:' && !(u.protocol === 'http:' && clearOk)) throw new Error('protocole');
  } catch {
    throw new Error('ORQEA_API_URL manquant ou invalide (HTTPS obligatoire hors boucle locale et ORQEA_API_PRIVATE_HOSTS)');
  }
  return {
    // PORT (compose) désigne le port publié sur l'hôte ; le serveur écoute sur LISTEN_PORT dans le conteneur.
    port: int(env['LISTEN_PORT'], 8787),
    host: env['HOST'] ?? '0.0.0.0',
    orqeaApiUrl,
    sessionSecret,
    dbPath: env['DB_PATH'] ?? path.resolve('data', 'interlude.db'),
    cookieSecure: bool(env['COOKIE_SECURE'], true),
    frameAncestors: parseFrameAncestors(env['FRAME_ANCESTORS']),
    staticDir: path.resolve(env['STATIC_DIR'] ?? 'dist'),
    // VITE_ORQEA_APP_URL (déjà dans .env en production) sert de repli : une seule variable à renseigner.
    orqeaAppUrl: parseAppUrl(env['ORQEA_APP_URL'] ?? env['VITE_ORQEA_APP_URL']),
    trustProxy: bool(env['TRUST_PROXY'], false),
    sessionTtlMs: 12 * 3_600_000,
    orqeaTimeoutMs: 5000,
    orqeaRevalidateMs: int(env['ORQEA_REVALIDATE_SECONDS'], 300) * 1000,
    rateLimitPerMin: int(env['RATE_LIMIT_PER_MIN'], 60),
    userRateLimitPerMin: int(env['USER_RATE_LIMIT_PER_MIN'], 60),
    sessionRateLimitPerMin: int(env['SESSION_RATE_LIMIT_PER_MIN'], 10),
    inactivePurgeDays: int(env['INACTIVE_PURGE_DAYS'], 365),
  };
}
