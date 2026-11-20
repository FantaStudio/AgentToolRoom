import path from 'node:path';
import * as z from 'zod/mini';
import type { CatalogueIssue } from '../contracts/catalogue';
import {
  repositorySchema,
  skillRevisionSchema,
  skillWebSourceSchema,
} from '../contracts/skill-management';
import type { SkillInstallation } from '../contracts/skill-management';
import { mapLimited } from '../local-files/concurrency';
import {
  displayPath,
  errorCode,
  readLocalMetadata,
  reasonFor,
} from '../local-files/metadata';

const lockSchema = z.object({
  version: z.int(),
  skills: z.record(z.string(), z.unknown()),
});
const lockEntrySchema = z.object({
  sourceType: z.string().check(z.minLength(1), z.maxLength(64)),
  source: z.optional(z.unknown()),
  sourceUrl: z.optional(z.unknown()),
  ref: z.optional(z.unknown()),
  skillPath: z.optional(z.unknown()),
  skillFolderHash: z.optional(z.unknown()),
  commit: z.optional(z.unknown()),
  updatedAt: z.optional(z.unknown()),
});
const installerDate = z.iso.datetime({ offset: true });
type Report = (file: string, reason: CatalogueIssue['reason']) => void;

function webSourceFor(
  { sourceType, source, sourceUrl }: z.infer<typeof lockEntrySchema>,
  repository: string | null,
) {
  if (repository) {
    const source = skillWebSourceSchema.safeParse(
      `https://github.com/${repository.replace(/\.git$/u, '')}`,
    );
    return source.success ? source.data : null;
  }
  if (sourceType === 'local' || sourceType === 'node_modules') return null;
  const candidate = sourceUrl ?? source;
  if (typeof candidate !== 'string' || candidate.length > 2048) return null;
  const url = URL.parse(candidate);
  if (!url) return null;
  if (
    sourceType === 'git' ||
    sourceType === 'gitlab' ||
    sourceType === 'github'
  )
    url.pathname = url.pathname.replace(/\.git$/u, '');
  const validated = skillWebSourceSchema.safeParse(url.href);
  return validated.success ? validated.data : null;
}

function readEntry(
  input: unknown,
  lockPath: string,
  global: boolean,
  projectHasCommit: boolean,
): SkillInstallation | null {
  const parsed = lockEntrySchema.safeParse(input);
  if (!parsed.success) return null;
  const row = parsed.data;
  const publicRepository = repositorySchema.safeParse(row.source);
  const repository =
    row.sourceType === 'github' && publicRepository.success
      ? publicRepository.data
      : null;
  const hash = global ? row.skillFolderHash : row.commit;
  const revision = skillRevisionSchema.safeParse({
    repository,
    kind: global ? 'tree' : 'commit',
    hash: global || projectHasCommit ? hash : null,
    path: row.skillPath,
    ref: row.ref ?? null,
  });
  const updatedAt = installerDate.safeParse(row.updatedAt);
  const timestamp = updatedAt.success ? Date.parse(updatedAt.data) : Number.NaN;
  let source: SkillInstallation['source'] = 'other';
  if (row.sourceType === 'github' || row.sourceType === 'local')
    source = row.sourceType;
  return {
    origin: 'installed',
    source,
    repository,
    webSource: webSourceFor(row, repository),
    lockPath,
    updatedAt: Number.isFinite(timestamp)
      ? new Date(timestamp).toISOString()
      : null,
    revision: revision.success ? revision.data : null,
  };
}

async function readLock(
  root: string,
  home: string,
  global: boolean,
  report: Report,
) {
  const file = path.join(
    root,
    global ? '.agents/.skill-lock.json' : 'skills-lock.json',
  );
  const entries = new Map<string, SkillInstallation>();
  try {
    const { text } = await readLocalMetadata(file, [file]);
    const raw: unknown = JSON.parse(text);
    const parsed = lockSchema.safeParse(raw);
    if (!parsed.success) {
      report(file, 'invalid');
      return entries;
    }
    const lock = parsed.data;
    const supported = global
      ? lock.version === 3
      : lock.version === 1 || lock.version === 2;
    if (!supported) {
      report(file, 'invalid');
      return entries;
    }
    const rows = Object.entries(lock.skills);
    if (rows.length > 2000) report(file, 'limit');
    const display = displayPath(file, home);
    for (const [key, input] of rows.slice(0, 2000)) {
      const entry = readEntry(input, display, global, lock.version === 2);
      if (entry) entries.set(key, entry);
      else report(file, 'invalid');
    }
  } catch (error) {
    if (errorCode(error) !== 'ENOENT') report(file, reasonFor(error));
  }
  return entries;
}

export async function skillInstallerEvidence(
  home: string,
  projects: readonly string[],
  report: Report,
) {
  const [global, projectLocks] = await Promise.all([
    readLock(home, home, true, report),
    mapLimited(
      projects,
      4,
      async (project) =>
        [project, await readLock(project, home, false, report)] as const,
    ),
  ]);
  const local = new Map(projectLocks);

  return (project: string | null, canonicalFile: string) => {
    const directory = path.join(project ?? home, '.agents', 'skills');
    const segments = path.relative(directory, canonicalFile).split(path.sep);
    const [installName, filename] = segments;
    if (
      segments.length !== 2 ||
      !installName ||
      installName === '..' ||
      filename !== 'SKILL.md'
    )
      return undefined;
    const lock = project ? local.get(project) : global;
    return lock?.get(installName);
  };
}
