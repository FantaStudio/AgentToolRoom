import { constants } from 'node:fs';
import { open, opendir, realpath } from 'node:fs/promises';
import type { Dirent } from 'node:fs';
import path from 'node:path';
import type { CatalogueIssue } from '../contracts/catalogue';
import { fileRevision } from './revision';

export const maxMetadataBytes = 512 * 1024;
const maxDirectoryEntries = 512;

type AccessReason = 'outside' | 'limit' | 'invalid';

export class SourceAccessError extends Error {
  constructor(readonly reason: AccessReason) {
    super(reason);
  }
}

export function errorCode(error: unknown) {
  return typeof error === 'object' && error !== null && 'code' in error
    ? error.code
    : undefined;
}

export function reasonFor(error: unknown): CatalogueIssue['reason'] {
  if (error instanceof SourceAccessError) return error.reason;
  if (error instanceof SyntaxError) return 'invalid';
  return 'unreadable';
}

export function contains(root: string, file: string): boolean {
  const relative = path.relative(root, file);
  return (
    !path.isAbsolute(relative) &&
    relative !== '..' &&
    !relative.startsWith(`..${path.sep}`)
  );
}

export function displayPath(file: string, home: string) {
  if (!contains(home, file)) return file;
  const relative = path.relative(home, file);
  return relative ? `~${path.sep}${relative}` : '~';
}

export async function resolveWithin(file: string, allowed: readonly string[]) {
  const canonical = await realpath(file);
  if (!allowed.some((root) => contains(root, canonical))) {
    throw new SourceAccessError('outside');
  }
  return canonical;
}

export async function directoryEntries(
  directory: string,
  allowed: readonly string[],
  includeIgnored = false,
) {
  const canonical = await resolveWithin(directory, allowed);
  const entries: Dirent[] = [];
  const handle = await opendir(canonical);
  let examined = 0;
  let truncated = false;
  for await (const entry of handle) {
    if (examined >= maxDirectoryEntries) {
      truncated = true;
      break;
    }
    examined += 1;
    if (
      !includeIgnored &&
      (entry.name.startsWith('.') || entry.name === 'node_modules')
    )
      continue;
    entries.push(entry);
  }
  return { entries, truncated };
}

export async function readLocalMetadata(
  file: string,
  allowed: readonly string[],
) {
  const canonical = await resolveWithin(file, allowed);
  // A link may reuse a definition under another approved root of the same type.
  const sameKind =
    path.basename(file) === 'SKILL.md'
      ? path.basename(canonical) === 'SKILL.md'
      : path.extname(canonical) === path.extname(file);
  if (!sameKind) throw new SourceAccessError('outside');

  const definition = await readBoundedFile(canonical, maxMetadataBytes);
  const { bytes, sourceRevision, createdAt, modifiedAt } = definition;
  return {
    canonical,
    text: bytes.toString('utf8'),
    sourceRevision,
    createdAt,
    modifiedAt,
  };
}

export async function readBoundedFile(canonical: string, limit: number) {
  const handle = await open(
    canonical,
    constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK,
  );
  try {
    const stat = await handle.stat({ bigint: true });
    if (!stat.isFile()) throw new SourceAccessError('invalid');
    if (stat.size > limit) throw new SourceAccessError('limit');

    const size = Number(stat.size);
    const buffer = Buffer.alloc(size);
    let offset = 0;
    while (offset < size) {
      const { bytesRead } = await handle.read(
        buffer,
        offset,
        size - offset,
        offset,
      );
      if (bytesRead === 0) break;
      offset += bytesRead;
    }
    const after = await handle.stat({ bigint: true });
    const sourceRevision = fileRevision(stat);
    if (offset !== size || fileRevision(after) !== sourceRevision) {
      throw new SourceAccessError('invalid');
    }
    return {
      bytes: buffer,
      sourceRevision,
      mode: Number(stat.mode) & 0o777,
      createdAt: stat.birthtimeMs > 0n ? stat.birthtime.toISOString() : null,
      modifiedAt: stat.mtime.toISOString(),
    };
  } finally {
    await handle.close();
  }
}
