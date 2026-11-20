import { lstat, realpath } from 'node:fs/promises';
import path from 'node:path';
import { editors } from '../contracts/catalogue';
import type {
  CatalogueEntry,
  CatalogueIssue,
  CatalogueSnapshot,
  CatalogueSource,
  CustomSource,
  EditorId,
  MarketplaceReceipt,
} from '../contracts/catalogue';
import { mapLimited } from '../local-files/concurrency';
import {
  directoryEntries,
  displayPath,
  errorCode,
  readLocalMetadata,
  reasonFor,
} from '../local-files/metadata';
import { catalogueEntryId } from '../local-files/revision';
import {
  distinctOrigins,
  getSources,
  isDefinitionFile,
  vscodeProfileSources,
} from './locations';
import type { Source } from './locations';
import { readMetadata } from './metadata';
import type { EntryMetadata } from './metadata';
import type { SourceFormat } from './providers';
import { skillInstallerEvidence } from './skill-locks';

const maxEntries = 2000;
const maxIssues = 300;
const maxMissingSources = 512;
const maxSkillDirectories = 512;
const fileSuffixes: Partial<Record<SourceFormat, readonly string[]>> = {
  'toml-agent': ['.toml'],
  'profile-agent': ['.agent.md'],
  'markdown-agent': ['.md'],
  'continue-directory': ['.yaml', '.yml'],
};

type Report = (file: string, reason: CatalogueIssue['reason']) => void;

function reportReadError(report: Report, file: string, error: unknown) {
  const code = errorCode(error);
  if (code !== 'ENOENT' && code !== 'ENOTDIR') report(file, reasonFor(error));
}

async function readDirectory(
  directory: string,
  allowed: readonly string[],
  report: Report,
) {
  try {
    const result = await directoryEntries(directory, allowed);
    if (result.truncated) report(directory, 'limit');
    return result.entries;
  } catch (error) {
    reportReadError(report, directory, error);
    return [];
  }
}

async function skillFiles(
  source: Source,
  allowed: readonly string[],
  report: Report,
) {
  let remaining = maxSkillDirectories;

  async function collect(
    directories: string[],
    depth: number,
  ): Promise<string[]> {
    if (!directories.length) return [];
    const batch = directories.slice(0, remaining);
    if (batch.length < directories.length) report(source.path, 'limit');
    remaining -= batch.length;

    const visited = await mapLimited(batch, 3, async (directory) => {
      const entries = await readDirectory(directory, allowed, report);
      if (entries.some((entry) => entry.name === 'SKILL.md')) {
        return { files: [path.join(directory, 'SKILL.md')], children: [] };
      }
      const children = entries
        .filter((entry) => entry.isDirectory() || entry.isSymbolicLink())
        .map((entry) => path.join(directory, entry.name));
      return { files: [], children };
    });

    const files = visited.flatMap((result) => result.files);
    if (depth === 4 || remaining === 0) return files;
    const descendants = await collect(
      visited.flatMap((result) => result.children),
      depth + 1,
    );
    return [...files, ...descendants];
  }

  return collect([source.path], 0);
}

async function definitionFiles(
  source: Source,
  allowed: readonly string[],
  report: Report,
) {
  if (isDefinitionFile(source.format)) return [source.path];
  if (source.format === 'skill') return skillFiles(source, allowed, report);

  const suffixes = fileSuffixes[source.format];
  if (!suffixes) return [];
  const entries = await readDirectory(source.path, allowed, report);
  return entries
    .filter(
      (entry) =>
        suffixes.some((suffix) => entry.name.endsWith(suffix)) &&
        (entry.isFile() || entry.isSymbolicLink()),
    )
    .map((entry) => path.join(source.path, entry.name));
}

async function profileSources(
  source: Source,
  allowed: readonly string[],
  report: Report,
) {
  const folders = (await readDirectory(source.path, allowed, report)).filter(
    (entry) => entry.isDirectory(),
  );
  if (folders.length > 32) report(source.path, 'limit');
  return folders
    .slice(0, 32)
    .flatMap(({ name }) => vscodeProfileSources(path.join(source.path, name)));
}

