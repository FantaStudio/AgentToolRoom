import * as z from 'zod/mini';
import { pathSchema, providerSchema } from './catalogue';
import { skillIdSchema, skillWebSourceSchema } from './skill-management';

const text = z.string().check(z.minLength(1), z.maxLength(256));
export const marketKindSchema = z.enum(['skill', 'mcp', 'agent', 'plugin']);
const marketFeedSchema = z.enum([
  'toolroom',
  'skills',
  'registry',
  'copilot',
  'codex',
  'claude-official',
  'claude-community',
  'claude-work',
  'anthropic-skills',
  'cursor',
  'gemini',
  'voltagent',
  'skillsmp',
  'clawhub',
  'github-mcp',
]);
export type MarketFeed = z.infer<typeof marketFeedSchema>;

export const marketplaceFeeds: Record<MarketKind, readonly MarketFeed[]> = {
  skill: ['toolroom', 'skills', 'clawhub', 'anthropic-skills', 'skillsmp'],
  mcp: ['registry', 'github-mcp'],
  agent: ['copilot', 'voltagent'],
  plugin: [
    'codex',
    'claude-official',
    'cursor',
    'copilot',
    'claude-community',
    'claude-work',
    'gemini',
  ],
};
const marketCategorySchema = z.enum([
  'development',
  'data',
  'design',
  'testing',
  'automation',
  'documentation',
  'ai',
  'productivity',
  'uncategorized',
]);
const cursorSchema = z.string().check(z.minLength(1), z.maxLength(1024));
const descriptionSchema = z.string().check(z.maxLength(2048));
export const marketCountSchema = z.int().check(z.nonnegative());
const marketMeasureSchema = z.strictObject({
  kind: z.enum(['installs', 'downloads', 'stars', 'repository-stars']),
  value: marketCountSchema,
});

const marketItemSchema = z.strictObject({
  id: skillIdSchema,
  kind: marketKindSchema,
  category: marketCategorySchema,
  name: text,
  description: z.nullable(descriptionSchema),
  loadDescription: z.optional(z.literal(true)),
  measures: z.optional(z.array(marketMeasureSchema).check(z.maxLength(4))),
  source: z.enum([...marketFeedSchema.options, 'github']),
  origin: text,
  url: skillWebSourceSchema,
  version: z.nullable(text),
  setup: z.enum(['ready', 'configuration', 'editor']),
});

const marketPackageSchema = z.extend(marketItemSchema, {
  providers: z.array(providerSchema),
  endpoint: z.nullable(skillWebSourceSchema),
  definitionPath: z.nullable(pathSchema),
  agent: z.nullable(
    z.strictObject({
      format: z.enum(['toml', 'markdown', 'copilot-markdown']),
      target: z.nullable(z.enum(['vscode', 'github-copilot'])),
      tools: z.nullable(z.array(text).check(z.maxLength(64))),
    }),
  ),
});

const clawHubBrowseSchema = z.strictObject({
  order: z.enum(['recommended', 'downloads', 'stars']),
  minDownloads: z.optional(marketCountSchema),
  minStars: z.optional(marketCountSchema),
});
export type ClawHubBrowse = z.infer<typeof clawHubBrowseSchema>;

const marketBrowseSchema = z.strictObject({
  kind: z.enum(['all', ...marketKindSchema.options]),
  category: z.enum(['all', ...marketCategorySchema.options]),
  source: z.enum(['all', ...marketFeedSchema.options]),
  query: z.string().check(z.trim(), z.maxLength(128)),
  cursor: z.nullable(cursorSchema),
  clawHub: z.optional(clawHubBrowseSchema),
});
const marketReferenceSchema = z.discriminatedUnion('type', [
  z.strictObject({ type: z.literal('id'), id: skillIdSchema }),
  z.strictObject({
    type: z.literal('url'),
    url: skillWebSourceSchema,
  }),
]);
const marketDestinationSchema = z.strictObject({
  provider: providerSchema,
  project: z.nullable(pathSchema),
});

