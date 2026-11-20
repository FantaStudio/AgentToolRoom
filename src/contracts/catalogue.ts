import * as z from 'zod/mini';
import {
  skillIdSchema,
  skillProvenanceSchema,
  skillWebSourceSchema,
} from './skill-management';

export const editors = [
  'codex',
  'cursor',
  'vscode',
  'windsurf',
  'zed',
  'zcode',
] as const;
export const entryKinds = ['skill', 'mcp', 'agent'] as const;
export const providers = {
  codex: 'Codex',
  cursor: 'Cursor',
  copilot: 'VS Code / Copilot',
  claude: 'Claude Code',
  kilo: 'Kilo Code',
  roo: 'Roo Code',
  cline: 'Cline',
  opencode: 'OpenCode',
  gemini: 'Gemini CLI',
  windsurf: 'Windsurf',
  zed: 'Zed',
  zcode: 'ZCode',
  continue: 'Continue',
} as const;

const editorSchema = z.enum(editors);
export const providerSchema = z.custom<ProviderId>(isProvider);

export function isProvider(value: unknown): value is ProviderId {
  return typeof value === 'string' && Object.hasOwn(providers, value);
}

export const providerIds = Object.keys(providers).filter(isProvider);

const kindSchema = z.enum(entryKinds);
const mcpFormatSchema = z.enum([
  'mcp_servers',
  'mcpServers',
  'servers',
  'mcp',
  'mcp.servers',
  'context_servers',
  'continue-yaml',
]);
export const pathSchema = z.string().check(z.minLength(1), z.maxLength(4096));
const labelSchema = z.string().check(z.minLength(1), z.maxLength(256));
const fileRevisionSchema = z.string().check(z.regex(/^[a-f0-9]{64}$/u));
export const customSourceIdSchema = z.int().check(z.positive());
const sourceSelectionSchema = z.strictObject({
  provider: providerSchema,
  kind: z.enum(['directory', 'file']),
});
const originSchema = z.strictObject({
  provider: providerSchema,
  editor: z.nullable(editorSchema),
});

const marketplaceInstallationSchema = z.strictObject({
  provider: providerSchema,
  origin: labelSchema,
  url: skillWebSourceSchema,
  version: z.nullable(labelSchema),
  installedAt: z.iso.datetime(),
});

export const marketplaceReceiptSchema = z.strictObject({
  id: skillIdSchema,
  fingerprint: skillIdSchema,
  installation: marketplaceInstallationSchema,
});

const entrySchema = z.strictObject({
  id: labelSchema,
  kind: kindSchema,
  name: labelSchema,
  description: z.nullable(z.string().check(z.maxLength(2048))),
  editors: z.array(editorSchema).check(z.maxLength(editors.length)),
  origins: z.array(originSchema).check(z.minLength(1), z.maxLength(64)),
  sourcePath: pathSchema,
  sourceRevision: fileRevisionSchema,
  project: z.nullable(labelSchema),
  createdAt: z.nullable(z.iso.datetime()),
  modifiedAt: z.iso.datetime(),
  enabled: z.nullable(z.boolean()),
  mcpFormat: z.nullable(mcpFormatSchema),
  skill: z.nullable(skillProvenanceSchema),
  installation: z.optional(marketplaceInstallationSchema),
});

const sourceFields = {
  editors: z.array(editorSchema).check(z.maxLength(editors.length)),
  sourcePath: pathSchema,
};

const sourceSchema = z.strictObject(sourceFields);
const issueSchema = z.strictObject({
  ...sourceFields,
  reason: z.enum(['unreadable', 'invalid', 'outside', 'limit']),
});

export const customSourceSchema = z.strictObject({
  ...sourceSelectionSchema.shape,
  id: customSourceIdSchema,
  path: pathSchema,
});

export const catalogueSnapshotSchema = z.strictObject({
  entries: z.array(entrySchema).check(z.maxLength(2000)),
  issues: z.array(issueSchema).check(z.maxLength(300)),
  missingSources: z.array(sourceSchema).check(z.maxLength(512)),
  projects: z.array(pathSchema).check(z.maxLength(25)),
  customSources: z.array(customSourceSchema).check(z.maxLength(25)),
  scannedAt: z.iso.datetime(),
});

