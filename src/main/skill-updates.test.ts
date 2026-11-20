import { afterEach, describe, expect, it, jest } from '@jest/globals';
import type { CatalogueEntry } from '../contracts/catalogue';
import type { SkillRevision } from '../contracts/skill-management';
import { checkSkillUpdates, fetchSkillVersion } from './skill-updates';

const sha = (letter: string) => letter.repeat(40);

function install(id: string, revision: SkillRevision): CatalogueEntry {
  return {
    id: id.repeat(64),
    name: 'sample',
    kind: 'skill',
    description: null,
    editors: ['codex'],
    origins: [{ provider: 'codex', editor: 'codex' }],
    sourcePath: '~/skill/SKILL.md',
    sourceRevision: 'a'.repeat(64),
    project: null,
    createdAt: null,
    modifiedAt: '2026-04-30T10:00:00.000Z',
    enabled: null,
    mcpFormat: null,
    skill: {
      origin: 'installed',
      source: 'github',
      repository: revision.repository,
      webSource: `https://github.com/${revision.repository}`,
      lockPath: '~/.agents/.skill-lock.json',
      updatedAt: null,
      revision,
    },
  };
}

function tree(folder: string, content: string, truncated = false) {
  return Response.json({
    sha: sha('d'),
    truncated,
    tree: [
      { path: folder, type: 'tree', sha: content },
      { path: `${folder}/SKILL.md`, type: 'blob', sha: sha('f') },
    ],
  });
}

afterEach(() => {
  jest.restoreAllMocks();
});

it('rejects an upstream asset that has the right length and a different Git blob', async () => {
  const file = 'skills/sample/SKILL.md';
  const fetcher = jest
    .spyOn(globalThis, 'fetch')
    .mockImplementation((target) => {
      if (!(target instanceof URL)) throw new Error('Expected a URL');
      if (target.pathname.endsWith('/commits/HEAD')) {
        return Promise.resolve(
          Response.json({ sha: sha('c'), commit: { tree: { sha: sha('d') } } }),
        );
      }
      if (target.pathname.includes('/git/trees/')) {
        return Promise.resolve(
          Response.json({
            sha: sha('d'),
            truncated: false,
            tree: [
              { path: 'skills/sample', type: 'tree', sha: sha('b') },
              {
                path: file,
                type: 'blob',
                mode: '100644',
                size: 4,
                sha: sha('e'),
              },
            ],
          }),
        );
      }
      return Promise.resolve(new Response('fake'));
    });

  await expect(
    fetchSkillVersion({
      repository: 'quality/ux-tools',
      kind: 'tree',
      hash: sha('a'),
      path: file,
      ref: null,
    }),
  ).resolves.toEqual({ state: 'unsupported' });
  expect(fetcher).toHaveBeenCalledTimes(3);
});

describe('upstream skill checks', () => {
  const initial: SkillRevision = {
    repository: 'quality/ux-tools',
    kind: 'tree',
    hash: sha('a'),
    path: 'skills/sample/SKILL.md',
    ref: null,
  };

  it('compares the whole folder and deduplicates equal refs across installs', async () => {
    const fetcher = jest
      .spyOn(globalThis, 'fetch')
      .mockImplementation((target) => {
        if (!(target instanceof URL)) throw new Error('Expected a URL request');
        const url = target;
        const old = url.pathname.endsWith(sha('c'));
        expect(url.origin).toBe('https://api.github.com');
        expect(url.searchParams.get('recursive')).toBe('1');
        return Promise.resolve(
          tree('skills/sample', old ? sha('a') : sha('b')),
        );
      });
    const report = await checkSkillUpdates([
      install('a', initial),
      install('b', { ...initial, hash: sha('b') }),
      install('c', { ...initial, kind: 'commit', hash: sha('c') }),
      install('d', { ...initial, path: 'renamed/SKILL.md' }),
    ]);
    expect(report.results.map(({ state }) => state)).toEqual([
      'available',
      'current',
      'available',
      'missing',
    ]);
    expect(fetcher).toHaveBeenCalledTimes(2);
    for (const [, options] of fetcher.mock.calls) {
      expect(options?.redirect).toBe('error');
      expect(new Headers(options?.headers).has('authorization')).toBe(false);
    }
  });

  it('distinguishes pinned refs and keeps truncated or rate-limited results inconclusive', async () => {
    const fetcher = jest
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(tree('skills/sample', sha('a'), true))
      .mockResolvedValueOnce(new Response('', { status: 429 }));
    const report = await checkSkillUpdates([
      install('a', { ...initial, ref: 'release/v1' }),
      install('b', initial),
    ]);
    expect(report.results.map(({ state }) => state)).toEqual([
      'unavailable',
      'rate-limited',
    ]);
    const first = fetcher.mock.calls[0]?.[0];
    expect(first instanceof URL ? first.pathname : null).toBe(
      '/repos/quality/ux-tools/git/trees/release%2Fv1',
    );
  });
});
