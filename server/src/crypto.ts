import { createCipheriv, createDecipheriv, createHash, hkdfSync, randomBytes } from 'node:crypto';

/** Clé AES-256 dérivée de SESSION_SECRET (HKDF-SHA256). */
export function deriveKey(secret: string): Buffer {
  return Buffer.from(hkdfSync('sha256', secret, 'interlude-v1', 'orqea-token-seal', 32));
}

/** Chiffre `plain` (AES-256-GCM). Format : base64(iv 12 | tag 16 | chiffré). `aad` lie le scellé à son contexte. */
export function seal(key: Buffer, plain: string, aad: string): string {
  const iv = randomBytes(12);
  const c = createCipheriv('aes-256-gcm', key, iv);
  c.setAAD(Buffer.from(aad));
  const enc = Buffer.concat([c.update(plain, 'utf8'), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), enc]).toString('base64');
}

/** Déchiffre ; renvoie null si le scellé est altéré ou lié à un autre contexte. */
export function unseal(key: Buffer, sealed: string, aad: string): string | null {
  try {
    const buf = Buffer.from(sealed, 'base64');
    if (buf.length < 29) return null;
    const d = createDecipheriv('aes-256-gcm', key, buf.subarray(0, 12));
    d.setAAD(Buffer.from(aad));
    d.setAuthTag(buf.subarray(12, 28));
    return Buffer.concat([d.update(buf.subarray(28)), d.final()]).toString('utf8');
  } catch {
    return null;
  }
}

export function newSessionId(): string {
  return randomBytes(32).toString('base64url');
}

export function hashSessionId(id: string): string {
  return createHash('sha256').update(id).digest('hex');
}
