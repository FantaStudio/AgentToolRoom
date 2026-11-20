import { createHash, hash } from 'node:crypto';
import type { BigIntStats } from 'node:fs';
import type { EntryKind } from '../contracts/catalogue';

export function catalogueEntryId(
  project: string | null,
  file: string,
  kind: EntryKind,
  key: string,
) {
  return hash('sha256', JSON.stringify([project, file, kind, key]));
}

export function mcpEntryFingerprint(entry: Record<string, unknown>) {
  return hash(
    'sha256',
    JSON.stringify(
      Object.entries(entry).sort(([a], [b]) => a.localeCompare(b)),
    ),
  );
}

export function fileRevision(stat: BigIntStats) {
  const { dev, ino, birthtimeNs, ctimeNs, mtimeNs, size } = stat;
  return createHash('sha256')
    .update([dev, ino, birthtimeNs, ctimeNs, mtimeNs, size].join(':'))
    .digest('hex');
}
