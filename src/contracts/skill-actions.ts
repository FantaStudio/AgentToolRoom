import * as z from 'zod/mini';
import {
  catalogueFileRefSchema,
  catalogueSnapshotSchema,
  customSourceIdSchema,
  pathSchema,
  providerSchema,
} from './catalogue';

const skillDestinationSchema = z.discriminatedUnion('scope', [
  z.strictObject({ scope: z.literal('home'), provider: providerSchema }),
  z.strictObject({
    scope: z.literal('project'),
    provider: providerSchema,
    project: pathSchema,
  }),
  z.strictObject({ scope: z.literal('source'), id: customSourceIdSchema }),
]);

export const copySkillArguments = z.tuple([
  catalogueFileRefSchema,
  skillDestinationSchema,
]);
export const updateSkillArguments = z.tuple([catalogueFileRefSchema]);

export const skillActionStates = [
  'copied',
  'updated',
  'cancelled',
  'exists',
  'reserved',
  'not-collection',
  'stale',
  'busy',
  'changed-source',
  'unsupported',
  'unavailable',
  'runtime-unavailable',
  'rate-limited',
  'current',
  'failed',
] as const;

export const skillActionResultSchema = z.strictObject({
  state: z.enum(skillActionStates),
  snapshot: z.nullable(catalogueSnapshotSchema),
  backupPath: z.nullable(pathSchema),
});

export const skillActionChannels = {
  copy: 'toolroom:skills:copy',
  update: 'toolroom:skills:update',
} as const;

export type SkillDestination = z.infer<typeof skillDestinationSchema>;
export type SkillActionState = (typeof skillActionStates)[number];
export type SkillActionResult = z.infer<typeof skillActionResultSchema>;
