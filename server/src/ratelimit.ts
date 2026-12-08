/** Limiteur à fenêtre fixe d'une minute, en mémoire. */
export class RateLimiter {
  private readonly hits = new Map<string, { windowStart: number; count: number }>();

  constructor(private readonly now: () => number = Date.now) {}

  /** Renvoie null si la requête passe, sinon le nombre de secondes avant la prochaine fenêtre. */
  hit(key: string, limit: number): number | null {
    const t = this.now();
    const e = this.hits.get(key);
    if (!e || t - e.windowStart >= 60_000) {
      this.hits.set(key, { windowStart: t, count: 1 });
      return null;
    }
    e.count += 1;
    return e.count > limit ? Math.max(1, Math.ceil((e.windowStart + 60_000 - t) / 1000)) : null;
  }

  sweep(): void {
    const t = this.now();
    for (const [k, e] of this.hits) if (t - e.windowStart >= 60_000) this.hits.delete(k);
  }
}
