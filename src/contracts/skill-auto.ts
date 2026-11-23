import * as z from 'zod/mini';
import { catalogueFileRefSchema } from './catalogue';
import { gitSkillSourceFields, skillIdSchema } from './skill-management';

const outcomes = [
  'current',
  'updated',
  'skipped',
  'partial',
  'unavailable',
  'runtime-unavailable',
] as const;

export const skillAutoRunSchema = z.strictObject({
  at: z.iso.datetime(),
  state: z.enum(outcomes),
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
  nextCheckAt: z.nullable(z.iso.datetime()),
};
export const skillAutoStatusSchema = z.nullable(z.strictObject(statusFields));
const skillAutoItemSchema = z.strictObject({
  ...statusFields,
  ...skillAutoSourceFields,
  reference: z.nullable(catalogueFileRefSchema),
});
export const skillAutoListSchema = z.array(skillAutoItemSchema);

const progressFields = {
  completed: z.int().check(z.nonnegative()),
  total: z.int().check(z.positive()),
};
const skillAutoActivitySchema = z.strictObject({
  source: skillIdSchema,
  name: skillAutoSourceFields.name,
  stage: z.discriminatedUnion('phase', [
    z.strictObject({ phase: z.literal('checking') }),
    z.strictObject({ phase: z.literal('downloading'), ...progressFields }),
    z.strictObject({ phase: z.literal('preparing-engine') }),
    z.strictObject({ phase: z.literal('applying'), ...progressFields }),
    z.strictObject({
      phase: z.literal('finished'),
      outcome: z.enum([...outcomes, 'cancelled']),
    }),
  ]),
});
export const skillAutoOverviewSchema = z.strictObject({
  enabledCount: z.int().check(z.nonnegative()),
  activity: z.nullable(skillAutoActivitySchema),
});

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
  overview: 'toolroom:skills:auto-update-overview',
  overviewChanged: 'toolroom:skills:auto-update-overview-changed',
} as const;

export type SkillAutoRun = z.infer<typeof skillAutoRunSchema>;
export type SkillAutoStatus = z.infer<typeof skillAutoStatusSchema>;
export type SkillAutoAction = z.infer<typeof skillAutoActionSchema>;
export type SkillAutoItem = z.infer<typeof skillAutoItemSchema>;
export type SkillAutoActivity = z.infer<typeof skillAutoActivitySchema>;
export type SkillAutoOverview = z.infer<typeof skillAutoOverviewSchema>;