async function approvePaths(paths: readonly string[]) {
  return mapLimited(paths, 4, async (root) => {
    try {
      return {
        root,
        reason: (await realpath(root)) === root ? null : ('outside' as const),
      };
    } catch {
      return { root, reason: 'unreadable' as const };
    }
  });
}

function sourceEditors(source: Source): EditorId[] {
  return [
    ...new Set(
      source.origins.flatMap(({ editor }) => (editor ? [editor] : [])),
    ),
  ];
}

function makeIndex(
  home: string,
  marks: ReadonlySet<string>,
  receipts: ReadonlyMap<string, MarketplaceReceipt>,
) {
  const entries = new Map<string, CatalogueEntry>();
  const issues = new Map<string, CatalogueIssue>();
  const missingSources = new Map<string, CatalogueSource>();
  const skillPaths = new Map<
    string,
    { project: string | null; file: string }
  >();

  function report(
    sourceEditors: readonly CatalogueIssue['editors'][number][],
  ): Report {
    return (file, reason) => {
      const sourcePath = displayPath(file, home);
      const key = JSON.stringify([sourcePath, reason]);
      const prior = issues.get(key);
      if (prior)
        prior.editors = [...new Set([...prior.editors, ...sourceEditors])];
      else if (issues.size < maxIssues) {
        issues.set(key, { editors: [...sourceEditors], sourcePath, reason });
      }
    };
  }

  function recordMissing(source: Source) {
    const sourcePath = displayPath(source.path, home);
    const prior = missingSources.get(sourcePath);
    const editorsFound = sourceEditors(source);
    if (prior)
      prior.editors = [...new Set([...prior.editors, ...editorsFound])];
    else if (missingSources.size < maxMissingSources) {
      missingSources.set(sourcePath, {
        editors: editorsFound,
        sourcePath,
      });
    }
  }

  function add(
    source: Source,
    record: EntryMetadata,
    {
      canonical: file,
      sourceRevision,
      createdAt,
      modifiedAt,
    }: Awaited<ReturnType<typeof readLocalMetadata>>,
  ) {
    const key = JSON.stringify([source.project, file, record.kind, record.key]);
    const previous = entries.get(key);
    const editorsFound = sourceEditors(source);
    if (previous) {
      previous.editors = [...new Set([...previous.editors, ...editorsFound])];
      previous.origins = distinctOrigins([
        ...previous.origins,
        ...source.origins,
      ]);
      if (previous.enabled !== record.enabled) previous.enabled = null;
      return;
    }
    if (entries.size >= maxEntries) {
      report(editorsFound)(source.path, 'limit');
      return;
    }
    const id = catalogueEntryId(source.project, file, record.kind, record.key);
    const origin = marks.has(id) ? 'own' : 'unknown';
    const receipt = receipts.get(id);
    const fingerprint =
      record.kind === 'agent' ? sourceRevision : record.fingerprint;
    if (record.kind === 'skill')
      skillPaths.set(key, { project: source.project, file });
    entries.set(key, {
      id,
      name: record.name,
      description: record.description,
      kind: record.kind,
      enabled: record.enabled,
      mcpFormat: record.mcpFormat,
      editors: editorsFound,
      origins: source.origins,
      project: source.project
        ? (path.basename(source.project) || source.project).slice(0, 256)
        : null,
      sourcePath: displayPath(file, home),
      sourceRevision,
      createdAt,
      modifiedAt,
      skill: record.kind === 'skill' ? { origin } : null,
      ...(receipt?.fingerprint === fingerprint && receipt
        ? { installation: receipt.installation }
        : {}),
    });
  }

  return {
    entries,
    issues,
    missingSources,
    skillPaths,
    add,
    recordMissing,
    report,
  };
}

