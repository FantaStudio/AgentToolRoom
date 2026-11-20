import fs from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, expect, it, jest } from '@jest/globals';
import { maxMetadataBytes } from '../local-files/metadata';
import { mcpEntryFingerprint } from '../local-files/revision';
import {
  addMcpEndpoint,
  MarketplaceCopilotCliFormat,
  MarketplaceRecovery,
  MarketplaceStale,
  readLocalConfig,
  writeMarketplaceFile,
} from './marketplace-config';
import { prepareInstall } from './marketplace-installer';
import { resolvePublicImport } from './marketplace-packages';
import { installPreparedSkill, prepareSkill } from './marketplace-skill';
import { MarketplaceDiscovery } from './marketplace-sources';
import { gitBlobHash, InvalidSkillPackage } from './skill-package';

let root: string;
const address = 'https://example.test/mcp';
const commit = 'a'.repeat(40);
const tree = 'b'.repeat(40);
const folder = 'c'.repeat(40);
const upstream = 'skills/sample/SKILL.md';
const definition =
  '---\nname: sample\ndescription: Sample marketplace skill\n---\n';
const blob = {
  size: Buffer.byteLength(definition),
  sha: gitBlobHash(Buffer.from(definition)),
};
const recipe = {
  kind: 'skill' as const,
  repository: 'fixture/tools',
  ref: null,
  file: upstream,
  commit,
  folderHash: folder,
  definition: blob,
  resources: [],
};

beforeEach(async () => {
  root = await fs.mkdtemp(
    path.join(await fs.realpath(tmpdir()), 'toolroom-market-'),
  );
});
afterEach(async () => {
  jest.restoreAllMocks();
  await fs.rm(root, { recursive: true, force: true });
});

it('keeps plugin pages consistent when a manifest becomes unavailable or recovers', async () => {
  const marketplace = new MarketplaceDiscovery();
  const start = Date.now();
  const clock = jest.spyOn(Date, 'now').mockReturnValue(start);
  let copilotAvailable = false;
  jest.spyOn(globalThis, 'fetch').mockImplementation((input) => {
    if (!(input instanceof URL)) throw new Error('Expected absolute URL');
    const copilot = input.pathname.includes('/github/awesome-copilot/');
    if (input.hostname === 'geminicli.com')
      return Promise.resolve(Response.json([]));
    if (!copilot && !input.pathname.includes('/openai/plugins/'))
      return Promise.resolve(Response.json({ plugins: [] }));
    if (copilot && !copilotAvailable)
      return Promise.resolve(new Response(null, { status: 503 }));
    const plugins = Array.from({ length: 40 }, (_, i) => ({
      name: `${copilot ? 'a' : 'z'}-${String(i).padStart(2, '0')}`,
      source: './plugins/sample',
    }));
    return Promise.resolve(Response.json({ plugins }));
  });

  const request = {
    kind: 'plugin',
    category: 'all',
    source: 'all',
    query: '',
    cursor: null,
  } as const;
  const partial = await marketplace.browse(request);
  expect(partial).toMatchObject({
    state: 'partial',
    cursor: expect.any(String),
    total: null,
    failures: [{ source: 'copilot', state: 'unavailable' }],
  });
  expect(partial.listings).toHaveLength(17);
  await expect(
    marketplace.browse({ ...request, cursor: partial.cursor }),
  ).resolves.toMatchObject({
    state: 'ready',
    listings: expect.arrayContaining([
      expect.objectContaining({
        item: expect.objectContaining({ name: 'z-17' }),
      }),
    ]),
    total: null,
  });

  copilotAvailable = true;
  const complete = await marketplace.browse(request);
  expect(complete).toMatchObject({
    state: 'ready',
    cursor: expect.any(String),
    total: 80,
  });
  expect(complete.listings.map(({ item }) => item.name)).toContain('a-00');

  const continuation = { ...request, cursor: complete.cursor };
  copilotAvailable = false;
  clock.mockReturnValue(start + 301_000);
  await expect(marketplace.browse(continuation)).resolves.toMatchObject({
    state: 'unavailable',
    listings: [],
    total: null,
    failures: [{ source: 'copilot', state: 'unavailable' }],
  });
  copilotAvailable = true;
  const next = await marketplace.browse(continuation);
  expect(next).toMatchObject({
    state: 'ready',
    cursor: expect.any(String),
    total: 80,
    failures: [],
  });
  expect(next.listings.map(({ item }) => item.name)).toContain('a-17');
  expect(next.listings.map(({ item }) => item.name)).toContain('z-17');
  await expect(
    marketplace.browse({ ...continuation, query: 'changed' }),
  ).resolves.toMatchObject({ state: 'unavailable', listings: [] });
});

