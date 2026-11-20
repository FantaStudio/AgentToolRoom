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
import { catalogueRoots, InvalidSourceError } from './projects';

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

  it('automatically reads registered providers and records the editor hosting each extension', async () => {
    const cursorHomes: Partial<Record<NodeJS.Platform, string>> = {
      darwin: 'Library/Application Support/Cursor/User',
      linux: '.config/Cursor/User',
      win32: 'AppData/Roaming/Cursor/User',
    };
    const cursorHome = cursorHomes[process.platform] ?? '.config/Cursor/User';
    const rooStorage = `${cursorHome}/globalStorage/rooveterinaryinc.roo-cline/settings`;
    const locations = [
      [
        '.claude.json',
        '{"mcpServers":{"claude-server":{"command":"CANARY"}},"oauthAccount":{"id":"CANARY"}}',
      ],
      [
        '.config/kilo/kilo.jsonc',
        '{"mcp":{"kilo-server":{"enabled":false,"environment":{"AUTH":"CANARY"}}},"agent":{"kilo-review":{"description":"Reviews contracts","prompt":"CANARY"}}}',
      ],
      [
        `${rooStorage}/mcp_settings.json`,
        '{"mcpServers":{"roo-server":{"disabled":true,"url":"CANARY"}}}',
      ],
      [
        `${rooStorage}/custom_modes.yaml`,
        'customModes:\n  - slug: review\n    name: Roo Review\n    whenToUse: Review changes\n    roleDefinition: CANARY\n',
      ],
      [
        '.cline/data/settings/cline_mcp_settings.json',
        '{"mcpServers":{"cline-server":{"disabled":false}}}',
      ],
      [
        '.config/opencode/opencode.jsonc',
        '{"mcp":{"servers":{"open-code-server":{"type":"local","command":["CANARY"]}}},"agents":{"opencode-review":{"description":"Reviews patches","system":"CANARY"}}}',
      ],
      [
        '.gemini/agents/check.md',
        '---\nname: gemini-check\ndescription: Checks Gemini workspace\n---\nCANARY\n',
      ],
      [
        '.codeium/windsurf/mcp_config.json',
        '{"mcpServers":{"windsurf-server":{"args":["CANARY"]}}}',
      ],
      [
        '.config/zed/settings.json',
        '{"context_servers":{"zed-server":{"enabled":true}},"agent_servers":{"zed-external":{"command":"CANARY"}}}',
      ],
      [
        '.continue/mcpServers/example.yaml',
        'name: Example\nmcpServers:\n  - uses: example/docs\n    with:\n      auth: CANARY\n',
      ],
      [
        '.zcode/cli/config.json',
        '{"mcp":{"servers":{"zcode-server":{"enable":false,"headers":{"Authorization":"CANARY"}}}}}',
      ],
      [
        '.zcode/skills/audit/SKILL.md',
        '---\nname: zcode-audit\ndescription: Audits project metadata\n---\nCANARY\n',
      ],
    ] as const;
    await Promise.all([
      ...locations.map(([relative, contents]) =>
        file(home, relative, contents),
      ),
      ...[
        '.cursor/extensions/kilocode.kilo-code-7.8.27',
        '.vscode/extensions/kilocode.kilo-code-7.8.18',
        '.cursor/extensions/rooveterinaryinc.roo-cline-3.54.0',
      ].map((relative) =>
        mkdir(path.join(home, relative), { recursive: true }),
      ),
    ]);
    const snapshot = catalogueSnapshotSchema.parse(
      await discoverCatalogue(home, []),
    );
    expect(snapshot.issues).toEqual([]);
    expect(snapshot.entries.map(({ name }) => name)).toEqual(
      expect.arrayContaining([
        'claude-server',
        'kilo-server',
        'kilo-review',
        'roo-server',
        'Roo Review',
        'cline-server',
        'open-code-server',
        'opencode-review',
        'gemini-check',
        'windsurf-server',
        'zed-server',
        'zed-external',
        'example/docs',
        'zcode-server',
        'zcode-audit',
      ]),
    );
    expect(
      snapshot.entries.find(({ name }) => name === 'kilo-server'),
    ).toMatchObject({
      enabled: false,
      origins: [
        { provider: 'kilo', editor: 'cursor' },
        { provider: 'kilo', editor: 'vscode' },
      ],
    });
    expect(
      snapshot.entries.find(({ name }) => name === 'roo-server'),
    ).toMatchObject({
      enabled: false,
      origins: [{ provider: 'roo', editor: 'cursor' }],
    });
    expect(
      snapshot.entries.find(({ name }) => name === 'zcode-server'),
    ).toMatchObject({
      enabled: false,
      origins: [{ provider: 'zcode', editor: 'zcode' }],
    });
    expect(
      snapshot.entries.find(({ name }) => name === 'claude-server'),
    ).toMatchObject({
      editors: [],
      origins: [{ provider: 'claude', editor: null }],
    });
    expect(JSON.stringify(snapshot)).not.toContain('CANARY');
  });
});

