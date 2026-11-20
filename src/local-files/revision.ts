import { createHash, hash } from 'node:crypto';
import type { BigIntStats } from 'node:fs';
import type { EntryKind } from '../contracts/catalogue';
import { skillWebSourceSchema } from '../contracts/skill-management';

export function catalogueEntryId(
  project: string | null,
  file: string,
  kind: EntryKind,
  key: string,
) {
  return hash('sha256', JSON.stringify([project, file, kind, key]));
}

export function mcpEntryFingerprint(entry: Record<string, unknown>) {
  if (
    Object.hasOwn(entry, 'command') ||
    (entry.type !== undefined && entry.type !== 'http')
  )
    return null;
  const address = skillWebSourceSchema.safeParse(entry.url);
  return address.success ? hash('sha256', address.data) : null;
}

export function fileRevision(stat: BigIntStats) {
  const { dev, ino, birthtimeNs, ctimeNs, mtimeNs, size } = stat;
  return createHash('sha256')
    .update([dev, ino, birthtimeNs, ctimeNs, mtimeNs, size].join(':'))
    .digest('hex');
}
