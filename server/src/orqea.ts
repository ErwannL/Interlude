/** Client des deux routes Orqea appelées par Interlude (voir CONTRAT_ORQEA.md). */
import { z } from 'zod';

/** Identifiant Orqea : chaîne imprimable de 1 à 128 caractères, sans contrôle/format/séparateur de ligne. */
export const orqeaUserId = z
  .string()
  .min(1)
  .max(128)
  .refine((v) => !/[\p{Cc}\p{Cf}\p{Cs}\p{Co}\p{Cn}\p{Zl}\p{Zp}]/u.test(v), 'invalid_id');

export const meSchema = z.object({
  user: z.object({ id: orqeaUserId, displayName: z.string().min(1).max(200) }),
  board: z.object({ id: z.string().min(1).max(200), name: z.string().min(1).max(200) }),
  /**
   * Cercle personnel (facultatif) : l'utilisateur et chaque personne avec qui il partage un board Orqea et qui a accès
   * à Interlude. Présent, il borne tout ce que le joueur voit (classement, saison, badges, fil, défis).
   */
  circle: z.array(z.object({ id: orqeaUserId, displayName: z.string().min(1).max(200) })).max(1000).optional(),
});

/** Identifiants du cercle, soi compris et sans doublon ; `null` si Orqea n'en donne pas. */
export function circleIds(me: OrqeaMe): string[] | null {
  if (!me.circle) return null;
  return [...new Set([me.user.id, ...me.circle.map((p) => p.id)])];
}

export const agentsSchema = z.object({
  tasks: z
    .array(z.object({ id: z.string().min(1).max(200), title: z.string().min(1).max(300), progress: z.number().min(0).max(1) }))
    .max(50),
  done: z
    .array(z.object({ taskId: z.string().min(1).max(200), title: z.string().min(1).max(300), at: z.iso.datetime({ offset: true }) }))
    .max(50),
});

export type OrqeaMe = z.infer<typeof meSchema>;
export type OrqeaAgents = z.infer<typeof agentsSchema>;

export type OrqeaResult<T> =
  | { ok: true; data: T }
  | { ok: false; reason: 'unauthorized' | 'unavailable' | 'invalid' };

export interface OrqeaClient {
  me(token: string): Promise<OrqeaResult<OrqeaMe>>;
  agents(token: string): Promise<OrqeaResult<OrqeaAgents>>;
}

const MAX_RESPONSE_CHARS = 256 * 1024;

export function createOrqeaClient(baseUrl: string, timeoutMs: number): OrqeaClient {
  async function call<T>(route: string, token: string, schema: z.ZodType<T>): Promise<OrqeaResult<T>> {
    try {
      const res = await fetch(`${baseUrl}/api/apps/interlude/${route}`, {
        method: 'GET',
        headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' },
        redirect: 'error',
        signal: AbortSignal.timeout(timeoutMs),
      });
      if (res.status === 401 || res.status === 403) return { ok: false, reason: 'unauthorized' };
      if (!res.ok) return { ok: false, reason: 'unavailable' };
      const text = await res.text();
      if (text.length > MAX_RESPONSE_CHARS) return { ok: false, reason: 'invalid' };
      const parsed = schema.safeParse(JSON.parse(text));
      return parsed.success ? { ok: true, data: parsed.data } : { ok: false, reason: 'invalid' };
    } catch (e) {
      return { ok: false, reason: e instanceof SyntaxError ? 'invalid' : 'unavailable' };
    }
  }
  return {
    me: (token) => call('me', token, meSchema),
    agents: (token) => call('agents', token, agentsSchema),
  };
}
