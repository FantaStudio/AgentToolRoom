import path from 'node:path';
import {
  catalogueSnapshotSchema,
  scanRequestSchema,
} from '../contracts/catalogue';
import type { ScanResponse } from '../contracts/catalogue';
import { discoverCatalogue } from './discover';
import { projectRoots, ProjectLimitError } from './projects';

async function scan(message: unknown): Promise<ScanResponse> {
  try {
    const { home, database, project } = scanRequestSchema.parse(message);
    if (
      ![home, database, ...(project ? [project] : [])].every((value) =>
        path.isAbsolute(value),
      )
    ) {
      return { ok: false, reason: 'scan' };
    }
    const roots = await projectRoots(database, project);
    const snapshot = await discoverCatalogue(home, roots);
    return { ok: true, snapshot: catalogueSnapshotSchema.parse(snapshot) };
  } catch (error) {
    return {
      ok: false,
      reason: error instanceof ProjectLimitError ? 'project-limit' : 'scan',
    };
  }
}

const port = process.parentPort;

port.once('message', (event: { data: unknown }) => {
  void scan(event.data).then((response) => {
    port.postMessage(response);
  });
});
