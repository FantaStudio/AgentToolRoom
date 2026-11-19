import { createHash } from 'node:crypto';
import { lstat, realpath } from 'node:fs/promises';
import path from 'node:path';
import { editors } from '../contracts/catalogue';
import type {
  CatalogueEntry,
  CatalogueIssue,
  CatalogueSnapshot,
  CatalogueSource,
} from '../contracts/catalogue';
import { mapLimited } from './concurrency';
import {
  directoryEntries,
  displayPath,
  errorCode,
  readLocalMetadata,
  reasonFor,
} from './filesystem';
import { getSources, isConfigFile, vscodeProfileSources } from './locations';
import type { Source, SourceFormat } from './locations';
import { readMetadata } from './metadata';
import type { EntryMetadata } from './metadata';

const maxEntries = 2000;
const maxIssues = 300;
const maxMissingSources = 512;
const maxSkillDirectories = 512;
const agentSuffix: Partial<Record<SourceFormat, string>> = {
  'toml-agent': '.toml',
  'profile-agent': '.agent.md',
  'markdown-agent': '.md',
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
      if (depth > 0 && entries.some((entry) => entry.name === 'SKILL.md')) {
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
  if (isConfigFile(source.format)) return [source.path];
  if (source.format === 'skill') return skillFiles(source, allowed, report);

  const suffix = agentSuffix[source.format];
  if (!suffix) return [];
  const entries = await readDirectory(source.path, allowed, report);
  return entries
    .filter(
      (entry) =>
        entry.name.endsWith(suffix) &&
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

async function approveProjects(projects: readonly string[]) {
  return mapLimited(projects, 4, async (root) => {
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

function makeIndex(home: string) {
  const entries = new Map<string, CatalogueEntry>();
  const issues = new Map<string, CatalogueIssue>();
  const missingSources = new Map<string, CatalogueSource>();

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
    if (prior)
      prior.editors = [...new Set([...prior.editors, ...source.editors])];
    else if (missingSources.size < maxMissingSources) {
      missingSources.set(sourcePath, {
        editors: [...source.editors],
        sourcePath,
      });
    }
  }

  function add(
    source: Source,
    record: EntryMetadata,
    file: string,
    modifiedAt: string,
  ) {
    const key = JSON.stringify([source.project, file, record.kind, record.key]);
    const previous = entries.get(key);
    if (previous) {
      previous.editors = [...new Set([...previous.editors, ...source.editors])];
      return;
    }
    if (entries.size >= maxEntries) {
      report(source.editors)(source.path, 'limit');
      return;
    }
    entries.set(key, {
      id: createHash('sha256').update(key).digest('hex'),
      name: record.name,
      description: record.description,
      kind: record.kind,
      enabled: record.enabled,
      mcpFormat: record.mcpFormat,
      editors: [...source.editors],
      project: source.project
        ? (path.basename(source.project) || source.project).slice(0, 256)
        : null,
      sourcePath: displayPath(file, home),
      modifiedAt,
    });
  }

  return { entries, issues, missingSources, add, recordMissing, report };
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
    if (code === 'ENOENT' || code === 'ENOTDIR') index.recordMissing(source);
    else index.report(source.editors)(source.path, reasonFor(error));
    return false;
  }
}

async function scanSource(
  source: Source,
  roots: readonly string[],
  index: ReturnType<typeof makeIndex>,
) {
  if (!(await sourcePresent(source, index))) return;
  const report = index.report(source.editors);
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
      for (const record of records)
        index.add(source, record, input.canonical, input.modifiedAt);
    } catch {
      report(file, 'invalid');
    }
  });
}

export async function discoverCatalogue(
  home: string,
  projects: readonly string[],
): Promise<CatalogueSnapshot> {
  const [canonicalHome, checkedProjects] = await Promise.all([
    realpath(home),
    approveProjects(projects),
  ]);
  const index = makeIndex(canonicalHome);
  const available = checkedProjects
    .filter(({ reason }) => reason === null)
    .map(({ root }) => root);
  for (const { root, reason } of checkedProjects) {
    if (reason) index.report(editors)(root, reason);
  }

  const sources = getSources(canonicalHome, available);
  const roots = sources.map((source) => source.path);
  const profiles = sources.filter(
    (source) => source.format === 'vscode-profiles',
  );
  const profileGroups = await mapLimited(profiles, 3, async (source) => {
    if (!(await sourcePresent(source, index))) return [];
    return profileSources(source, roots, index.report(source.editors));
  });
  const definitions = [
    ...sources.filter((source) => source.format !== 'vscode-profiles'),
    ...profileGroups.flat(),
  ];
  const configPaths = definitions
    .filter((source) => isConfigFile(source.format))
    .map((source) => source.path);

  await mapLimited(definitions, 3, (source) =>
    scanSource(
      source,
      isConfigFile(source.format) ? configPaths : roots,
      index,
    ),
  );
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
    scannedAt: new Date().toISOString(),
  };
}