it('reuses in-flight searches and backs off a rate-limited public origin', async () => {
  const marketplace = new MarketplaceDiscovery();
  const start = Date.now();
  const clock = jest.spyOn(Date, 'now').mockReturnValue(start);
  const fetcher = jest
    .spyOn(globalThis, 'fetch')
    .mockResolvedValueOnce(
      new Response(null, { status: 429, headers: { 'Retry-After': '120' } }),
    )
    .mockImplementation(() =>
      Promise.resolve(
        Response.json({
          success: true,
          data: { skills: [], pagination: { page: 1, hasNext: false } },
        }),
      ),
    );
  const input = {
    kind: 'skill',
    source: 'skillsmp',
    query: 'release',
    category: 'all',
    cursor: null,
  } as const;
  const failure = {
    state: 'rate-limited',
    failures: [{ source: 'skillsmp', state: 'rate-limited' }],
  };
  const responses = await Promise.all([
    marketplace.browse(input),
    marketplace.browse(input),
  ]);
  expect(responses[0]).toMatchObject(failure);
  expect(responses[1]).toMatchObject(failure);
  clock.mockReturnValue(start + 119_000);
  await expect(
    marketplace.browse({ ...input, query: 'typescript' }),
  ).resolves.toMatchObject(failure);
  expect(fetcher).toHaveBeenCalledTimes(1);
  clock.mockReturnValue(start + 120_000);
  await expect(marketplace.browse(input)).resolves.toMatchObject({
    state: 'ready',
    failures: [],
  });
  await expect(marketplace.browse(input)).resolves.toMatchObject({
    state: 'ready',
  });
  expect(fetcher).toHaveBeenCalledTimes(2);
});

function gitFixture() {
  return jest.spyOn(globalThis, 'fetch').mockImplementation((input) => {
    if (!(input instanceof URL)) throw new Error('Expected absolute URL');
    if (input.pathname.endsWith('/commits/release')) {
      return Promise.resolve(new Response('', { status: 404 }));
    }
    if (input.pathname.includes('/commits/')) {
      return Promise.resolve(
        Response.json({ sha: commit, commit: { tree: { sha: tree } } }),
      );
    }
    if (input.pathname.includes('/git/trees/')) {
      return Promise.resolve(
        Response.json({
          sha: tree,
          truncated: false,
          tree: [
            { path: 'skills/sample', type: 'tree', sha: folder },
            { path: upstream, type: 'blob', mode: '100644', ...blob },
          ],
        }),
      );
    }
    return Promise.resolve(new Response(definition));
  });
}

it('resolves a branch with a slash and reports the definition relative to its repository', async () => {
  const fetcher = gitFixture();
  const result = await resolvePublicImport(
    'https://github.com/fixture/tools/tree/release/stable/skills/sample',
  );
  expect(result).toMatchObject({
    state: 'ready',
    packages: [
      { view: { definitionPath: upstream }, recipe: { ref: 'release/stable' } },
    ],
  });
  expect(
    fetcher.mock.calls.map(([input]) =>
      input instanceof URL ? input.href : null,
    ),
  ).toContain(
    'https://api.github.com/repos/fixture/tools/commits/release%2Fstable',
  );
});

it('preserves an editor save between the revision check and the configuration move', async () => {
  const config = path.join(root, 'mcp.json');
  const original = '{"mcpServers":{}}\n';
  const editorSave =
    '// From the editor\n{"mcpServers":{"existing":{"url":"https://existing.test/"}}}\n';
  await fs.writeFile(config, original);
  const before = await readLocalConfig(config);
  const move = fs.rename;
  jest.spyOn(fs, 'rename').mockImplementation(async (source, target) => {
    if (source === config) await fs.writeFile(config, editorSave);
    return move(source, target);
  });
  const incoming = Buffer.from(
    addMcpEndpoint('cursor', original, 'new', address),
  );
  await expect(
    writeMarketplaceFile(root, 'mcp.json', incoming, before),
  ).rejects.toBeInstanceOf(MarketplaceStale);
  expect(await fs.readFile(config, 'utf8')).toBe(editorSave);
});

it('keeps the editor save if it uses the original file while the new config is published', async () => {
  const config = path.join(root, 'config.toml');
  const original = 'theme = "light"\n';
  const edit = '[ui]\ncompact = true\n';
  await fs.writeFile(config, original);
  const before = await readLocalConfig(config);
  const editor = await fs.open(config, 'a');
  const publish = fs.link;
  jest.spyOn(fs, 'link').mockImplementation(async (source, target) => {
    if (target === config) await editor.appendFile(edit);
    return publish(source, target);
  });
  try {
    const proposed = Buffer.from(
      addMcpEndpoint('codex', original, 'docs', address),
    );
    const result = writeMarketplaceFile(root, 'config.toml', proposed, before);
    await expect(result).rejects.toBeInstanceOf(MarketplaceRecovery);
    await expect(result).rejects.toMatchObject({
      publishedFile: config,
      file: expect.stringContaining('/previous'),
    });
    const stage = (await fs.readdir(root)).find((name) =>
      name.startsWith('.toolroom-market-'),
    );
    if (!stage) throw new Error('Missing retained configuration');
    expect(await fs.readFile(path.join(root, stage, 'previous'), 'utf8')).toBe(
      original + edit,
    );
    expect(await fs.readFile(config)).toEqual(proposed);
  } finally {
    await editor.close();
  }
});

