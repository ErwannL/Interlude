/** Contrat de messages Interlude <-> Orqea (postMessage, version 1). */
import { z } from 'zod';

export const PROTOCOL_VERSION = 1 as const;

export const authMessage = z.object({
  v: z.literal(PROTOCOL_VERSION),
  type: z.literal('orqea:auth'),
  token: z.string().min(1).max(8192),
  /** Expiration en millisecondes depuis l'epoch. */
  expiresAt: z.number().int().positive(),
  user: z.object({ id: z.string().min(1).max(200), displayName: z.string().min(1).max(200) }),
  team: z.object({ id: z.string().min(1).max(200), name: z.string().min(1).max(200) }),
});

export const agentProgressMessage = z.object({
  v: z.literal(PROTOCOL_VERSION),
  type: z.literal('orqea:agent-progress'),
  tasks: z
    .array(
      z.object({
        id: z.string().min(1).max(200),
        title: z.string().min(1).max(300),
        progress: z.number().min(0).max(1),
      }),
    )
    .max(50),
});

export const taskDoneMessage = z.object({
  v: z.literal(PROTOCOL_VERSION),
  type: z.literal('orqea:task-done'),
  taskId: z.string().min(1).max(200),
  title: z.string().min(1).max(300),
});

export const inboundMessage = z.discriminatedUnion('type', [
  authMessage,
  agentProgressMessage,
  taskDoneMessage,
]);

export const readyMessage = z.object({
  v: z.literal(PROTOCOL_VERSION),
  type: z.literal('interlude:ready'),
});

export type AuthMessage = z.infer<typeof authMessage>;
export type AgentProgressMessage = z.infer<typeof agentProgressMessage>;
export type TaskDoneMessage = z.infer<typeof taskDoneMessage>;
export type InboundMessage = z.infer<typeof inboundMessage>;
export type ReadyMessage = z.infer<typeof readyMessage>;

/** Valide un message entrant ; `null` si la forme ou la version est invalide. */
export function parseInbound(data: unknown): InboundMessage | null {
  const result = inboundMessage.safeParse(data);
  return result.success ? result.data : null;
}

export function readyPayload(): ReadyMessage {
  return { v: PROTOCOL_VERSION, type: 'interlude:ready' };
}
