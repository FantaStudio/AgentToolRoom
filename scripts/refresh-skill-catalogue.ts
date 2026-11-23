import {
  mkdir,
  readFile,
  rename,
  rm,
  rmdir,
  writeFile,
} from 'node:fs/promises';
import path from 'node:path';
import { errorCode } from '../src/local-files/metadata';
import { skillCatalogueSchema } from '../src/main/marketplace-catalogue-data';
import {
  catalogueSourcesSchema,
  rebuildSkillCatalogue,
} from '../src/main/marketplace-catalogue-refresh';

const output = 'catalogue/catalogue.json';
const work = '.local/catalogue-builder';

async function readJson(file: string): Promise<unknown> {
  return JSON.parse(await readFile(file, 'utf8'));
}

async function previousSnapshot() {
  try {
    return skillCatalogueSchema.parse(await readJson(output));
  } catch (error) {
    if (errorCode(error) === 'ENOENT') return null;
    throw error;
  }
}

async function refreshCatalogue(refresh: AbortController) {
  const lock = path.join(work, 'refresh.lock');
  const staged = path.join(lock, 'catalogue.json');
  await mkdir(work, { recursive: true });
  await mkdir(lock).catch((error: unknown) => {
    if (errorCode(error) === 'EEXIST')
      throw new Error(
        `Catalogue refresh lock exists at ${lock}. After a forced stop, remove it once no refresh is running.`,
      );
    throw error;
  });
  try {
    const sources = catalogueSourcesSchema.parse(
      await readJson('catalogue/skill-sources.json'),
    );
    const { snapshot, summaries } = await rebuildSkillCatalogue(
      sources,
      await previousSnapshot(),
      refresh,
    );
    for (const { repository, ...summary } of summaries)
      console.log(repository, summary);
    await writeFile(staged, `${JSON.stringify(snapshot, null, 2)}\n`, {
      flag: 'wx',
      signal: refresh.signal,
    });
    refresh.signal.throwIfAborted();
    await rename(staged, output);
  } finally {
    await rm(staged, { force: true });
    await rmdir(lock);
  }
}

const refresh = new AbortController();
function interruptRefresh() {
  refresh.abort(new Error('Catalogue refresh interrupted'));
}
process.once('SIGINT', interruptRefresh);
process.once('SIGTERM', interruptRefresh);
void refreshCatalogue(refresh)
  .catch((error: unknown) => {
    console.error(
      error instanceof Error ? error.message : 'Catalogue refresh failed',
    );
    process.exitCode = 1;
  })
  .finally(() => {
    process.off('SIGINT', interruptRefresh);
    process.off('SIGTERM', interruptRefresh);
  });
