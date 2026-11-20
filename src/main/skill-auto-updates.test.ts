import { hash } from 'node:crypto';
import { mkdir, mkdtemp, realpath, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { expect, it, jest } from '@jest/globals';
import type { CatalogueSnapshot } from '../contracts/catalogue';
import { SkillAutoStore } from './skill-auto-store';
import { SkillAutoUpdates } from './skill-auto-updates';
import { currentRevision } from './skill-package';

it('checks overdue subscriptions daily and skips edited folders even after installer revisions change', async () => {
  const temp = await mkdtemp(path.join(tmpdir(), 'toolroom-auto-schedule-'));
  const home = await realpath(temp);
  const parent = path.join(home, '.agents', 'skills', 'example');
  const definition = path.join(parent, 'SKILL.md');
  const storeFile = path.join(home, 'skill-auto-update.json');
  const name = 'example';
  const repository = 'fixture/tools';
  const upstream = 'skills/example/SKILL.md';
  const folderHash = 'a'.repeat(40);
  const id = '1'.repeat(64);
  const key = hash('sha256', JSON.stringify([repository, upstream, 'HEAD']));
  const clock = jest.spyOn(Date, 'now');
  let updater: SkillAutoUpdates | undefined;
  try {
    const startedAt = Date.parse('2026-11-20T12:00:00.000Z');
    clock.mockReturnValue(startedAt);
    await mkdir(parent, { recursive: true });
    await writeFile(
      definition,
      '---\nname: example\ndescription: Synthetic skill\n---\n',
    );
    const sourceRevision = await currentRevision(definition);
    if (!sourceRevision) throw new Error('Missing test skill');
    const snapshot: CatalogueSnapshot = {
      entries: [
        {
          id,
          name,
          kind: 'skill',
          description: null,
          editors: ['codex'],
          origins: [{ editor: 'codex', provider: 'codex' }],
          sourcePath: '~/.agents/skills/example/SKILL.md',
          sourceRevision,
          project: null,
          createdAt: null,
          modifiedAt: '2026-11-19T12:00:00.000Z',
          enabled: null,
          mcpFormat: null,
          skill: {
            origin: 'installed',
            source: 'github',
            repository,
            webSource: null,
            lockPath: '~/.agents/.skill-lock.json',
            updatedAt: null,
            revision: {
              kind: 'tree',
              hash: folderHash,
              repository,
              path: upstream,
              ref: null,
            },
          },
        },
      ],
      projects: [],
      issues: [],
      missingSources: [],
      customSources: [],
      scannedAt: '2026-11-20T12:00:00.000Z',
    };
    const catalogue = {
      read: () => Promise.resolve(snapshot),
      rescanAfterFileChange: () => Promise.resolve(snapshot),
    };
    const changes = { change: <T>(operation: () => Promise<T>) => operation() };
    const store = new SkillAutoStore(storeFile);
    const fetcher = jest
      .spyOn(globalThis, 'fetch')
      .mockImplementation((input) => {
        if (!(input instanceof URL)) throw new Error('Expected a URL');
        const root = 'e'.repeat(40);
        return Promise.resolve(
          input.pathname.includes('/commits/')
            ? Response.json({
                sha: 'c'.repeat(40),
                commit: { tree: { sha: root } },
              })
            : Response.json({
                sha: root,
                truncated: false,
                tree: [
                  { path: 'skills/example', type: 'tree', sha: folderHash },
                  { path: upstream, type: 'blob', sha: 'b'.repeat(40) },
                ],
              }),
        );
      });

    updater = new SkillAutoUpdates(catalogue, changes, store, home);
    await updater.start();
    expect(fetcher).not.toHaveBeenCalled();
    expect(await updater.overview()).toEqual({
      enabledCount: 0,
      activity: null,
    });
    await updater.stop();
    await store.change((state) => {
      state.subscriptions[key] = {
        name,
        repository,
        path: upstream,
        ref: null,
        nextCheck: startedAt - 1,
        lastRun: null,
      };
    });

    const reopenedStore = new SkillAutoStore(storeFile);
    updater = new SkillAutoUpdates(catalogue, changes, reopenedStore, home);
    await updater.start();
    expect(fetcher).toHaveBeenCalledTimes(2);
    const nextDay = startedAt + 24 * 60 * 60 * 1000;
    expect(await updater.overview()).toMatchObject({
      enabledCount: 1,
      activity: {
        source: key,
        name,
        stage: { phase: 'finished', outcome: 'current' },
      },
    });
    expect((await updater.status(id))?.nextCheckAt).toBe(
      new Date(nextDay).toISOString(),
    );
    expect((await reopenedStore.read()).subscriptions[key]).toEqual({
      name,
      repository,
      path: upstream,
      ref: null,
      nextCheck: nextDay,
      lastRun: { state: 'current', at: '2026-11-20T12:00:00.000Z' },
    });
    clock.mockReturnValue(nextDay - 1);
    await updater.start();
    expect(fetcher).toHaveBeenCalledTimes(2);
    clock.mockReturnValue(nextDay);
    await updater.start();
    expect(fetcher).toHaveBeenCalledTimes(4);

    const entry = snapshot.entries.at(0);
    const installation = entry?.skill;
    if (
      !entry ||
      installation?.origin !== 'installed' ||
      !installation.revision
    )
      throw new Error('Missing fixture installation');
    const edited = '---\nname: example\ndescription: Local edit\n---\n';
    await writeFile(definition, edited);
    const editedRevision = await currentRevision(definition);
    if (!editedRevision) throw new Error('Missing edited fixture');
    entry.sourceRevision = editedRevision;
    entry.skill = {
      ...installation,
      revision: { ...installation.revision, hash: 'd'.repeat(40) },
    };
    clock.mockReturnValue(nextDay + 24 * 60 * 60 * 1000);
    await updater.start();
    expect(fetcher).toHaveBeenCalledTimes(4);
    expect(
      (await reopenedStore.read()).subscriptions[key]?.lastRun?.state,
    ).toBe('skipped');

    const beforeDisable = await updater.status(id);
    if (!beforeDisable?.enabled) throw new Error('Missing active subscription');
    entry.skill = {
      ...installation,
      revision: { ...installation.revision, ref: 'preview' },
    };
    await expect(
      updater.set({
        type: 'enable',
        source: beforeDisable.source,
        reference: { id, sourceRevision: editedRevision },
      }),
    ).rejects.toThrow('SKILL_AUTO_INVALID_REFERENCE');
    const moved = await updater.status(id);
    expect(moved?.enabled).toBe(false);
    snapshot.entries.length = 0;
    expect((await updater.overview()).enabledCount).toBe(1);
    expect(await updater.list()).toMatchObject([
      { name, repository, enabled: true, locations: 0, reference: null },
    ]);
    expect(
      await updater.set({ type: 'disable', source: beforeDisable.source, id }),
    ).toBeNull();
    expect((await reopenedStore.read()).subscriptions[key]).toBeUndefined();
    expect((await updater.overview()).enabledCount).toBe(0);
  } finally {
    await updater?.stop();
    jest.restoreAllMocks();
    await rm(temp, { recursive: true, force: true });
  }
});