it('keeps a privately held original when an editor saves after installation returns', async () => {
  const config = path.join(root, 'config.toml');
  const original = 'theme = "light"\n';
  await fs.writeFile(config, original);
  const before = await readLocalConfig(config);
  const editor = await fs.open(config, 'a');
  try {
    const proposed = Buffer.from(
      addMcpEndpoint('codex', original, 'docs', address),
    );
    const backup = await writeMarketplaceFile(
      root,
      'config.toml',
      proposed,
      before,
    );
    if (!backup) throw new Error('Missing saved original');
    const update = '[ui]\ncompact = true\n';
    await editor.appendFile(update);
    expect(await fs.readFile(backup, 'utf8')).toBe(original + update);
    expect(await fs.readFile(config)).toEqual(proposed);
    const folder = path.dirname(backup);
    expect((await fs.readdir(folder)).sort()).toEqual([
      '.gitignore',
      'previous',
    ]);
    expect(await fs.readFile(path.join(folder, '.gitignore'), 'utf8')).toBe(
      '*\n',
    );
    if (process.platform !== 'win32')
      expect((await fs.stat(folder)).mode & 0o077).toBe(0);
  } finally {
    await editor.close();
  }
});

it('keeps JSONC comments, and retains MCP provenance when only activation changes', () => {
  const original =
    '{\n  // Keep this comment\n  "mcpServers": { "existing": {}, },\n}\n';
  const result = addMcpEndpoint('copilot', original, 'docs', address);
  expect(result).toContain('// Keep this comment');
  expect(result).toContain('"existing"');
  expect(result).toContain(`"url": "${address}"`);
  expect(
    mcpEntryFingerprint({ url: address, type: 'http', enabled: false }),
  ).toBe(mcpEntryFingerprint({ url: address, type: 'http', enabled: true }));
  expect(mcpEntryFingerprint({ url: `${address}?credential=test` })).toBeNull();
  expect(() =>
    addMcpEndpoint('copilot', '{"docs":{"type":"http"}}', 'docs', address),
  ).toThrow(MarketplaceCopilotCliFormat);
});

it('does not create a project MCP config that would shadow Copilot CLI definitions', async () => {
  await fs.mkdir(path.join(root, '.github'));
  await fs.writeFile(
    path.join(root, '.github/mcp.json'),
    '{"local":{"type":"stdio","command":"fixture"}}',
  );
  await expect(
    prepareInstall(
      root,
      { provider: 'copilot', project: root },
      {
        view: {
          id: 'd'.repeat(64),
          kind: 'mcp',
          name: 'Docs',
          category: 'documentation',
          description: null,
          source: 'registry',
          origin: 'example/docs',
          url: 'https://example.test/docs',
          version: '1.0',
          setup: 'ready',
          providers: ['copilot'],
          endpoint: address,
          agent: null,
          definitionPath: null,
        },
        recipe: { kind: 'mcp', key: 'docs', endpoint: address },
      },
    ),
  ).rejects.toBeInstanceOf(MarketplaceCopilotCliFormat);
  await expect(fs.lstat(path.join(root, '.mcp.json'))).rejects.toMatchObject({
    code: 'ENOENT',
  });
});

it('does not publish a new skill when the journal cannot fit its installation row', async () => {
  gitFixture();
  const lockFile = path.join(root, '.agents/.skill-lock.json');
  await fs.mkdir(path.dirname(lockFile));
  const original = JSON.stringify({
    version: 3,
    skills: {},
    metadata: 'x'.repeat(maxMetadataBytes - 100),
  });
  await fs.writeFile(lockFile, original);
  const plan = await prepareSkill(
    root,
    { provider: 'codex', project: null },
    recipe,
  );
  const written = { paths: [], backup: null };
  await expect(installPreparedSkill(plan, written)).rejects.toBeInstanceOf(
    InvalidSkillPackage,
  );
  expect(written).toEqual({ paths: [], backup: null });
  expect(await fs.readFile(lockFile, 'utf8')).toBe(original);
  await expect(fs.lstat(plan.canonical)).rejects.toMatchObject({
    code: 'ENOENT',
  });
});

it('withdraws its new skill if another writer changes the journal during publication', async () => {
  gitFixture();
  const lockFile = path.join(root, '.agents/.skill-lock.json');
  await fs.mkdir(path.dirname(lockFile));
  const original = '{"version":3,"skills":{}}';
  const editorSave = '{"version":3,"skills":{},"preserve":"other writer"}';
  await fs.writeFile(lockFile, original);
  const plan = await prepareSkill(
    root,
    { provider: 'codex', project: null },
    recipe,
  );
  const move = fs.rename;
  jest.spyOn(fs, 'rename').mockImplementation(async (source, target) => {
    if (source === lockFile) await fs.writeFile(lockFile, editorSave);
    return move(source, target);
  });
  const written = { paths: [], backup: null };
  await expect(installPreparedSkill(plan, written)).rejects.toBeInstanceOf(
    MarketplaceStale,
  );
  expect(written).toEqual({ paths: [], backup: null });
  expect(await fs.readFile(lockFile, 'utf8')).toBe(editorSave);
  await expect(fs.lstat(path.dirname(plan.canonical))).rejects.toMatchObject({
    code: 'ENOENT',
  });
});
