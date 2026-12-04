import { spawn } from 'node:child_process';
import { mkdir, readFile, readdir } from 'node:fs/promises';
import { createInterface } from 'node:readline';
import { _electron, expect, test } from '@playwright/test';
import * as z from 'zod/mini';
import { bundledSkillCatalogue } from '../../src/main/marketplace-catalogue';
import {
  skillCatalogueCacheFile,
  writeSkillCatalogueCache,
} from '../../src/main/marketplace-catalogue-cache';

const replyId = z.object({ id: z.int() });
const legacy = '2025-11-25';
const current = '2026-07-28';

for (const version of [legacy, current]) {
  test(`serves MCP ${version} over stdio beside the desktop process and exits on EOF`, async ({}, info) => {
    const home = info.outputPath('home');
    const profile = info.outputPath('profile');
    await mkdir(home, { recursive: true });
    const cache = skillCatalogueCacheFile(profile);
    const nextCheck = Date.now() + 86_400_000;
    await writeSkillCatalogueCache(cache, { nextCheck, snapshot: null });
    const env = { HOME: home, USERPROFILE: home, TMPDIR: home, TEMP: home };
    const desktop = await _electron.launch({
      args: ['.', `--user-data-dir=${profile}`],
      env,
    });
    const mcp = spawn(
      desktop.process().spawnfile,
      ['.', '--toolroom-mcp', `--user-data-dir=${profile}`],
      { env },
    );
    const exited = Promise.withResolvers<number | null>();
    mcp.once('exit', (code) => {
      exited.resolve(code);
    });
    mcp.once('error', exited.reject);
    mcp.stderr.resume();
    const replies = new Map<number, unknown>();
    const unexpected: string[] = [];
    let desktopClosed = false;
    createInterface({ input: mcp.stdout }).on('line', (line) => {
      try {
        const reply: unknown = JSON.parse(line);
        const id = replyId.safeParse(reply).data?.id;
        if (id !== undefined) replies.set(id, reply);
      } catch {
        unexpected.push(line);
      }
    });
    let id = 0;
    const clientInfo = { name: 'toolroom-test', version: '1.0.0' };

    function send(message: Record<string, unknown>) {
      mcp.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', ...message })}\n`);
    }

    async function request(method: string, params = {}, revision = version) {
      const requestId = ++id;
      const metadata =
        version === current
          ? {
              _meta: {
                'io.modelcontextprotocol/protocolVersion': revision,
                'io.modelcontextprotocol/clientCapabilities': {},
                'io.modelcontextprotocol/clientInfo': clientInfo,
              },
            }
          : {};
      send({ id: requestId, method, params: { ...params, ...metadata } });
      await expect.poll(() => replies.has(requestId)).toBe(true);
      return replies.get(requestId);
    }

    try {
      if (version === legacy) {
        const init = await request('initialize', {
          protocolVersion: version,
          capabilities: {},
          clientInfo,
        });
        expect(init).toMatchObject({
          result: { serverInfo: { name: 'agent-toolroom' } },
        });
        send({ method: 'notifications/initialized' });
      } else {
        const rejected = await request('server/discover', {}, '2026-10-28');
        expect(rejected).toMatchObject({
          error: { code: -32022, data: { supported: [current] } },
        });
        const discovered = await request('server/discover');
        expect(discovered).toMatchObject({
          result: { supportedVersions: [current] },
        });
      }
      const listing = await request('tools/list');
      expect(listing).toMatchObject({
        result: {
          tools: [
            { name: 'toolroom_context', annotations: { readOnlyHint: true } },
            {
              name: 'toolroom_marketplace_search',
              annotations: { readOnlyHint: true },
            },
            {
              name: 'toolroom_weekly_skills',
              annotations: { readOnlyHint: true },
            },
          ],
        },
      });
      const context = await request('tools/call', {
        name: 'toolroom_context',
        arguments: {},
      });
      expect(JSON.stringify(context)).toContain('Настройки → ИИ-агенты');
      const query = 'vercel-react-best-practices';
      const search = async (arguments_: Record<string, unknown>) =>
        request('tools/call', {
          name: 'toolroom_marketplace_search',
          arguments: { query, ...arguments_ },
        });
      const local = await search({ kind: 'skill', limit: 1 });
      const expected = {
        result: {
          structuredContent: {
            state: 'ready',
            total: 1,
            failures: [],
            packages: [
              {
                name: query,
                source: 'toolroom',
                url: expect.stringMatching(
                  /^https:\/\/github\.com\/vercel-labs\/agent-skills\/blob\/[a-f0-9]{40}\//u,
                ),
              },
            ],
          },
        },
      };
      expect(local).toMatchObject(expected);
      await expect(search({ source: 'toolroom' })).resolves.toMatchObject(
        expected,
      );
      if (version === legacy) {
        const invalid = await request('tools/call', {
          name: 'toolroom_weekly_skills',
          arguments: { limit: 1000 },
        });
        expect(invalid).toMatchObject({ result: { isError: true } });
        const shortQuery = await request('tools/call', {
          name: 'toolroom_marketplace_search',
          arguments: { kind: 'mcp', query: 'ai' },
        });
        expect(shortQuery).toMatchObject({ result: { isError: true } });
        expect(JSON.stringify(shortQuery)).toContain(
          'at least three characters',
        );
        await expect(
          search({ kind: 'mcp', source: 'toolroom' }),
        ).resolves.toMatchObject({ result: { isError: true } });
      }
      const page = await desktop.firstWindow();
      await expect(page).toHaveURL('toolroom://app/');
      await desktop.close();
      desktopClosed = true;
      const seed = bundledSkillCatalogue;
      const source = seed?.repositories.find(
        ({ repository }) => repository === 'vercel-labs/agent-skills',
      );
      if (!seed || !source) throw new Error('Missing catalogue fixture source');
      const newName = 'mcp-auto-catalogue-fixture';
      const newSkill = {
        name: newName,
        description: 'Saved by the desktop.',
        path: `skills/${newName}/SKILL.md`,
        blob: 'a'.repeat(40),
      };
      await writeSkillCatalogueCache(cache, {
        nextCheck,
        snapshot: {
          ...seed,
          generatedAt: new Date(
            Date.parse(seed.generatedAt) + 1000,
          ).toISOString(),
          repositories: seed.repositories.map((repo) =>
            repo === source
              ? { ...source, skills: [...source.skills, newSkill] }
              : repo,
          ),
        },
      });
      const saved = await readFile(cache);
      await expect(
        search({ query: newName, kind: 'skill' }),
      ).resolves.toMatchObject({
        result: {
          structuredContent: {
            state: 'ready',
            total: 1,
            packages: [
              {
                name: newName,
                source: 'toolroom',
                url: `https://github.com/${source.repository}/blob/${source.commit}/${newSkill.path}`,
              },
            ],
          },
        },
      });
      expect(unexpected).toEqual([]);
      mcp.stdin.end();
      await expect(exited.promise).resolves.toBe(0);
      await expect
        .poll(async () =>
          (await readdir(home)).filter((name) =>
            name.startsWith('agent-toolroom-mcp-'),
          ),
        )
        .toEqual([]);
      expect(await readFile(cache)).toEqual(saved);
    } finally {
      if (mcp.exitCode === null && mcp.signalCode === null) mcp.kill('SIGTERM');
      if (!desktopClosed) await desktop.close();
    }
  });
}
