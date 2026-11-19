import * as z from 'zod/mini';

export const editors = ['codex', 'cursor', 'vscode'] as const;
export const entryKinds = ['skill', 'mcp', 'agent'] as const;

const editorSchema = z.enum(editors);
const kindSchema = z.enum(entryKinds);
const pathSchema = z.string().check(z.minLength(1), z.maxLength(4096));
const labelSchema = z.string().check(z.minLength(1), z.maxLength(256));

const entrySchema = z.strictObject({
  id: labelSchema,
  kind: kindSchema,
  name: labelSchema,
  description: z.nullable(z.string().check(z.maxLength(2048))),
  editors: z.array(editorSchema).check(z.minLength(1), z.maxLength(3)),
  sourcePath: pathSchema,
  project: z.nullable(labelSchema),
  modifiedAt: z.iso.datetime(),
  enabled: z.nullable(z.boolean()),
});

const issueSchema = z.strictObject({
  editors: z.array(editorSchema).check(z.minLength(1), z.maxLength(3)),
  sourcePath: pathSchema,
  reason: z.enum(['unreadable', 'invalid', 'outside', 'limit']),
});

export const catalogueSnapshotSchema = z.strictObject({
  entries: z.array(entrySchema).check(z.maxLength(2000)),
  issues: z.array(issueSchema).check(z.maxLength(300)),
  projects: z.array(pathSchema).check(z.maxLength(25)),
  scannedAt: z.iso.datetime(),
});

export const chooseProjectResultSchema = z.nullable(catalogueSnapshotSchema);
export const catalogueArguments = z.tuple([]);
export const catalogueChannels = {
  read: 'toolroom:catalogue:read',
  refresh: 'toolroom:catalogue:refresh',
  attachProject: 'toolroom:catalogue:attach-project',
} as const;

export type CatalogueEntry = z.infer<typeof entrySchema>;
export type CatalogueIssue = z.infer<typeof issueSchema>;
export type CatalogueSnapshot = z.infer<typeof catalogueSnapshotSchema>;
export type EditorId = z.infer<typeof editorSchema>;
export type EntryKind = z.infer<typeof kindSchema>;

export const scanRequestSchema = z.strictObject({
  home: pathSchema,
  database: pathSchema,
  project: z.nullable(pathSchema),
});

export const scanResponseSchema = z.discriminatedUnion('ok', [
  z.strictObject({ ok: z.literal(true), snapshot: catalogueSnapshotSchema }),
  z.strictObject({
    ok: z.literal(false),
    reason: z.enum(['scan', 'project-limit']),
  }),
]);

export type ScanRequest = z.infer<typeof scanRequestSchema>;
export type ScanResponse = z.infer<typeof scanResponseSchema>;