it('persists each canonical attached project in the local SQLite file', async () => {
  const database = path.join(root, 'local', 'catalogue.sqlite');
  const mutation = { type: 'attach-project', path: project } as const;
  expect((await catalogueRoots(database, null)).projects).toEqual([]);
  expect((await catalogueRoots(database, mutation)).projects).toEqual([
    project,
  ]);
  expect((await catalogueRoots(database, mutation)).projects).toEqual([
    project,
  ]);
  expect((await catalogueRoots(database, null)).projects).toEqual([project]);
});

it('matches installer provenance by canonical installation path and preserves explicit marks', async () => {
  const skillText =
    '---\nname: design\ndescription: Examines interfaces\n---\n';
  await file(home, '.agents/skills/design/SKILL.md', skillText);
  await file(home, '.cursor/skills/design/SKILL.md', skillText);
  const projectFile = await file(
    project,
    '.agents/skills/design/SKILL.md',
    skillText,
  );
  const row = {
    sourceType: 'github',
    source: 'quality/ux-tools',
    sourceUrl: 'https://example.test/?token=LOCK_CREDENTIAL_CANARY',
    skillPath: 'skills/design/SKILL.md',
  };
  await file(
    home,
    '.agents/.skill-lock.json',
    JSON.stringify({
      version: 3,
      skills: {
        design: {
          ...row,
          skillFolderHash: 'a'.repeat(40),
          updatedAt: '2024-04-30T13:17:58.000Z',
        },
      },
    }),
  );
  const localLock = await file(
    project,
    'skills-lock.json',
    JSON.stringify({
      version: 2,
      skills: {
        design: { ...row, commit: 'b'.repeat(40), ref: 'stable' },
      },
    }),
  );
  const installed = await discoverCatalogue(home, [project]);
  expect(installed.entries).toEqual(
    expect.arrayContaining([
      expect.objectContaining({
        sourcePath: '~/.agents/skills/design/SKILL.md',
        skill: expect.objectContaining({
          origin: 'installed',
          repository: 'quality/ux-tools',
          webSource: 'https://github.com/quality/ux-tools',
          updatedAt: '2024-04-30T13:17:58.000Z',
          revision: expect.objectContaining({
            kind: 'tree',
            hash: 'a'.repeat(40),
          }),
        }),
      }),
      expect.objectContaining({
        sourcePath: projectFile,
        skill: expect.objectContaining({
          origin: 'installed',
          updatedAt: null,
          lockPath: localLock,
          revision: expect.objectContaining({
            kind: 'commit',
            hash: 'b'.repeat(40),
            ref: 'stable',
          }),
        }),
      }),
    ]),
  );
  expect(JSON.stringify(installed)).not.toContain('CANARY');
  const manual = installed.entries.find(
    ({ sourcePath }) => sourcePath === '~/.cursor/skills/design/SKILL.md',
  );
  if (!manual) throw new Error('Missing second skill copy');
  expect(manual.skill).toEqual({ origin: 'unknown' });

  const database = path.join(root, 'local', 'catalogue.sqlite');
  await catalogueRoots(database, {
    type: 'mark-skill',
    id: manual.id,
    own: true,
  });
  const { marks } = await catalogueRoots(database, null);
  const marked = await discoverCatalogue(home, [project], [], marks);
  expect(marked.entries.find(({ id }) => id === manual.id)?.skill).toEqual({
    origin: 'own',
  });
  expect(
    marked.entries.filter(({ skill }) => skill?.origin === 'installed'),
  ).toHaveLength(2);

  await writeFile(
    localLock,
    JSON.stringify({
      version: 1,
      skills: { design: { ...row, commit: 'b'.repeat(40) } },
    }),
  );
  const oldLock = await discoverCatalogue(home, [project]);
  expect(
    oldLock.entries.find(({ sourcePath }) => sourcePath === projectFile)?.skill,
  ).toMatchObject({ origin: 'installed', revision: null });
});

