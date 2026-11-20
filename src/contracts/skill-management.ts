import * as z from 'zod/mini';

export const skillIdSchema = z.string().check(z.regex(/^[a-f0-9]{64}$/u));
export const gitShaSchema = z.string().check(z.regex(/^[a-f0-9]{40}$/u));
export const repositorySchema = z
  .string()
  .check(z.regex(/^[a-z\d][a-z\d-]{0,38}\/(?!\.{1,2}$)[a-z\d_.-]{1,100}$/iu));

export const skillWebSourceSchema = z.string().check(
  z.maxLength(2048),
  z.refine((address) => {
    const url = URL.parse(address);
    return (
      url?.protocol === 'https:' &&
      url.href === address &&
      !url.username &&
      !url.password &&
      !address.includes('?') &&
      !address.includes('#')
    );
  }),
);

function safeGitPath(value: string) {
  return value
    .split('/')
    .every((segment) => segment !== '' && segment !== '.' && segment !== '..');
}

const skillPathSchema = z
  .string()
  .check(
    z.maxLength(512),
    z.regex(/^(?:[A-Za-z\d_.-]+\/)*SKILL\.md$/u),
    z.refine(safeGitPath),
  );
const gitRefSchema = z
  .string()
  .check(
    z.maxLength(256),
    z.regex(/^[A-Za-z\d_./-]+$/u),
    z.refine(safeGitPath),
  );

export const gitSkillSourceFields = {
  repository: repositorySchema,
  path: skillPathSchema,
  ref: z.nullable(gitRefSchema),
};
export const skillRevisionSchema = z.strictObject({
  ...gitSkillSourceFields,
  kind: z.enum(['tree', 'commit']),
  hash: gitShaSchema,
});

export const skillProvenanceSchema = z.discriminatedUnion('origin', [
  z.strictObject({ origin: z.literal('own') }),
  z.strictObject({ origin: z.literal('unknown') }),
  z.strictObject({
    origin: z.literal('installed'),
    source: z.enum(['github', 'local', 'other']),
    repository: z.nullable(repositorySchema),
    webSource: z.nullable(skillWebSourceSchema),
    lockPath: z.string().check(z.minLength(1), z.maxLength(4096)),
    updatedAt: z.nullable(z.iso.datetime()),
    revision: z.nullable(skillRevisionSchema),
  }),
]);

export const skillUpdateStates = [
  'available',
  'current',
  'missing',
  'unavailable',
  'rate-limited',
  'limit',
] as const;
const stateSchema = z.enum(skillUpdateStates);
const updateResultSchema = z.strictObject({
  id: skillIdSchema,
  revision: skillRevisionSchema,
  state: stateSchema,
});

export const skillUpdateReportSchema = z.strictObject({
  checkedAt: z.iso.datetime(),
  results: z.array(updateResultSchema).check(z.maxLength(2000)),
});

export const markSkillArguments = z.tuple([skillIdSchema, z.boolean()]);
export const openSkillSourceArguments = z.tuple([skillIdSchema]);
export const openSkillSourceResultSchema = z.boolean();
export const skillChannels = {
  mark: 'toolroom:skills:mark-own',
  check: 'toolroom:skills:check-updates',
  openSource: 'toolroom:skills:open-source',
} as const;

export type SkillProvenance = z.infer<typeof skillProvenanceSchema>;
export type SkillInstallation = Extract<
  SkillProvenance,
  { origin: 'installed' }
>;
export type SkillRevision = z.infer<typeof skillRevisionSchema>;
export type SkillUpdateState = z.infer<typeof stateSchema>;
export type SkillUpdateResult = z.infer<typeof updateResultSchema>;
export type SkillUpdateReport = z.infer<typeof skillUpdateReportSchema>;

export function revisionKey(revision: SkillRevision) {
  return JSON.stringify([
    revision.repository,
    revision.kind,
    revision.hash,
    revision.path,
    revision.ref,
  ]);
}
