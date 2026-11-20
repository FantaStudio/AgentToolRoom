import { createHash } from 'node:crypto';
import type { BigIntStats } from 'node:fs';

export function fileRevision(stat: BigIntStats) {
  const { dev, ino, birthtimeNs, ctimeNs, mtimeNs, size } = stat;
  return createHash('sha256')
    .update([dev, ino, birthtimeNs, ctimeNs, mtimeNs, size].join(':'))
    .digest('hex');
}
