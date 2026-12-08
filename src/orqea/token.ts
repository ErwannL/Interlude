/** Lecture du jeton Orqea dans le fragment d'URL (`#orqea_token=<jeton>`), puis effacement immédiat. */

const PARAM = 'orqea_token';
/** Charset du contrat (CONTRAT_ORQEA.md §2), 8192 caractères maximum. */
const TOKEN_RE = /^[A-Za-z0-9._~+/=-]{1,8192}$/;

export interface HashSplit {
  /** Jeton valide, ou null (absent ou hors charset). */
  token: string | null;
  /** Fragment restant (sans `#`), p. ex. une route `/equipe`. */
  rest: string;
  /** Vrai si un paramètre orqea_token était présent (à effacer même s'il est invalide). */
  found: boolean;
}

/** Sépare le jeton du reste du fragment. Accepte `#orqea_token=x` et `#/route&orqea_token=x`. */
export function splitHash(hash: string): HashSplit {
  const raw = hash.startsWith('#') ? hash.slice(1) : hash;
  let token: string | null = null;
  let found = false;
  const kept: string[] = [];
  for (const part of raw.split('&')) {
    if (part.startsWith(`${PARAM}=`)) {
      found = true;
      let value = part.slice(PARAM.length + 1);
      try {
        value = decodeURIComponent(value);
      } catch {
        value = '';
      }
      if (token === null && TOKEN_RE.test(value)) token = value;
    } else {
      kept.push(part);
    }
  }
  return { token, rest: kept.join('&'), found };
}

export interface LocationLike {
  readonly pathname: string;
  readonly search: string;
  readonly hash: string;
}

export interface HistoryLike {
  readonly state: unknown;
  replaceState(data: unknown, unused: string, url?: string | null): void;
}

/**
 * Retire le jeton de l'URL (replaceState, sans recharger) et le renvoie.
 * Le jeton n'est ni journalisé ni stocké : l'appelant l'envoie une fois au serveur.
 */
export function takeTokenFromUrl(loc: LocationLike = location, hist: HistoryLike = history): string | null {
  const { token, rest, found } = splitHash(loc.hash);
  if (!found) return null;
  hist.replaceState(hist.state, '', `${loc.pathname}${loc.search}${rest ? `#${rest}` : ''}`);
  return token;
}
