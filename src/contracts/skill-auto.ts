import * as z from 'zod/mini';
import { catalogueFileRefSchema } from './catalogue';
import { gitSkillSourceFields, skillIdSchema } from './skill-management';

export const skillAutoRunSchema = z.strictObject({
  at: z.iso.datetime(),
  state: z.enum(['current', 'updated', 'skipped', 'partial', 'unavailable']),
});

export const skillAutoSourceFields = {
  ...gitSkillSourceFields,
  name: z.string().check(z.minLength(1), z.maxLength(256)),
};
const statusFields = {
  source: skillIdSchema,
  enabled: z.boolean(),
  locations: z.int().check(z.nonnegative()),
  lastRun: z.nullable(skillAutoRunSchema),
};
export const skillAutoStatusSchema = z.nullable(z.strictObject(statusFields));
const skillAutoItemSchema = z.strictObject({
  ...statusFields,
  ...skillAutoSourceFields,
  reference: z.nullable(catalogueFileRefSchema),
});
export const skillAutoListSchema = z.array(skillAutoItemSchema);

export const getSkillAutoUpdateArguments = z.tuple([skillIdSchema]);
const skillAutoActionSchema = z.discriminatedUnion('type', [
  z.strictObject({
    type: z.literal('enable'),
    source: skillIdSchema,
    reference: catalogueFileRefSchema,
  }),
  z.strictObject({
    type: z.literal('disable'),
    source: skillIdSchema,
    id: z.nullable(skillIdSchema),
  }),
]);
export const setSkillAutoUpdateArguments = z.tuple([skillAutoActionSchema]);

export const skillAutoChannels = {
  get: 'toolroom:skills:get-auto-update',
  list: 'toolroom:skills:list-auto-updates',
  set: 'toolroom:skills:set-auto-update',
  changed: 'toolroom:skills:auto-update-file-change',
} as const;

export type SkillAutoRun = z.infer<typeof skillAutoRunSchema>;
export type SkillAutoStatus = z.infer<typeof skillAutoStatusSchema>;
export type SkillAutoAction = z.infer<typeof skillAutoActionSchema>;
export type SkillAutoItem = z.infer<typeof skillAutoItemSchema>;
