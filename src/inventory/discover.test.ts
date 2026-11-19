import {
  mkdir,
  mkdtemp,
  realpath,
  rm,
  symlink,
  utimes,
  writeFile,
} from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from '@jest/globals';
import { catalogueSnapshotSchema } from '../contracts/catalogue';
import { discoverCatalogue } from './discover';
import { projectRoots } from './projects';

let root: string;
let home: string;
let project: string;

async function file(base: string, name: string, contents: string) {
  const target = path.join(base, name);
  await mkdir(path.dirname(target), { recursive: true });
  await writeFile(target, contents, 'utf8');
  return target;
}

beforeEach(async () => {
  root = await realpath(
    await mkdtemp(path.join(os.tmpdir(), 'toolroom-catalogue-test-')),
  );
  home = path.join(root, 'home');
  project = path.join(root, 'parcel');
  await mkdir(home);
  await mkdir(project);
});

afterEach(async () => {
  await rm(root, { recursive: true, force: true });
});

describe('editor inventory', () => {
  it('projects safe metadata from all formats and keeps distinct same-name entries', async () => {
    const skill = await file(
      home,
      '.agents/skills/inspect/SKILL.md',
      [
        '---',
        'name: inspect',
        'description: >-',
        '  Evidence for schema changes',
        '---',
        'PRIVATE_BODY_CANARY',
      ].join('\n'),
    );
    const modifiedAt = new Date('2026-08-15T12:00:00.000Z');
    await utimes(skill, modifiedAt, modifiedAt);
    await file(
      project,
      '.cursor/skills/inspect/SKILL.md',
      '---\nname: inspect\ndescription: A project copy\n---\n',
    );
    await file(
      home,
      '.codex/config.toml',
      [
        '[mcp_servers.sample]',
        'description = "Reads browser state"',
        'enabled = false',
        'command = "npx"',
        'args = ["ARGS_CANARY"]',
        '[mcp_servers.sample.env]',
        'SECRET_KEY = "ENV_CANARY"',
      ].join('\n'),
    );
    await file(
      home,
      '.cursor/mcp.json',
      '{"mcpServers": { "sample": { "url": "https://example.test/?token=URL_CANARY", }, }, }',
    );
    await file(
      project,
      '.vscode/mcp.json',
      '{ // JSONC\n"servers": { "sample": { "headers": {"Authorization": "HEADER_CANARY"}, }, }, }',
    );
    await file(
      home,
      '.codex/agents/derive.toml',
      'name = "derive"\ndescription = "Derives schemas"\ndeveloper_instructions = "INSTRUCTIONS_CANARY"\n',
    );
    await file(
      home,
      '.cursor/agents/review.md',
      '---\nname: review\ndescription: Reviews tests\n---\n',
    );
    await file(
      project,
      '.github/agents/api.agent.md',
      '---\nname: api\ndescription: Checks API errors\n---\n',
    );

    const snapshot = catalogueSnapshotSchema.parse(
      await discoverCatalogue(home, [project]),
    );
    expect(snapshot.issues).toEqual([]);
    expect(snapshot.entries).toHaveLength(8);
    expect(snapshot.entries).toContainEqual(
      expect.objectContaining({
        kind: 'skill',
        name: 'inspect',
        sourcePath: '~/.agents/skills/inspect/SKILL.md',
        editors: ['codex', 'cursor', 'vscode'],
        modifiedAt: modifiedAt.toISOString(),
        description: 'Evidence for schema changes',
        project: null,
      }),
    );
    expect(snapshot.entries).toContainEqual(
      expect.objectContaining({
        kind: 'skill',
        name: 'inspect',
        project: 'parcel',
        editors: ['cursor'],
      }),
    );
    expect(snapshot.entries).toContainEqual(
      expect.objectContaining({
        kind: 'mcp',
        name: 'sample',
        editors: ['codex'],
        enabled: false,
      }),
    );
    expect(snapshot.entries).toContainEqual(
      expect.objectContaining({
        kind: 'mcp',
        name: 'sample',
        editors: ['vscode'],
        project: 'parcel',
      }),
    );
    expect(
      new Set(
        snapshot.entries
          .filter((entry) => entry.name === 'sample')
          .map((entry) => entry.id),
      ).size,
    ).toBe(3);
    expect(JSON.stringify(snapshot)).not.toContain('CANARY');
  });

  it('continues through a malformed source and refuses a skill symlink outside the known roots', async () => {
    await file(home, '.codex/config.toml', '[mcp_servers.broken\n');
    await file(
      project,
      '.github/agents/good.agent.md',
      '---\nname: good\n---\n',
    );
    const external = await file(
      root,
      'outside/SKILL.md',
      '---\nname: forbidden\n---\n',
    );
    const skills = path.join(home, '.agents/skills');
    await mkdir(skills, { recursive: true });
    await symlink(path.dirname(external), path.join(skills, 'outside'));

    const snapshot = await discoverCatalogue(home, [project]);
    expect(snapshot.entries.map((entry) => entry.name)).toEqual(['good']);
    expect(snapshot.missingSources).toContainEqual(
      expect.objectContaining({
        sourcePath: '~/.codex/skills',
        editors: ['codex', 'cursor'],
      }),
    );
    expect(
      snapshot.missingSources.map((source) => source.sourcePath),
    ).not.toContain('~/.codex/config.toml');
    expect(snapshot.issues).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          sourcePath: '~/.codex/config.toml',
          reason: 'invalid',
        }),
        expect.objectContaining({
          sourcePath: '~/.agents/skills/outside',
          reason: 'outside',
        }),
      ]),
    );
  });

  it('detects changed and removed files without treating a reused name as an observed update', async () => {
    const asset = await file(
      home,
      '.cursor/skills/verify/SKILL.md',
      '---\nname: verify\ndescription: Before\n---\n',
    );
    const before = (await discoverCatalogue(home, [])).entries[0];
    await writeFile(asset, '---\nname: verify\ndescription: After\n---\n');
    const after = (await discoverCatalogue(home, [])).entries[0];
    expect(after).toEqual(
      expect.objectContaining({ id: before?.id, description: 'After' }),
    );
    await rm(asset);
    expect((await discoverCatalogue(home, [])).entries).toEqual([]);
  });
});

it('persists each canonical attached project in the local SQLite file', async () => {
  const database = path.join(root, 'local', 'catalogue.sqlite');
  expect(await projectRoots(database, null)).toEqual([]);
  expect(await projectRoots(database, project)).toEqual([project]);
  expect(await projectRoots(database, project)).toEqual([project]);
  expect(await projectRoots(database, null)).toEqual([project]);
});