export const marketBrowseResultSchema = z.strictObject({
  state: z.enum(['ready', 'partial', 'unavailable', 'rate-limited']),
  items: z.array(marketItemSchema).check(z.maxLength(120)),
  cursor: z.nullable(cursorSchema),
  total: z.nullable(marketCountSchema),
  failures: z
    .array(
      z.strictObject({
        source: marketFeedSchema,
        state: z.enum(['unavailable', 'rate-limited']),
      }),
    )
    .check(z.maxLength(marketFeedSchema.options.length)),
});
export const marketDescriptionSchema = z.nullable(descriptionSchema);
export const marketWeeklyInstallsSchema = z
  .array(marketCountSchema)
  .check(z.minLength(2), z.maxLength(16));
export const marketPopularitySchema = z.nullable(
  z.strictObject({
    installs: z.optional(marketCountSchema),
    repositoryStars: z.optional(marketCountSchema),
    weeklyInstalls: z.optional(marketWeeklyInstallsSchema),
  }),
);
export const marketTranslationSchema = z.discriminatedUnion('state', [
  z.strictObject({
    state: z.literal('translated'),
    text: z.string().check(z.minLength(1), z.maxLength(4096)),
    original: descriptionSchema,
  }),
  z.strictObject({ state: z.literal('original') }),
  z.strictObject({ state: z.literal('unavailable') }),
]);
export const marketResolveResultSchema = z.strictObject({
  state: z.enum([
    'ready',
    'invalid',
    'unsupported',
    'unavailable',
    'rate-limited',
  ]),
  packages: z.array(marketPackageSchema).check(z.maxLength(80)),
});
export const marketPlanResultSchema = z.strictObject({
  state: z.enum([
    'ready',
    'conflict',
    'unsupported',
    'copilot-cli-format',
    'unavailable',
    'rate-limited',
    'stale',
  ]),
  ticket: z.nullable(skillIdSchema),
  paths: z.array(pathSchema).check(z.maxLength(4)),
  shared: z.boolean(),
  resources: z.array(pathSchema).check(z.maxLength(256)),
  keepsBackup: z.boolean(),
  description: z.nullable(z.string().check(z.maxLength(2048))),
});
export const marketInstallResultSchema = z.strictObject({
  state: z.enum([
    'installed',
    'conflict',
    'unsupported',
    'copilot-cli-format',
    'unavailable',
    'stale',
    'busy',
    'runtime-unavailable',
    'failed',
    'partial',
  ]),
  paths: z.array(pathSchema).check(z.maxLength(4)),
  backupPath: z.nullable(pathSchema),
});

export const marketplaceChannels = {
  browse: 'toolroom:marketplace:browse',
  description: 'toolroom:marketplace:description',
  popularity: 'toolroom:marketplace:popularity',
  translation: 'toolroom:marketplace:translation',
  resolve: 'toolroom:marketplace:resolve',
  plan: 'toolroom:marketplace:plan',
  install: 'toolroom:marketplace:install',
  source: 'toolroom:marketplace:source',
  editor: 'toolroom:marketplace:editor',
} as const;
export const marketBrowseArguments = z.tuple([marketBrowseSchema]);
export const marketResolveArguments = z.tuple([marketReferenceSchema]);
export const marketPlanArguments = z.tuple([
  skillIdSchema,
  marketDestinationSchema,
]);
export const marketIdArguments = z.tuple([skillIdSchema]);
export const marketSourceArguments = z.tuple([
  skillIdSchema,
  z.optional(z.literal('catalogue')),
]);

export type MarketKind = z.infer<typeof marketKindSchema>;
export type MarketCategory = z.infer<typeof marketCategorySchema>;
export type MarketItem = z.infer<typeof marketItemSchema>;
export type MarketMeasure = z.infer<typeof marketMeasureSchema>;
export type MarketPopularity = NonNullable<
  z.infer<typeof marketPopularitySchema>
>;
export type MarketTranslation = z.infer<typeof marketTranslationSchema>;
export type MarketPackage = z.infer<typeof marketPackageSchema>;
export type MarketBrowse = z.infer<typeof marketBrowseSchema>;
export type MarketReference = z.infer<typeof marketReferenceSchema>;
export type MarketDestination = z.infer<typeof marketDestinationSchema>;
export type MarketBrowseResult = z.infer<typeof marketBrowseResultSchema>;
export type MarketResolveResult = z.infer<typeof marketResolveResultSchema>;
export type MarketPlanResult = z.infer<typeof marketPlanResultSchema>;
export type MarketInstallResult = z.infer<typeof marketInstallResultSchema>;
