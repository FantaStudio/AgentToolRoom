import * as z from 'zod/mini';

export const agentClientsSchema = z.enum([
  'codex',
  'cursor',
  'vscode',
  'claude',
]);
const copyTarget = z.union([agentClientsSchema, z.literal('context')]);
export const copyAgentIntegrationArguments = z.tuple([copyTarget]);
export const agentIntegrationChannel = 'toolroom:agent-integration:copy';
export const agentIntegrationCopyResult = z.boolean();
export type AgentIntegrationClient = z.infer<typeof agentClientsSchema>;
export type AgentIntegrationCopy = z.infer<typeof copyTarget>;
