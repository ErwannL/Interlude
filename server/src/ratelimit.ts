import { createHmac, hkdfSync } from 'node:crypto';
import type { Store } from './db.js';

const WINDOW_MS = 60_000;

/** Interface commune : `hit` renvoie null si la requête passe, sinon le nombre de secondes avant la prochaine fenêtre. */
export interface Limiter {
  hit(key: string, limit: number, route?: string): number | null;
  sweep(): void;
}

const retryAfter = (windowStart: number, t: number): number => Math.max(1, Math.ceil((windowStart + WINDOW_MS - t) / 1000));

/** Limiteur à fenêtre fixe d'une minute, en mémoire (tests, instance unique). */
export class RateLimiter implements Limiter {
  private readonly hits = new Map<string, { windowStart: number; count: number }>();

  constructor(private readonly now: () => number = Date.now) {}

  hit(key: string, limit: number, route = 'default'): number | null {
    const t = this.now();
    const k = `${route}\0${key}`;
    const e = this.hits.get(k);
    if (!e || t - e.windowStart >= WINDOW_MS) {
      this.hits.set(k, { windowStart: t, count: 1 });
      return null;
    }
    e.count += 1;
    return e.count > limit ? retryAfter(e.windowStart, t) : null;
  }

  sweep(): void {
    const t = this.now();
    for (const [k, e] of this.hits) if (t - e.windowStart >= WINDOW_MS) this.hits.delete(k);
  }
}

/**
 * Limiteur à fenêtre fixe d'une minute adossé à SQLite : partagé entre instances utilisant le même fichier, et
 * conservé au redémarrage. Les clés (IP, utilisateur) ne sont jamais stockées en clair : HMAC-SHA256 avec un secret serveur.
 */
export class SqliteRateLimiter implements Limiter {
  private readonly hmacKey: Buffer;

  constructor(
    private readonly store: Store,
    secret: string,
    private readonly now: () => number = Date.now,
  ) {
    this.hmacKey = Buffer.from(hkdfSync('sha256', secret, 'interlude-v1', 'rate-limit-key-hash', 32));
  }

  hit(key: string, limit: number, route = 'default'): number | null {
    const t = this.now();
    const keyHash = createHmac('sha256', this.hmacKey).update(key).digest('hex');
    const { windowStart, count } = this.store.rateHit(keyHash, route, t, WINDOW_MS);
    return count > limit ? retryAfter(windowStart, t) : null;
  }

  sweep(): void {
    this.store.purgeRateLimits(this.now(), WINDOW_MS);
  }
}
