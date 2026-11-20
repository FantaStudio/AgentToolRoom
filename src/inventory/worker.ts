import path from 'node:path';
import {
  catalogueSnapshotSchema,
  scanRequestSchema,
} from '../contracts/catalogue';
import type { ScanResponse } from '../contracts/catalogue';
import { discoverCatalogue } from './discover';
import {
  catalogueRoots,
  InvalidSourceError,
  ProjectLimitError,
  SourceLimitError,
} from './projects';

function scanError(
  error: unknown,
): Extract<ScanResponse, { ok: false }>['reason'] {
  if (error instanceof ProjectLimitError) return 'project-limit';
  if (error instanceof SourceLimitError) return 'source-limit';
  if (error instanceof InvalidSourceError) return 'invalid-source';
  return 'scan';
}

async function scan(message: unknown): Promise<ScanResponse> {
  try {
    const { home, database, mutation } = scanRequestSchema.parse(message);
    if (!path.isAbsolute(home) || !path.isAbsolute(database)) {
      return { ok: false, reason: 'scan' };
    }
    const { projects, sources, marks, receipts } = await catalogueRoots(
      database,
      mutation,
    );
    const snapshot = await discoverCatalogue(
      home,
      projects,
      sources,
      marks,
      receipts,
    );
    return { ok: true, snapshot: catalogueSnapshotSchema.parse(snapshot) };
  } catch (error) {
    return { ok: false, reason: scanError(error) };
  }
}

const port = process.parentPort;

port.once('message', (event: { data: unknown }) => {
  void scan(event.data).then((response) => {
    port.postMessage(response);
  });
});