async function sourcePresent(
  source: Source,
  index: ReturnType<typeof makeIndex>,
) {
  try {
    await lstat(source.path);
    return true;
  } catch (error) {
    const code = errorCode(error);
    if (code === 'ENOENT' || code === 'ENOTDIR') {
      if (!source.optional) index.recordMissing(source);
    } else index.report(sourceEditors(source))(source.path, reasonFor(error));
    return false;
  }
}

async function scanSource(
  source: Source,
  roots: readonly string[],
  index: ReturnType<typeof makeIndex>,
) {
  if (!(await sourcePresent(source, index))) return;
  const report = index.report(sourceEditors(source));
  const files = await definitionFiles(source, roots, report);

  await mapLimited(files, 3, async (file) => {
    if (index.entries.size >= maxEntries) {
      report(source.path, 'limit');
      return;
    }

    let input;
    try {
      input = await readLocalMetadata(file, roots);
    } catch (error) {
      reportReadError(report, file, error);
      return;
    }

    try {
      const records = readMetadata(input.text, source.format, file);
      for (const record of records) index.add(source, record, input);
    } catch {
      report(file, 'invalid');
    }
  });
}

export async function discoverCatalogue(
  home: string,
  projects: readonly string[],
  custom: readonly CustomSource[] = [],
  marks: ReadonlySet<string> = new Set(),
  receipts: ReadonlyMap<string, MarketplaceReceipt> = new Map(),
): Promise<CatalogueSnapshot> {
  const [canonicalHome, checkedProjects, checkedCustom] = await Promise.all([
    realpath(home),
    approvePaths(projects),
    approvePaths(custom.map((source) => source.path)),
  ]);
  const index = makeIndex(canonicalHome, marks, receipts);
  const available = checkedProjects
    .filter(({ reason }) => reason === null)
    .map(({ root }) => root);
  for (const { root, reason } of checkedProjects) {
    if (reason) index.report(editors)(root, reason);
  }
  const customByPath = new Map(
    checkedCustom.map(({ root, reason }) => [root, reason]),
  );
  for (const { root, reason } of checkedCustom) {
    if (reason) index.report([])(root, reason);
  }

  const sources = await getSources(
    canonicalHome,
    available,
    custom.filter(({ path: root }) => customByPath.get(root) === null),
    (directory, editor) =>
      readDirectory(directory, [directory], index.report([editor])),
  );
  const roots = sources.map((source) => source.path);
  const profiles = sources.filter(
    (source) => source.format === 'vscode-profiles',
  );
  const profileGroups = await mapLimited(profiles, 3, async (source) => {
    if (!(await sourcePresent(source, index))) return [];
    return profileSources(source, roots, index.report(sourceEditors(source)));
  });
  const definitions = [
    ...sources.filter((source) => source.format !== 'vscode-profiles'),
    ...profileGroups.flat(),
  ];
  const lookupInstallation = skillInstallerEvidence(
    canonicalHome,
    available,
    index.report(editors),
  );
  const configPaths = definitions
    .filter((source) => isDefinitionFile(source.format))
    .map((source) => source.path);

  await mapLimited(definitions, 3, (source) =>
    scanSource(
      source,
      isDefinitionFile(source.format) ? configPaths : roots,
      index,
    ),
  );
  const findInstallation = await lookupInstallation;
  for (const [key, { project, file }] of index.skillPaths) {
    const entry = index.entries.get(key);
    const installation = findInstallation(project, file);
    if (entry && installation) entry.skill = installation;
  }
  return {
    entries: [...index.entries.values()].sort(
      (a, b) =>
        b.modifiedAt.localeCompare(a.modifiedAt) ||
        a.name.localeCompare(b.name) ||
        a.id.localeCompare(b.id),
    ),
    issues: [...index.issues.values()],
    missingSources: [...index.missingSources.values()].sort((a, b) =>
      a.sourcePath.localeCompare(b.sourcePath),
    ),
    projects: projects.map((root) => displayPath(root, canonicalHome)),
    customSources: custom.map((source) => ({
      ...source,
      path: displayPath(source.path, canonicalHome),
    })),
    scannedAt: new Date().toISOString(),
  };
}