it('projects HTTPS installer sources and omits unsafe URLs from the catalogue', async () => {
  const sources = [
    [
      'gitlab-tools',
      'https://gitlab.example.test/team/tools.git',
      'https://gitlab.example.test/team/tools',
    ],
    [
      'authenticated',
      'https://account:LOCK_CANARY@gitlab.example.test/team/tools.git',
      null,
    ],
    ['signed', 'https://example.test/tools?token=LOCK_CANARY', null],
    ['unsupported', 'file:///LOCK_CANARY', null],
  ] as const;
  await Promise.all(
    sources.map(([name]) =>
      file(
        home,
        `.agents/skills/${name}/SKILL.md`,
        `---\nname: ${name}\n---\n`,
      ),
    ),
  );
  await file(
    home,
    '.agents/.skill-lock.json',
    JSON.stringify({
      version: 3,
      skills: Object.fromEntries(
        sources.map(([name, sourceUrl]) => [
          name,
          { sourceType: 'gitlab', sourceUrl },
        ]),
      ),
    }),
  );
  const snapshot = catalogueSnapshotSchema.parse(
    await discoverCatalogue(home, []),
  );
  for (const [name, , webSource] of sources) {
    expect(
      snapshot.entries.find((entry) => entry.name === name)?.skill,
    ).toEqual(expect.objectContaining({ origin: 'installed', webSource }));
  }
  expect(JSON.stringify(snapshot)).not.toContain('LOCK_CANARY');
});

it('scans and disconnects a registered provider folder and accepts only known configuration files', async () => {
  const database = path.join(root, 'local', 'catalogue.sqlite');
  const folder = path.join(root, 'extra');
  const agent = await file(
    folder,
    'agents/verify.md',
    '---\nname: extra-verify\n---\n',
  );
  const mcp = await file(
    folder,
    'kilo.jsonc',
    '{"mcp":{"extra-mcp":{"enabled":true}}}',
  );
  const credentials = await file(folder, 'auth.json', '{"CANARY":"CANARY"}');
  const registration = {
    type: 'add-source',
    provider: 'kilo',
    kind: 'directory',
    path: folder,
  } as const;
  await catalogueRoots(database, registration);
  await catalogueRoots(database, registration);
  const persisted = await catalogueRoots(database, null);
  expect(persisted.sources).toHaveLength(1);
  expect(
    (await discoverCatalogue(home, [], persisted.sources)).entries,
  ).toEqual(
    expect.arrayContaining([
      expect.objectContaining({ name: 'extra-verify', sourcePath: agent }),
      expect.objectContaining({ name: 'extra-mcp', sourcePath: mcp }),
    ]),
  );

  await expect(
    catalogueRoots(database, {
      ...registration,
      kind: 'file',
      path: credentials,
    }),
  ).rejects.toBeInstanceOf(InvalidSourceError);
  const added = await catalogueRoots(database, {
    ...registration,
    kind: 'file',
    path: mcp,
  });
  const folderId = added.sources.find(({ kind }) => kind === 'directory')?.id;
  if (folderId === undefined) throw new Error('Missing registered folder');
  const disconnected = await catalogueRoots(database, {
    type: 'remove-source',
    id: folderId,
  });
  expect(
    (await discoverCatalogue(home, [], disconnected.sources)).entries.map(
      ({ name }) => name,
    ),
  ).toEqual(['extra-mcp']);
  expect((await catalogueRoots(database, registration)).sources).toHaveLength(
    2,
  );
  const direct = await catalogueRoots(database, {
    ...registration,
    path: path.dirname(agent),
  });
  expect(
    (await discoverCatalogue(home, [], direct.sources)).entries.filter(
      ({ name }) => name === 'extra-verify',
    ),
  ).toHaveLength(1);
});