export const chooseProjectResultSchema = z.nullable(catalogueSnapshotSchema);
export const catalogueArguments = z.tuple([]);
export const chooseSourceArguments = z.tuple([sourceSelectionSchema]);
export const removeSourceArguments = z.tuple([customSourceIdSchema]);
export const catalogueFileRefSchema = z.strictObject({
  id: skillIdSchema,
  sourceRevision: fileRevisionSchema,
});
const fileAccessFailure = ['unavailable', 'failed'] as const;

export const openFileArguments = z.tuple([catalogueFileRefSchema]);
export const openFileResultSchema = z.enum(['opened', ...fileAccessFailure]);
export const trashSkillsArguments = z.tuple([
  z.array(catalogueFileRefSchema).check(
    z.minLength(1),
    z.maxLength(2000),
    z.refine(
      (files) => new Set(files.map(({ id }) => id)).size === files.length,
    ),
  ),
]);
const trashFileStateSchema = z.enum(['trashed', ...fileAccessFailure]);
export const trashSkillsResultSchema = z.strictObject({
  outcomes: z
    .array(z.strictObject({ id: skillIdSchema, state: trashFileStateSchema }))
    .check(z.minLength(1), z.maxLength(2000)),
  snapshot: z.nullable(catalogueSnapshotSchema),
});

export const catalogueChannels = {
  read: 'toolroom:catalogue:read',
  refresh: 'toolroom:catalogue:refresh',
  attachProject: 'toolroom:catalogue:attach-project',
  chooseSource: 'toolroom:catalogue:choose-source',
  removeSource: 'toolroom:catalogue:remove-source',
  openFile: 'toolroom:catalogue:open-file',
  trashSkills: 'toolroom:catalogue:trash-skills',
} as const;

export type CatalogueEntry = z.infer<typeof entrySchema>;
export type CatalogueFileRef = z.infer<typeof catalogueFileRefSchema>;
export type OpenFileResult = z.infer<typeof openFileResultSchema>;
export type TrashFileState = z.infer<typeof trashFileStateSchema>;
export type TrashSkillsResult = z.infer<typeof trashSkillsResultSchema>;
export type CatalogueSource = z.infer<typeof sourceSchema>;
export type CatalogueIssue = z.infer<typeof issueSchema>;
export type CatalogueSnapshot = z.infer<typeof catalogueSnapshotSchema>;
export type EditorId = z.infer<typeof editorSchema>;
export type ProviderId = keyof typeof providers;
export type CatalogueOrigin = z.infer<typeof originSchema>;
export type SourceSelection = z.infer<typeof sourceSelectionSchema>;
export type CustomSource = z.infer<typeof customSourceSchema>;
export type EntryKind = z.infer<typeof kindSchema>;
export type McpFormat = z.infer<typeof mcpFormatSchema>;
export type MarketplaceReceipt = z.infer<typeof marketplaceReceiptSchema>;

const mutationSchema = z.discriminatedUnion('type', [
  z.strictObject({ type: z.literal('attach-project'), path: pathSchema }),
  z.strictObject({
    type: z.literal('add-source'),
    ...sourceSelectionSchema.shape,
    path: pathSchema,
  }),
  z.strictObject({
    type: z.literal('remove-source'),
    id: customSourceIdSchema,
  }),
  z.strictObject({
    type: z.literal('mark-skill'),
    id: skillIdSchema,
    own: z.boolean(),
  }),
  z.strictObject({
    type: z.literal('record-marketplace-install'),
    receipt: marketplaceReceiptSchema,
  }),
]);

export const scanRequestSchema = z.strictObject({
  home: pathSchema,
  database: pathSchema,
  mutation: z.nullable(mutationSchema),
});

export const scanResponseSchema = z.discriminatedUnion('ok', [
  z.strictObject({ ok: z.literal(true), snapshot: catalogueSnapshotSchema }),
  z.strictObject({
    ok: z.literal(false),
    reason: z.enum(['scan', 'project-limit', 'source-limit', 'invalid-source']),
  }),
]);

export type ScanRequest = z.infer<typeof scanRequestSchema>;
export type ScanResponse = z.infer<typeof scanResponseSchema>;
export type CatalogueMutation = z.infer<typeof mutationSchema>;
