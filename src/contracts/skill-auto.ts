import * as z from 'zod/mini';
import { catalogueFileRefSchema } from './catalogue';
import { skillIdSchema } from './skill-management';

export const skillAutoRunSchema = z.strictObject({
  at: z.iso.datetime(),
  state: z.enum(['current', 'updated', 'skipped', 'partial', 'unavailable']),
});

export const skillAutoStatusSchema = z.nullable(
  z.strictObject({
    enabled: z.boolean(),
    locations: z.int().check(z.nonnegative()),
    lastRun: z.nullable(skillAutoRunSchema),
  }),
);

export const getSkillAutoUpdateArguments = z.tuple([skillIdSchema]);
export const setSkillAutoUpdateArguments = z.tuple([
  catalogueFileRefSchema,
  z.boolean(),
]);

export const skillAutoChannels = {
  get: 'toolroom:skills:get-auto-update',
  set: 'toolroom:skills:set-auto-update',
} as const;

export type SkillAutoRun = z.infer<typeof skillAutoRunSchema>;
export type SkillAutoStatus = z.infer<typeof skillAutoStatusSchema>;
