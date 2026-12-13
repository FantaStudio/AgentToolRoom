import {
  mkdir,
  readFile,
  realpath,
  rm,
  stat,
  symlink,
  utimes,
  writeFile,
} from 'node:fs/promises';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { _electron, expect, test as base } from '@playwright/test';
import type { ElectronApplication, Locator, Page } from '@playwright/test';
import type { ToolroomApi } from '../../src/contracts/app-info';
import { appUpdateChannels } from '../../src/contracts/app-update';
import type { AppUpdateSnapshot } from '../../src/contracts/app-update';
import { bundledSkillCatalogue } from '../../src/main/marketplace-catalogue';
import {
  readSkillCatalogueCache,
  skillCatalogueCacheFile,
  writeSkillCatalogueCache,
} from '../../src/main/marketplace-catalogue-cache';
import {
  clawHubFiles,
  clawHubManifest,
  clawHubRelease,
  clawHubZip,
} from '../fixtures/clawhub-release';

async function fixture(home: string, relative: string, text: string) {
  const file = path.join(home, relative);
  await mkdir(path.dirname(file), { recursive: true });
  await writeFile(file, text, 'utf8');
  return file;
}

function launchDesktop(home: string, profile: string) {
  return _electron.launch({
    args: ['.', `--user-data-dir=${profile}`],
    env: { HOME: home, USERPROFILE: home, TMPDIR: home, TEMP: home },
  });
}

function marketBlob(file: string, text: string) {
  const size = Buffer.byteLength(text);
  return {
    path: file,
    type: 'blob',
    mode: '100644',
    size,
    sha: createHash('sha1')
      .update(`blob ${String(size)}\0`)
      .update(text)
      .digest('hex'),
    text,
  };
}

async function mockMarketplace(desktop: ElectronApplication, log: string) {
  const skill =
    '---\nname: release-helper\ndescription: Writes release notes from local metadata.\n---\n\nWrite notes.';
  const other =
    '---\nname: test-guide\ndescription: Checks test summaries.\n---\n\nReview tests.';
  const agent =
    '---\nname: QA Companion\ndescription: Verifies feature acceptance.\ntarget: github-copilot\ntools: [read, search]\n---\n\nReview evidence.';
  const blobs = [
    marketBlob('skills/release-helper/SKILL.md', skill),
    marketBlob('skills/release-helper/example.md', 'Release checklist'),
    marketBlob('skills/test-guide/SKILL.md', other),
    marketBlob('agents/qa-companion.agent.md', agent),
    marketBlob(
      'categories/01-core-development/typescript-reviewer.md',
      '---\nname: typescript-reviewer\ndescription: Reviews TypeScript changes.\ntools: Read, Grep\n---\nReview changes.',
    ),
  ];
  await desktop.evaluate(
    ({ shell }, { blobs: files, log: opened }) => {
      const commit = 'c'.repeat(40);
      const treeHash = 'd'.repeat(40);
      shell.openExternal = async (url) => {
        await process
          .getBuiltinModule('node:fs/promises')
          .appendFile(opened, `${url}\n`);
      };
      function browseResponse({ hostname, pathname, searchParams }: URL) {
        if (hostname === 'skills.sh') {
          const query = searchParams.get('q') ?? '';
          if (query === 'offline')
            return Promise.resolve(new Response('', { status: 503 }));
          const known = [
            'release-helper',
            'infographic-studio',
            'typescript-development',
          ];
          return Promise.resolve(
            Response.json({
              skills: known
                .filter((name) => name.includes(query))
                .map((name) => ({
                  id: `fixture/release-tools/${name}`,
                  source: 'fixture/release-tools',
                  skillId: name,
                  name,
                })),
            }),
          );
        }
        if (hostname === 'registry.modelcontextprotocol.io') {
          const second = searchParams.get('cursor') === 'next-mcp';
          const server = {
            name: second
              ? 'com.example/remote-fixture'
              : 'com.example/remote-auth',
            title: second ? 'Remote Fixture' : 'Remote with auth',
            version: '1.2.0',
            description: second
              ? 'Queries SQL datasets.'
              : 'Reads public documents.',
            remotes: [
              {
                type: 'streamable-http',
                url: 'https://demo.example.test/mcp',
                ...(second
                  ? {}
                  : { headers: [{ name: 'Authorization', isRequired: true }] }),
              },
            ],
          };
          return Promise.resolve(
            Response.json({
              servers: [{ server }, { server }],
              metadata: { nextCursor: second ? null : 'next-mcp' },
            }),
          );
        }
        return supplementaryFeed(hostname, pathname);
      }
      function supplementaryFeed(hostname: string, pathname: string) {
        let payload: unknown;
        switch (hostname) {
          case 'api.mcp.github.com':
            payload = { servers: [], metadata: {} };
            break;
          case 'geminicli.com':
            payload = [];
            break;
          case 'skillsmp.com':
            payload = {
              success: true,
              data: { skills: [], pagination: { page: 1, hasNext: false } },
            };
            break;
          case 'clawhub.ai':
            payload = pathname.endsWith('/search')
              ? { results: [] }
              : { items: [], nextCursor: null };
            break;
          case 'raw.githubusercontent.com':
            if (!pathname.endsWith('/marketplace.json')) return null;
            payload = { plugins: manifestPlugins(pathname) };
            break;
          default:
            return null;
        }
        return Promise.resolve(Response.json(payload));
      }
      function manifestPlugins(pathname: string) {
        if (pathname.startsWith('/openai/'))
          return [
            {
              name: 'codex-fixture',
              source: { source: 'local', path: './plugins/codex-fixture' },
            },
          ];
        if (pathname.startsWith('/github/awesome-copilot/'))
          return [
            {
              name: 'copilot-fixture',
              description: 'A plugin bundle.',
              source: 'plugins/copilot-fixture',
            },
          ];
        return [];
      }
      globalThis.fetch = (target) => {
        if (!(target instanceof URL))
          return Promise.resolve(new Response('', { status: 400 }));
        const listed = browseResponse(target);
        if (listed) return listed;
        const { pathname } = target;
        if (pathname.endsWith('/contents/agents')) {
          return Promise.resolve(
            Response.json([
              { type: 'file', path: 'agents/qa-companion.agent.md' },
              ...Array.from({ length: 31 }, (_, index) => ({
                type: 'file',
                path: `agents/data-schema-${String(index).padStart(2, '0')}.agent.md`,
              })),
            ]),
          );
        }
        if (pathname.includes('/commits/')) {
          return Promise.resolve(
            Response.json({ sha: commit, commit: { tree: { sha: treeHash } } }),
          );
        }
        if (pathname.includes('/git/trees/')) {
          const tree = [
            {
              path: 'skills/release-helper',
              type: 'tree',
              sha: 'b'.repeat(40),
            },
            { path: 'skills/test-guide', type: 'tree', sha: 'a'.repeat(40) },
            ...files.map(({ path: file, type, mode, size, sha }) => ({
              path: file,
              type,
              mode,
              size,
              sha,
            })),
          ];
          return Promise.resolve(
            Response.json({ sha: treeHash, truncated: false, tree }),
          );
        }
        const blob = files.find(({ path: file }) =>
          pathname.endsWith(`/${commit}/${file}`),
        );
        return Promise.resolve(
          blob ? new Response(blob.text) : new Response('', { status: 404 }),
        );
      };
    },
    { blobs, log },
  );
  return { skill, agent };
}

const test = base.extend<{
  desktop: ElectronApplication;
  home: string;
  project: string;
}>({
  home: async ({}, use, testInfo) => {
    const home = testInfo.outputPath('home');
    await mkdir(home, { recursive: true });
    await fixture(
      home,
      '.agents/skills/schema-review/SKILL.md',
      '---\nname: schema-review\ndescription: Сверяет изменения API с JSON Schema.\n---\n',
    );
    const earlierDate = new Date('2024-02-06T09:00:00.000Z');
    await utimes(
      path.join(home, '.agents/skills/schema-review/SKILL.md'),
      earlierDate,
      earlierDate,
    );
    await fixture(
      home,
      '.agents/.skill-lock.json',
      JSON.stringify({
        version: 3,
        skills: {
          'schema-review': {
            sourceType: 'github',
            source: 'toolroom-fixture/design',
            skillPath: 'skills/schema-review/SKILL.md',
            skillFolderHash: 'a'.repeat(40),
            updatedAt: '2024-03-01T10:00:00.000Z',
            sourceUrl: 'https://example.test/?token=DESKTOP_SECRET_CANARY',
          },
        },
      }),
    );
    await fixture(
      home,
      '.codex/config.toml',
      [
        '[mcp_servers.browser]',
        'description = "Inspect browser tabs"',
        'enabled = false',
        '[mcp_servers.browser.env]',
        'TEST = "DESKTOP_SECRET_CANARY"',
      ].join('\n'),
    );
    await fixture(
      home,
      '.cursor/agents/verify.md',
      '---\nname: verify\ndescription: Проверяет тесты.\n---\n',
    );
    await fixture(
      home,
      '.cursor/mcp.json',
      '{"mcpServers":{"web":{"description":"Browser actions"}}}',
    );
    await fixture(
      home,
      '.copilot/agents/focus.agent.md',
      '---\nname: focus\ndescription: Проверяет клавиатурный фокус.\n---\n',
    );
    await fixture(
      home,
      '.copilot/mcp-config.json',
      '{"mcpServers":{"copilot-audit":{"description":"Audits Copilot configuration"}}}',
    );
    const editorPaths: Partial<Record<NodeJS.Platform, string>> = {
      darwin: 'Library/Application Support/Code/User',
      win32: 'AppData/Roaming/Code/User',
      linux: '.config/Code/User',
    };
    const editorHome = editorPaths[process.platform] ?? '.config/Code/User';
    await fixture(
      home,
      path.join(editorHome, 'mcp.json'),
      '{"servers":{"editor-bridge":{"description":"Reads editor context"}}}',
    );
    await mkdir(
      path.join(home, '.vscode/extensions/kilocode.kilo-code-7.8.18'),
      { recursive: true },
    );
    await mkdir(
      path.join(home, '.cursor/extensions/kilocode.kilo-code-7.8.27'),
      { recursive: true },
    );
    await fixture(
      home,
      '.config/kilo/kilo.jsonc',
      '{"mcp":{"local-kilo":{"enabled":true,"description":"Reads schemas"}}}',
    );
    await fixture(
      home,
      '.claude/skills/release-note/SKILL.md',
      '---\nname: release-note\ndescription: Writes release notes\n---\n',
    );
    await use(home);
  },
  project: async ({}, use, testInfo) => {
    const project = testInfo.outputPath('parcel');
    await fixture(
      project,
      '.github/agents/project-review.agent.md',
      '---\nname: project-review\ndescription: Checks the attached project\n---\n',
    );
    await use(project);
  },
  desktop: async ({ home }, use, testInfo) => {
    const profile = testInfo.outputPath('profile');
    await writeSkillCatalogueCache(skillCatalogueCacheFile(profile), {
      nextCheck: Date.now() + 86_400_000,
      snapshot: null,
    });
    const desktop = await launchDesktop(home, profile);
    const child = desktop.process();
    try {
      expect(await desktop.evaluate(({ app }) => app.getPath('userData'))).toBe(
        profile,
      );
      await use(desktop);
    } finally {
      if (child.exitCode === null && child.signalCode === null)
        await desktop.close();
    }
  },
});

function record(page: Page, name: string) {
  return page.locator('[data-slot="card"]').getByRole('button', {
    name: new RegExp(`^${name},`, 'u'),
  });
}

async function inspect(page: Page, name: string) {
  await record(page, name).press('Enter');
  const sheet = page.getByRole('dialog', { name, exact: true });
  await expect(sheet).toBeVisible();
  await expect(sheet.getByRole('heading', { name, exact: true })).toBeFocused();
  return sheet;
}

async function closeInspection(page: Page, name: string) {
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toBeHidden();
  await expect(record(page, name)).toBeFocused();
}

async function chooseEditor(page: Page, name: string) {
  await page.getByRole('button', { name: /^Редактор:/u }).click();
  await page.getByRole('menuitemradio', { name, exact: true }).click();
  await expect(
    page.getByRole('button', { name: `Редактор: ${name}` }),
  ).toBeVisible();
}

function guide(page: Page) {
  return page.getByRole('dialog', { name: 'Первые шаги', exact: true });
}

function evidenceTime(sheet: ReturnType<Page['getByRole']>, label: string) {
  return sheet
    .getByText(label, { exact: true })
    .locator('xpath=following-sibling::dd')
    .locator('time');
}

async function marketSearch(page: Page, query: string) {
  const search = page.getByRole('textbox', { name: 'Поиск в маркетплейсе' });
  await search.fill(query);
  await search.press('Enter');
}

async function chooseMarketSource(page: Page, name: string) {
  await page.getByRole('button', { name: /^Источник:/u }).click();
  await page.getByRole('menuitemradio', { name, exact: true }).click();
  await expect(
    page.getByRole('button', { name: `Источник: ${name}` }),
  ).toBeVisible();
}

async function chooseFieldOption(field: Locator, label: string) {
  await field.click();
  await field.page().getByRole('option', { name: label, exact: true }).click();
  await expect(field).toHaveText(label);
}

async function expectFieldOptions(field: Locator, count: number) {
  const page = field.page();
  await field.click();
  await expect(page.getByRole('listbox').getByRole('option')).toHaveCount(
    count,
  );
  await page.keyboard.press('Escape');
  await expect(field).toBeFocused();
}

async function expectAlignedSelect(field: Locator) {
  await expect(field).toHaveAttribute('data-slot', 'select-trigger');
  await expect(field).toHaveCSS('min-height', '36px');
  const icon = await field.evaluate((element) => {
    const arrow = element.querySelector('svg');
    if (!(arrow instanceof SVGSVGElement)) return null;
    const fieldBox = element.getBoundingClientRect();
    const iconBox = arrow.getBoundingClientRect();
    const drawn = arrow.getBBox();
    const view = arrow.viewBox.baseVal;
    return {
      inset: fieldBox.right - iconBox.right,
      artworkFits:
        drawn.x >= view.x + 1 &&
        drawn.y >= view.y + 1 &&
        drawn.x + drawn.width <= view.x + view.width - 1 &&
        drawn.y + drawn.height <= view.y + view.height - 1,
    };
  });
  expect(icon?.inset).toBeGreaterThanOrEqual(10);
  expect(icon?.artworkFits).toBe(true);
}

async function expectInsideWindow(layer: Locator) {
  expect(
    await layer.evaluate((element) => {
      const { left, right, top, bottom } = element.getBoundingClientRect();
      return (
        left >= 0 && right <= innerWidth && top >= 0 && bottom <= innerHeight
      );
    }),
  ).toBe(true);
}

async function confirmMarketInstall(panel: ReturnType<Page['getByRole']>) {
  await panel.getByRole('button', { name: 'Подтвердить установку' }).click();
  await expect(panel.getByText('Установлено', { exact: true })).toBeVisible();
}

async function skipGuide(page: Page) {
  await guide(page)
    .getByRole('button', { name: 'Скрыть', exact: true })
    .click();
  await expect(guide(page)).toBeHidden();
}

test('installs marketplace packages into confirmed providers and keeps library context after restart', async ({
  desktop,
  home,
  project,
}, testInfo) => {
  test.setTimeout(90_000);
  const page = await desktop.firstWindow();
  await skipGuide(page);
  await desktop.evaluate(({ BrowserWindow }) => {
    BrowserWindow.getAllWindows().at(0)?.setSize(1040, 720);
  });
  const opened = testInfo.outputPath('marketplace-opened.txt');
  const { skill, agent } = await mockMarketplace(desktop, opened);
  const sameName =
    '{"mcpServers":{"web":{},"remote-fixture":{"url":"https://old.example.test/mcp"}}}';
  await fixture(home, '.cursor/mcp.json', sameName);
  await desktop.evaluate(({ dialog }, selected) => {
    dialog.showOpenDialog = () =>
      Promise.resolve({ canceled: false, filePaths: [selected] });
  }, project);
  const librarySearch = page.getByRole('textbox', {
    name: 'Поиск по имени, описанию или пути',
  });
  await librarySearch.fill('schema-review');
  const nav = page.getByRole('tablist', { name: 'Разделы приложения' });
  const library = nav.getByRole('tab', { name: 'Библиотека' });
  const market = nav.getByRole('tab', { name: 'Маркетплейс' });
  await library.press('ArrowRight');
  await expect(market).toBeFocused();
  await expect(librarySearch).toBeHidden();
  await page.getByRole('tab', { name: 'Скиллы', exact: true }).click();
  await marketSearch(page, 'release');
  const skillTrigger = page.getByRole('button', {
    name: 'Установить release-helper',
  });
  await skillTrigger.press('Enter');
  const panel = page.getByRole('complementary');
  await expect(
    panel.getByRole('link', { name: 'fixture/release-tools' }),
  ).toBeVisible();
  await chooseFieldOption(panel.getByLabel('Провайдер'), 'Cursor');
  await panel.getByRole('button', { name: 'Предпросмотр установки' }).click();
  await expect(
    panel.getByText('~/.cursor/skills/release-helper/SKILL.md'),
  ).toBeVisible();
  await expect(
    panel.getByText('~/.agents/skills/release-helper/SKILL.md'),
  ).toBeVisible();
  await expect(panel.getByText('example.md', { exact: true })).toBeVisible();
  await expect(
    panel.getByText('Writes release notes from local metadata.'),
  ).toBeVisible();
  await expect(
    panel.getByText(/^Сохраним предыдущую версию файла/u),
  ).toBeVisible();
  await page.screenshot({
    path: testInfo.outputPath('marketplace-preview.png'),
    animations: 'disabled',
  });
  await desktop.evaluate(({ BrowserWindow }) => {
    BrowserWindow.getAllWindows().at(0)?.setSize(400, 720);
  });
  await expect
    .poll(() => page.evaluate(() => document.documentElement.clientWidth))
    .toBe(400);
  await expect(market).toBeInViewport({ ratio: 1 });
  await expect(library).toBeInViewport({ ratio: 1 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    400,
  );
  await panel
    .getByRole('button', { name: 'Подтвердить установку' })
    .scrollIntoViewIfNeeded();
  await expect(
    panel.getByRole('button', { name: 'Подтвердить установку' }),
  ).toBeInViewport();
  await page.screenshot({
    path: testInfo.outputPath('marketplace-narrow.png'),
    animations: 'disabled',
  });
  await desktop.evaluate(({ BrowserWindow }) => {
    BrowserWindow.getAllWindows().at(0)?.setSize(1040, 720);
  });
  await panel.getByRole('button', { name: 'Отмена' }).click();
  await expect(
    panel.getByRole('button', { name: 'Предпросмотр установки' }),
  ).toBeFocused();
  const skillPath = path.join(home, '.agents/skills/release-helper/SKILL.md');
  await expect(stat(skillPath)).rejects.toMatchObject({ code: 'ENOENT' });
  await panel.getByRole('button', { name: 'Предпросмотр установки' }).click();
  await confirmMarketInstall(panel);
  await expect(
    panel.getByText('Сохранённая версия', { exact: true }),
  ).toBeVisible();
  expect(await readFile(skillPath, 'utf8')).toBe(skill);
  expect(
    await readFile(
      path.join(home, '.cursor/skills/release-helper/example.md'),
      'utf8',
    ),
  ).toBe('Release checklist');
  expect(
    await readFile(path.join(home, '.agents/.skill-lock.json'), 'utf8'),
  ).toContain('schema-review');
  await panel.getByRole('button', { name: 'В библиотеку' }).click();
  await expect(librarySearch).toHaveValue('schema-review');
  await expect(record(page, 'release-helper')).toHaveCount(0);
  await librarySearch.clear();
  await expect(record(page, 'release-helper').first()).toBeVisible();
  const origins = await page.evaluate(async () => {
    const api = (window as Window & { toolroom?: ToolroomApi }).toolroom;
    return (await api?.getCatalogue())?.entries.filter(
      ({ name }) => name === 'release-helper',
    );
  });
  expect(
    origins?.find(({ sourcePath }) => sourcePath.includes('.cursor/skills/'))
      ?.installation,
  ).toMatchObject({ provider: 'cursor', origin: 'fixture/release-tools' });
  await market.click();
  await panel.getByRole('button', { name: 'Закрыть' }).click();
  await expect(skillTrigger).toBeFocused();
  await chooseMarketSource(page, 'skills.sh');
  await marketSearch(page, 'offline');
  await expect(page.getByRole('alert')).toContainText(
    'Каталог временно недоступен',
  );
  await page.getByRole('button', { name: 'Добавить по ссылке' }).click();
  const importer = page.getByRole('dialog', { name: 'Добавить по ссылке' });
  const input = importer.getByLabel('Публичная ссылка GitHub');
  await expect(input).toBeFocused();
  for (const invalid of [
    'https://github.com/fixture/release-tools?',
    'blob:https://github.com/fixture/release-tools',
  ]) {
    await input.fill(invalid);
    await importer.getByRole('button', { name: 'Найти пакет' }).click();
    await expect(importer.getByRole('alert')).toContainText(
      'Укажите публичный репозиторий GitHub',
    );
    await expect(input).toBeFocused();
  }
  await input.fill('https://github.com/fixture/release-tools');
  await importer.getByRole('button', { name: 'Найти пакет' }).click();
  const packageChoice = importer.getByLabel('Пакет в репозитории');
  await expectFieldOptions(packageChoice, 2);
  await chooseFieldOption(
    packageChoice,
    'test-guide (skills/test-guide/SKILL.md)',
  );
  await chooseFieldOption(importer.getByLabel('Провайдер'), 'Codex');
  await expectFieldOptions(importer.getByLabel('Куда установить'), 1);
  await importer
    .getByRole('button', { name: 'Подключить папку проекта' })
    .click();
  await expect(importer.getByLabel('Провайдер')).toHaveText('Codex');
  await expectFieldOptions(importer.getByLabel('Куда установить'), 2);
  await expect(
    importer.getByRole('heading', { name: 'test-guide', exact: true }),
  ).toHaveCount(1);
  await chooseFieldOption(importer.getByLabel('Куда установить'), project);
  await importer
    .getByRole('button', { name: 'Предпросмотр установки' })
    .click();
  await expect(importer.getByRole('button', { name: 'Отмена' })).toBeVisible();
  const imported = path.join(project, '.agents/skills/test-guide/SKILL.md');
  await importer.getByRole('button', { name: 'Отмена' }).click();
  await expect(stat(imported)).rejects.toMatchObject({ code: 'ENOENT' });
  await importer
    .getByRole('button', { name: 'Предпросмотр установки' })
    .click();
  await confirmMarketInstall(importer);
  await expect(
    readFile(path.join(project, '.agents/skills/release-helper/SKILL.md')),
  ).rejects.toMatchObject({ code: 'ENOENT' });
  expect(await readFile(imported, 'utf8')).toContain('test-guide');
  await importer
    .getByRole('button', { name: 'В библиотеку', exact: true })
    .click();
  await expect(importer).toBeHidden();
  await expect(library).toBeFocused();
  await market.click();

  await page.getByRole('tab', { name: 'MCP', exact: true }).click();
  await marketSearch(page, 'remote');
  await page
    .getByRole('button', { name: 'Подробнее о Remote with auth' })
    .click();
  await expect(panel.getByText(/нужна ручная настройка/u)).toBeVisible();
  await expect(panel.getByLabel('Провайдер')).toHaveCount(0);
  await page.getByRole('button', { name: 'Показать ещё' }).click();
  await page.getByRole('button', { name: 'Установить Remote Fixture' }).click();
  await expect(panel.getByText('https://demo.example.test/mcp')).toBeVisible();
  await chooseFieldOption(panel.getByLabel('Провайдер'), 'Cursor');
  await panel.getByRole('button', { name: 'Предпросмотр установки' }).click();
  await expect(panel.getByRole('alert')).toContainText('уже есть запись');
  expect(await readFile(path.join(home, '.cursor/mcp.json'), 'utf8')).toBe(
    sameName,
  );
  await chooseFieldOption(panel.getByLabel('Провайдер'), 'Codex');
  await panel.getByRole('button', { name: 'Предпросмотр установки' }).click();
  await confirmMarketInstall(panel);
  await expect(
    panel.getByText(/^~\/\.codex\/\.toolroom-market-/u),
  ).toBeVisible();
  const config = await readFile(path.join(home, '.codex/config.toml'), 'utf8');
  expect(config).toContain('[mcp_servers.browser.env]');
  expect(config).toContain('[mcp_servers.remote-fixture]');
  expect(config).toContain('url = "https://demo.example.test/mcp"');
  await panel.getByRole('button', { name: 'Закрыть' }).click();

  await page.getByRole('tab', { name: 'Агенты', exact: true }).click();
  await marketSearch(page, 'qa');
  await page.getByRole('button', { name: 'Установить qa-companion' }).click();
  await expect(
    panel.getByText('Copilot .agent.md', { exact: true }),
  ).toBeVisible();
  await expect(
    panel.getByText('GitHub Copilot', { exact: true }),
  ).toBeVisible();
  await expect(panel.getByText('read, search', { exact: true })).toBeVisible();
  await expect(panel.getByLabel('Провайдер')).toHaveText('VS Code / Copilot');
  await expectFieldOptions(panel.getByLabel('Провайдер'), 1);
  await chooseFieldOption(panel.getByLabel('Куда установить'), project);
  await panel.getByRole('button', { name: 'Предпросмотр установки' }).click();
  await confirmMarketInstall(panel);
  expect(
    await readFile(
      path.join(project, '.github/agents/qa-companion.agent.md'),
      'utf8',
    ),
  ).toBe(agent);
  await panel.getByRole('button', { name: 'Закрыть' }).click();

  await page.getByRole('tab', { name: 'Плагины', exact: true }).click();
  await marketSearch(page, '');
  await page.getByRole('button', { name: 'Подробнее о codex-fixture' }).click();
  await expect(
    panel.getByRole('button', { name: 'Инструкция Codex' }),
  ).toBeVisible();
  await page
    .getByRole('button', { name: 'Подробнее о copilot-fixture' })
    .click();
  await panel.getByRole('button', { name: 'Установить в VS Code' }).click();
  await expect
    .poll(() => readFile(opened, 'utf8').catch(() => ''))
    .toContain(
      'vscode://chat-plugin/install?source=github%2Fawesome-copilot&plugin=copilot-fixture',
    );
  await desktop.close();
  const reopened = await launchDesktop(home, testInfo.outputPath('profile'));
  try {
    const library = await reopened.firstWindow();
    const restored = await inspect(library, 'QA Companion');
    await expect(
      restored.getByRole('link', { name: 'github/awesome-copilot' }),
    ).toBeVisible();
    const entries = await library.evaluate(async () => {
      const api = (window as Window & { toolroom?: ToolroomApi }).toolroom;
      return (await api?.getCatalogue())?.entries.filter(
        ({ name }) => name === 'remote-fixture',
      );
    });
    expect(entries).toHaveLength(2);
    expect(
      entries?.find(({ sourcePath }) => sourcePath === '~/.codex/config.toml')
        ?.installation?.version,
    ).toBe('1.2.0');
    expect(
      entries?.find(({ sourcePath }) => sourcePath === '~/.cursor/mcp.json')
        ?.installation,
    ).toBeUndefined();
  } finally {
    await reopened.close();
  }
});

test('shares catalogue controls and combines marketplace search, categories and counts', async ({
  desktop,
}, testInfo) => {
  await mockMarketplace(desktop, testInfo.outputPath('market-source.txt'));
  const page = await desktop.firstWindow();
  await skipGuide(page);
  await desktop.evaluate(({ BrowserWindow }) => {
    BrowserWindow.getAllWindows().at(0)?.setSize(1040, 720);
  });
  const library = page.getByRole('tab', { name: 'Библиотека' });
  const market = page.getByRole('tab', { name: 'Маркетплейс' });
  const librarySearch = page.getByRole('textbox', {
    name: 'Поиск по имени, описанию или пути',
  });
  const search = page.getByRole('textbox', { name: 'Поиск в маркетплейсе' });
  const libraryBounds = await librarySearch.boundingBox();
  await market.click();
  const marketBounds = await search.boundingBox();
  expect(marketBounds).toMatchObject({
    x: libraryBounds?.x,
    y: libraryBounds?.y,
    height: libraryBounds?.height,
  });
  await page.keyboard.press('Control+f');
  await expect(search).toBeFocused();
  const types = page.getByRole('tablist', { name: 'Тип пакета' });
  const category = page.getByRole('button', { name: /^Категория:/u });
  const results = page.getByRole('region', { name: 'Результаты поиска' });
  const count = results.getByRole('status').first();
  async function chooseCategory(name: string) {
    await category.click();
    await page.getByRole('menuitemradio', { name, exact: true }).click();
  }

  await types.getByRole('tab', { name: 'Скиллы', exact: true }).click();
  await chooseMarketSource(page, 'skills.sh');
  await chooseCategory('Инфографика и дизайн');
  await expect(count).toHaveText('Загружено 1 пакет');
  const design = results.getByText('Инфографика и дизайн', { exact: true });
  await expect(design).toBeVisible();
  const designIcon = design.locator('svg[aria-hidden="true"]');
  const ink = await designIcon.evaluate((icon) => {
    if (!(icon instanceof SVGSVGElement)) return null;
    const view = icon.viewBox.baseVal;
    const art = icon.getBBox();
    return {
      width: icon.getBoundingClientRect().width,
      color: getComputedStyle(icon).color,
      fits:
        art.x >= view.x + 1 &&
        art.y >= view.y + 1 &&
        art.x + art.width <= view.x + view.width - 1 &&
        art.y + art.height <= view.y + view.height - 1,
    };
  });
  expect(ink).toMatchObject({ width: 13, fits: true });
  await category.click();
  const designOption = page.getByRole('menuitemradio', {
    name: 'Инфографика и дизайн',
    exact: true,
  });
  await expect(designOption.locator('svg[data-category="design"]')).toHaveCSS(
    'color',
    ink?.color ?? '',
  );
  await page.keyboard.press('Escape');
  await expect(category).toBeFocused();
  await expect(
    results.getByRole('heading', { name: 'infographic-studio' }),
  ).toBeVisible();
  await search.fill('typescript');
  await expect(
    results.getByText('По этим условиям ничего не найдено.'),
  ).toBeVisible();
  await expect(count).toHaveText('Загружено 0 пакетов');
  await chooseCategory('Программирование');
  await expect(
    results.getByRole('heading', { name: 'typescript-development' }),
  ).toBeVisible();
  await expect(results.getByText('Программирование')).toBeVisible();

  await marketSearch(page, 'remote');
  await types.getByRole('tab', { name: 'MCP', exact: true }).click();
  await chooseCategory('Работа с данными');
  await expect(
    results.getByText('В загруженных страницах нет пакетов этой категории.'),
  ).toBeVisible();
  await desktop.evaluate(() => {
    const upstream = globalThis.fetch;
    let firstPageRequest = true;
    const release = new Promise<void>((resolve) => {
      process.once('toolroom-stale-category-page', resolve);
    });
    globalThis.fetch = async (input, init) => {
      if (
        firstPageRequest &&
        input instanceof URL &&
        input.hostname === 'registry.modelcontextprotocol.io' &&
        input.searchParams.has('cursor')
      ) {
        firstPageRequest = false;
        await release;
        return Response.json({
          servers: [
            {
              server: {
                name: 'example/old-result',
                title: 'Old SQL result',
                description: 'Data',
                version: '1.0',
              },
            },
          ],
          metadata: { nextCursor: null },
        });
      }
      return upstream(input, init);
    };
  });
  const pagination = results.getByRole('button', { name: 'Показать ещё' });
  await pagination.click();
  await expect(
    results.getByRole('button', { name: 'Загружаем…' }),
  ).toBeDisabled();
  await chooseCategory('Программирование');
  await chooseCategory('Работа с данными');
  await expect(pagination).toBeEnabled();
  await desktop.evaluate(() => {
    const events: NodeJS.EventEmitter = process;
    events.emit('toolroom-stale-category-page');
  });
  await pagination.click();
  await expect(count).toHaveText('Загружено 1 пакет');
  await expect(results.getByText('Работа с данными')).toBeVisible();
  await expect(
    results.getByRole('heading', { name: 'Remote Fixture' }),
  ).toBeVisible();
  await expect(
    results.getByRole('heading', { name: 'Remote Fixture' }),
  ).toHaveCount(1);
  await expect(
    results.getByRole('heading', { name: 'Old SQL result' }),
  ).toHaveCount(0);

  await marketSearch(page, 'data');
  await types.getByRole('tab', { name: 'Агенты', exact: true }).click();
  await expect(count).toHaveText('Показано 30 из 31 пакета');
  await page.evaluate(async () => {
    const api = (window as Window & { toolroom?: ToolroomApi }).toolroom;
    await api?.browseMarketplace({
      kind: 'agent',
      category: 'data',
      source: 'all',
      query: 'data',
      cursor: null,
    });
  });
  await results.getByRole('button', { name: 'Показать ещё' }).click();
  await expect(count).toHaveText('Показано 30 из 31 пакета');
  await results.getByRole('button', { name: 'Обновить результаты' }).click();
  await expect(count).toHaveText('Показано 30 из 31 пакета');
  await results.getByRole('button', { name: 'Показать ещё' }).click();
  await expect(count).toHaveText('Найдено 31 пакет');
  await expect(
    results.getByRole('heading', { name: /^data-schema-/u }),
  ).toHaveCount(31);

  await types.getByRole('tab', { name: 'Все', exact: true }).click();
  await chooseCategory('Все категории');
  await marketSearch(page, 'offline');
  await expect(results.getByText('Часть каталогов недоступна.')).toBeVisible();
  await desktop.evaluate(({ BrowserWindow }) => {
    BrowserWindow.getAllWindows().at(0)?.setSize(400, 560);
  });
  await expect.poll(() => page.evaluate(() => innerWidth)).toBe(400);
  for (const control of [
    market,
    library,
    category,
    search,
    page.getByRole('button', { name: 'Добавить по ссылке' }),
  ]) {
    await expect(control).toBeInViewport({ ratio: 1 });
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    400,
  );
  await page.screenshot({
    path: testInfo.outputPath('marketplace-shared-controls.png'),
    animations: 'disabled',
  });
});

test('filters public marketplace sources and opens source-specific install options', async ({
  desktop,
}, testInfo) => {
  const opened = testInfo.outputPath('marketplace-source-links.txt');
  await mockMarketplace(desktop, opened);
  await desktop.evaluate(() => {
    const previous = globalThis.fetch;
    const feeds = [
      ['/anthropics/claude-plugins-official/', 'claude-fixture'],
      ['/anthropics/claude-plugins-community/', 'community-fixture'],
      ['/anthropics/knowledge-work-plugins/', 'knowledge-fixture'],
      ['/cursor/plugins/', 'cursor-fixture'],
    ] as const;
    globalThis.fetch = async (input, init) => {
      if (!(input instanceof URL)) return previous(input, init);
      const { hostname, pathname } = input;
      const manifest = feeds.find(([prefix]) => pathname.startsWith(prefix));
      if (hostname === 'raw.githubusercontent.com' && manifest)
        return Response.json({
          plugins: [{ name: manifest[1], source: './fixtures' }],
        });
      if (
        hostname === 'raw.githubusercontent.com' &&
        pathname.startsWith('/anthropics/skills/') &&
        pathname.endsWith('marketplace.json')
      )
        return Response.json({
          plugins: [{ skills: ['./skills/test-guide'] }],
        });
      if (hostname === 'geminicli.com')
        return Response.json([
          {
            fullName: 'fixture/gemini-extension',
            extensionName: 'Gemini fixture',
            url: 'https://github.com/fixture/gemini-extension',
          },
        ]);
      if (hostname === 'skillsmp.com')
        return Response.json({
          success: true,
          data: {
            skills: [
              {
                id: 'release-helper',
                name: 'release-helper',
                author: 'fixture',
                githubUrl:
                  'https://github.com/fixture/release-tools/tree/main/skills/release-helper',
              },
            ],
            pagination: { page: 1, hasNext: false },
          },
        });
      if (hostname === 'clawhub.ai')
        return Response.json({
          items: [
            {
              ownerHandle: 'fixture',
              slug: 'toolkit',
              displayName: 'Claw fixture',
              latestVersion: null,
            },
          ],
          nextCursor: null,
        });
      if (hostname === 'api.mcp.github.com')
        return Response.json({
          servers: [
            {
              server: {
                name: 'com.fixture/remote',
                title: 'GitHub remote',
                description: 'SQL query tools',
                version: '1.0',
                remotes: [
                  {
                    type: 'streamable-http',
                    url: 'https://demo.example.test/mcp',
                  },
                ],
              },
            },
            {
              server: {
                name: 'com.fixture/manual',
                title: 'GitHub manual',
                description: 'SQL query tools requiring authentication',
                version: '1.0',
              },
            },
          ],
          metadata: {},
        });
      return previous(input, init);
    };
  });
  const page = await desktop.firstWindow();
  await skipGuide(page);
  await page.getByRole('tab', { name: 'Маркетплейс' }).click();
  const types = page.getByRole('tablist', { name: 'Тип пакета' });
  const results = page.getByRole('region', { name: 'Результаты поиска' });
  const panel = page.getByRole('complementary');
  const plugin = types.getByRole('tab', { name: 'Плагины', exact: true });
  await plugin.click();
  await chooseMarketSource(page, 'Claude Code');
  await expect(results.getByText('Claude Code', { exact: true })).toBeVisible();
  await results
    .getByRole('button', { name: 'Подробнее о claude-fixture' })
    .click();
  await panel.getByRole('button', { name: 'Инструкция Claude Code' }).click();
  await expect
    .poll(() => readFile(opened, 'utf8'))
    .toContain(
      'https://code.claude.com/docs/en/plugins/anthropic-marketplaces',
    );
  await panel.getByRole('button', { name: 'Закрыть', exact: true }).click();
  for (const [source, name] of [
    ['Claude Community', 'community-fixture'],
    ['Claude Knowledge Work', 'knowledge-fixture'],
    ['Cursor Plugins', 'cursor-fixture'],
    ['Gemini CLI', 'Gemini fixture'],
  ]) {
    if (!source || !name) throw new Error('Source fixture is incomplete');
    await chooseMarketSource(page, source);
    await expect(
      results.getByRole('heading').filter({ hasText: name }),
    ).toHaveText(name);
    await expect(
      results.getByRole('heading', { name: 'claude-fixture' }),
    ).toHaveCount(0);
  }

  await types.getByRole('tab', { name: 'Агенты', exact: true }).click();
  await expect(
    page.getByRole('button', { name: 'Источник: Все источники' }),
  ).toBeVisible();
  await chooseMarketSource(page, 'VoltAgent');
  await results
    .getByRole('button', { name: 'Установить typescript-reviewer' })
    .click();
  await expect(panel.getByLabel('Провайдер')).toHaveText('Claude Code');
  await expect(panel.getByText('Read, Grep', { exact: true })).toBeVisible();
  await panel.getByRole('button', { name: 'Закрыть', exact: true }).click();

  await types.getByRole('tab', { name: 'Скиллы', exact: true }).click();
  await chooseMarketSource(page, 'Anthropic Skills');
  await results.getByRole('button', { name: 'Установить test-guide' }).click();
  await expect(
    panel.getByRole('link', { name: 'anthropics/skills', exact: true }),
  ).toBeVisible();
  await panel.getByRole('button', { name: 'Закрыть', exact: true }).click();
  await chooseMarketSource(page, 'SkillsMP');
  await results
    .getByRole('button', { name: 'Установить release-helper' })
    .click();
  await expect(
    panel.getByRole('link', { name: 'fixture/release-tools', exact: true }),
  ).toBeVisible();
  await panel.getByRole('button', { name: 'Закрыть', exact: true }).click();
  await chooseMarketSource(page, 'ClawHub');
  await results
    .getByRole('button', { name: 'Подробнее о Claw fixture' })
    .click();
  await panel
    .getByRole('link', { name: 'fixture в ClawHub', exact: true })
    .click();
  await expect
    .poll(() => readFile(opened, 'utf8'))
    .toContain('https://clawhub.ai/fixture/skills/toolkit');
  await panel.getByRole('button', { name: 'Закрыть', exact: true }).click();

  await types.getByRole('tab', { name: 'MCP', exact: true }).click();
  await chooseMarketSource(page, 'GitHub MCP Registry');
  await results
    .getByRole('button', { name: 'Установить GitHub remote' })
    .click();
  await expect(panel.getByText('https://demo.example.test/mcp')).toBeVisible();
  await results
    .getByRole('button', { name: 'Подробнее о GitHub manual' })
    .click();
  await expect(panel.getByText(/нужна ручная настройка/u)).toBeVisible();
});

test('searches and pages the bundled skill catalogue with external feeds offline', async ({
  desktop,
}, testInfo) => {
  type Traffic = { hosts: string[]; opened: string[] };
  await desktop.evaluate(({ BrowserWindow, shell }) => {
    const traffic: Traffic = { hosts: [], opened: [] };
    const runtime: NodeJS.EventEmitter = process;
    runtime.on(
      'read-catalogue-traffic',
      (consume: (value: Traffic) => void) => {
        consume(traffic);
      },
    );
    globalThis.fetch = (input) => {
      const { hostname } = new URL(
        input instanceof Request ? input.url : input.toString(),
      );
      traffic.hosts.push(hostname);
      return Promise.resolve(
        new Response(null, { status: hostname === 'skillsmp.com' ? 429 : 503 }),
      );
    };
    shell.openExternal = (url) => {
      traffic.opened.push(url);
      return Promise.resolve();
    };
    BrowserWindow.getAllWindows().at(0)?.setSize(400, 560);
  });
  const readTraffic = async () =>
    desktop.evaluate(() => {
      const runtime: NodeJS.EventEmitter = process;
      const readings: Traffic[] = [];
      runtime.emit('read-catalogue-traffic', (value: Traffic) => {
        readings.push(value);
      });
      const [traffic] = readings;
      if (!traffic) throw new Error('The catalogue network probe is missing');
      return traffic;
    });
  const page = await desktop.firstWindow();
  await skipGuide(page);
  await page.getByRole('tab', { name: 'Маркетплейс' }).click();
  const results = page.getByRole('region', { name: 'Результаты поиска' });
  await expect(results.getByText('Часть каталогов недоступна.')).toBeVisible();
  const before = await readTraffic();
  expect(before.hosts).not.toContain('skillsmp.com');
  const source = page.getByRole('button', {
    name: 'Источник: Основные источники',
  });
  await source.press('Enter');
  await page
    .getByRole('menuitemradio', { name: 'Каталог Toolroom' })
    .press('Enter');
  const count = results.getByRole('status').first();
  await expect(count).toHaveText(/^Показано 30 из \d+ пакет(?:а|ов)$/u);
  await results.getByRole('button', { name: 'Показать ещё' }).click();
  await expect(count).toHaveText(/^Показано 60 из \d+ пакет(?:а|ов)$/u);
  await marketSearch(page, 'Next.js performance optimization guidelines');
  const skill = results.getByRole('button', {
    name: 'vercel-react-best-practices, vercel-labs/agent-skills',
    exact: true,
  });
  await expect(skill).toBeVisible();
  await page.getByRole('button', { name: /^Категория:/u }).click();
  await page
    .getByRole('menuitemradio', { name: 'Программирование', exact: true })
    .click();
  await expect(count).toHaveText('Найдено 1 пакет');
  await expect(skill).toBeVisible();
  expect((await readTraffic()).hosts).toEqual(before.hosts);
  await page.screenshot({
    path: testInfo.outputPath('toolroom-offline-narrow.png'),
  });

  await skill.press('Enter');
  const inspector = page.getByRole('complementary', {
    name: 'Сведения о пакете',
  });
  await inspector
    .getByRole('link', { name: 'vercel-labs/agent-skills' })
    .click();
  await expect
    .poll(async () => (await readTraffic()).opened)
    .toEqual([
      expect.stringMatching(
        /^https:\/\/github\.com\/vercel-labs\/agent-skills\/blob\/[a-f0-9]{40}\/skills\/react-best-practices\/SKILL\.md$/u,
      ),
    ]);
  await inspector.getByRole('button', { name: 'Закрыть', exact: true }).click();
  await expect(skill).toBeFocused();
  await chooseMarketSource(page, 'SkillsMP');
  await expect(
    results.getByText('Каталог ограничил число запросов.'),
  ).toBeVisible();
  expect((await readTraffic()).hosts).toContain('skillsmp.com');
});

test('automatically refreshes the installed catalogue and keeps open pages on their original snapshot', async ({
  home,
}, testInfo) => {
  const seed = bundledSkillCatalogue;
  const author = seed?.repositories.find(
    ({ repository }) => repository === 'vercel-labs/agent-skills',
  );
  if (!seed || !author) throw new Error('Missing catalogue fixture source');
  const name = 'auto-refreshed-local-fixture';
  const added = marketBlob(
    `skills/${name}/SKILL.md`,
    `---\nname: ${name}\ndescription: Published after installation.\n---\n`,
  );
  const commit = 'f'.repeat(40);
  const repositories = seed.repositories.map((repo) => ({
    repository: repo.repository,
    commit: repo === author ? commit : repo.commit,
    stars: repo.repositoryStars ?? 0,
    tree: repo.skills.map((skill) => ({
      path: skill.path,
      sha: skill.blob,
      type: 'blob',
      mode: '100644',
      size: 64,
    })),
  }));
  const profile = testInfo.outputPath('auto-catalogue-profile');
  const cache = skillCatalogueCacheFile(profile);
  const application = await launchDesktop(home, profile);
  const releaseRefresh = () =>
    application.evaluate(() => {
      const runtime: NodeJS.EventEmitter = process;
      runtime.emit('release-catalogue-fixture');
    });
  try {
    await application.evaluate(
      (_, data) => {
        const resume = Promise.withResolvers<boolean>();
        const runtime: NodeJS.EventEmitter = process;
        runtime.once('release-catalogue-fixture', () => {
          resume.resolve(true);
        });
        const treeHash = 'e'.repeat(40);
        globalThis.fetch = (input) => {
          if (!(input instanceof URL))
            return Promise.resolve(new Response(null, { status: 503 }));
          const repo = data.repositories.find(
            ({ repository }) =>
              input.pathname === `/repos/${repository}` ||
              input.pathname.startsWith(`/repos/${repository}/`),
          );
          if (repo && input.hostname === 'api.github.com') {
            if (input.pathname.endsWith('/commits/HEAD'))
              return resume.promise.then(() =>
                Response.json({
                  sha: repo.commit,
                  commit: { tree: { sha: treeHash } },
                }),
              );
            if (input.pathname.includes('/git/trees/')) {
              const entries =
                repo.repository === data.author
                  ? [...repo.tree, data.added]
                  : repo.tree;
              return Promise.resolve(
                Response.json({
                  sha: treeHash,
                  truncated: false,
                  tree: entries,
                }),
              );
            }
            return Promise.resolve(
              Response.json({ stargazers_count: repo.stars }),
            );
          }
          if (
            input.hostname === 'raw.githubusercontent.com' &&
            input.pathname.endsWith(`/${data.added.path}`)
          )
            return Promise.resolve(new Response(data.added.text));
          return Promise.resolve(new Response(null, { status: 503 }));
        };
      },
      { author: author.repository, added, repositories },
    );
    const page = await application.firstWindow();
    await skipGuide(page);
    await page.getByRole('tab', { name: 'Маркетплейс' }).click();
    await chooseMarketSource(page, 'Каталог Toolroom');
    const results = page.getByRole('region', { name: 'Результаты поиска' });
    const count = results.getByRole('status').first();
    const seedTotal = repositories.reduce(
      (total, repository) => total + repository.tree.length,
      0,
    );
    await expect(count).toHaveText(
      new RegExp(`^Показано 30 из ${String(seedTotal)} пакет(?:а|ов)$`, 'u'),
    );
    await expect
      .poll(async () => (await readSkillCatalogueCache(cache))?.nextCheck ?? 0)
      .toBeGreaterThan(Date.now());
    await releaseRefresh();
    await expect
      .poll(
        async () =>
          (await readSkillCatalogueCache(cache))?.snapshot?.repositories.find(
            ({ repository }) => repository === author.repository,
          )?.commit,
      )
      .toBe(commit);
    await results.getByRole('button', { name: 'Показать ещё' }).click();
    await expect(count).toHaveText(
      new RegExp(`^Показано 60 из ${String(seedTotal)} пакет(?:а|ов)$`, 'u'),
    );
    await marketSearch(page, name);
    await expect(
      results.getByRole('button', {
        name: `${name}, ${author.repository}`,
        exact: true,
      }),
    ).toBeVisible();
    await expect(
      results.getByText('Published after installation.', { exact: true }),
    ).toBeVisible();
  } finally {
    await releaseRefresh().catch(() => undefined);
    await application.close();
  }
});

test('shows source totals, published descriptions and popularity on marketplace cards', async ({
  desktop,
}, testInfo) => {
  await mockMarketplace(
    desktop,
    testInfo.outputPath('market-popularity-links.txt'),
  );
  await desktop.evaluate(() => {
    const upstream = globalThis.fetch;
    const delayed = new Promise<void>((resolve) => {
      process.once('toolroom-description-ready', resolve);
    });
    async function publishedSkill(input: URL) {
      if (input.pathname.endsWith('/release-helper')) await delayed;
      const valid = !input.pathname.endsWith('/unknown-choice');
      const metadata = JSON.stringify({
        '@type': 'SoftwareApplication',
        url: valid ? input.href : 'https://www.skills.sh/some/other/skill',
        description: 'Published summary from the exact listing.',
      });
      return new Response(
        `<script type="application/ld+json">${metadata}</script>`,
      );
    }
    function skillsMpPage(second: boolean, exact: boolean) {
      const name = second ? 'typescript-popular' : 'typescript-first';
      return Response.json({
        success: true,
        data: {
          skills: [
            {
              id: name,
              name,
              author: 'fixture',
              description: 'TypeScript tools',
              githubUrl: `https://github.com/fixture/skills/tree/main/${name}`,
              stars: second ? 14 : 1,
            },
          ],
          pagination: {
            page: second ? 2 : 1,
            hasNext: !exact && !second,
            total: exact ? 1 : 55,
            totalIsExact: exact,
          },
        },
      });
    }
    globalThis.fetch = async (input, init) => {
      if (!(input instanceof URL)) return upstream(input, init);
      const { hostname, pathname, searchParams } = input;
      const query = searchParams.get('q');
      if (
        hostname === 'skills.sh' &&
        (query === 'choice' || query === 'ordered-choice')
      ) {
        const first = { name: 'release-helper', installs: 0 };
        const high = { name: 'high-choice', installs: 250 };
        return Response.json({
          count: 3,
          skills: [
            ...(query === 'choice' ? [first, high] : [high, first]),
            { name: 'unknown-choice', installs: -5 },
          ].map((skill) => ({
            ...skill,
            source: 'fixture/release-tools',
            id: `fixture/release-tools/${skill.name}`,
          })),
        });
      }
      if (hostname === 'www.skills.sh') return publishedSkill(input);
      if (hostname === 'skillsmp.com' && query?.startsWith('typescript'))
        return skillsMpPage(
          searchParams.has('page'),
          query === 'typescript-exact',
        );
      if (
        hostname === 'raw.githubusercontent.com' &&
        pathname.startsWith('/anthropics/skills/')
      ) {
        if (pathname.endsWith('marketplace.json'))
          return Response.json({
            plugins: [{ skills: ['./skills/test-guide'] }],
          });
        if (pathname.endsWith('/main/skills/test-guide/SKILL.md'))
          return new Response(
            '---\nname: test-guide\ndescription: Published Anthropic skill file summary.\n---\n',
          );
      }
      if (hostname === 'api.mcp.github.com')
        return Response.json({
          servers: [
            {
              server: {
                name: 'fixture/sql',
                title: 'SQL service',
                description: 'Read SQL tables',
                version: '2.0',
                _meta: {
                  'io.modelcontextprotocol.registry/publisher-provided': {
                    github: { stargazerCount: 45 },
                  },
                },
              },
            },
          ],
          metadata: { count: 1, total: 40, nextCursor: 'sql-next' },
        });
      return upstream(input, init);
    };
  });

  const page = await desktop.firstWindow();
  await skipGuide(page);
  await page.getByRole('tab', { name: 'Маркетплейс' }).click();
  const results = page.getByRole('region', { name: 'Результаты поиска' });
  const count = results.getByRole('status').first();
  await expect(count).toContainText('В подборке');
  const types = page.getByRole('tablist', { name: 'Тип пакета' });
  await types.getByRole('tab', { name: 'Скиллы', exact: true }).click();
  await marketSearch(page, 'choice');
  await chooseMarketSource(page, 'skills.sh');
  await expect(count).toHaveText('Загружено 3 пакета');
  const release = results.locator('[data-slot="card"]').filter({
    has: page.getByRole('heading', { name: 'release-helper' }),
  });
  await expect(release.getByText('Подгружаем описание…')).toBeVisible();
  await expect(
    release.getByRole('button', { name: /^Установить release-helper/u }),
  ).toBeEnabled();
  const size = await release.boundingBox();
  await desktop.evaluate(() => {
    const events: NodeJS.EventEmitter = process;
    events.emit('toolroom-description-ready');
  });
  await expect(
    release.getByText('Published summary from the exact listing.'),
  ).toBeVisible();
  expect(await release.boundingBox()).toEqual(size);
  await expect(release.locator('[data-measure="installs"]')).toContainText(
    '0 установок',
  );
  const missing = results.locator('[data-slot="card"]').filter({
    has: page.getByRole('heading', { name: 'unknown-choice' }),
  });
  await expect(missing.getByText('Описание недоступно')).toBeVisible();
  await expect(missing.getByRole('list', { name: 'Популярность' })).toHaveCount(
    0,
  );

  const order = page.getByRole('button', { name: /^Сортировка загруженных:/u });
  await order.press('Enter');
  await page.getByRole('menuitemradio', { name: 'По популярности' }).click();
  await expect(
    results.getByText('По установкам', { exact: true }),
  ).toBeVisible();
  await expect(results.getByRole('heading')).toHaveText([
    'high-choice',
    'release-helper',
    'unknown-choice',
  ]);
  await order.click();
  await page.getByRole('menuitemradio', { name: 'Как в каталоге' }).click();
  await expect(results.getByRole('heading')).toHaveText([
    'release-helper',
    'high-choice',
    'unknown-choice',
  ]);
  await order.click();
  await page.getByRole('menuitemradio', { name: 'По популярности' }).click();

  await marketSearch(page, 'ordered-choice');
  await expect(
    results.getByText('По установкам. Порядок совпал'),
  ).toBeVisible();
  await expect(results.getByRole('heading')).toHaveText([
    'high-choice',
    'release-helper',
    'unknown-choice',
  ]);

  await marketSearch(page, 'typescript');
  await chooseMarketSource(page, 'SkillsMP');
  await expect(count).toHaveText('Загружено 1 пакет');
  await expect(results.getByText('Мало данных для сортировки')).toBeVisible();
  await results.getByRole('button', { name: 'Показать ещё' }).click();
  await expect(count).toHaveText('Загружено 2 пакета');
  await expect(results.getByRole('heading')).toHaveText([
    'typescript-popular',
    'typescript-first',
  ]);
  await expect(
    results.locator('[data-measure="repository-stars"]').first(),
  ).toContainText('14 звёзд репозитория GitHub');
  const category = page.getByRole('button', { name: /^Категория:/u });
  await marketSearch(page, 'typescript-exact');
  await expect(count).toHaveText('Найдено 1 пакет');
  await category.click();
  await page
    .getByRole('menuitemradio', { name: 'Программирование', exact: true })
    .click();
  await expect(count).toHaveText('Загружено 1 пакет');
  await category.click();
  await page.getByRole('menuitemradio', { name: 'Все категории' }).click();

  await marketSearch(page, '');
  await chooseMarketSource(page, 'Anthropic Skills');
  await expect(
    results.getByText('Published Anthropic skill file summary.'),
  ).toBeVisible();
  await expect(count).toHaveText('Найдено 1 пакет');
  await expect(
    results.getByText('Published summary from the exact listing.'),
  ).toHaveCount(0);
  await types.getByRole('tab', { name: 'MCP', exact: true }).click();
  await chooseMarketSource(page, 'GitHub MCP Registry');
  await expect(count).toHaveText('Показано 1 из 40 пакетов');

  await desktop.evaluate(({ BrowserWindow }) => {
    BrowserWindow.getAllWindows().at(0)?.setSize(400, 720);
  });
  await expect.poll(() => page.evaluate(() => innerWidth)).toBe(400);
  await order.press('Enter');
  await expect(
    page.getByRole('menuitemradio', { name: 'По популярности' }),
  ).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(order).toBeFocused();
  await expect(order).toBeInViewport({ ratio: 1 });
  await expect(
    results.locator('[data-measure="repository-stars"]'),
  ).toBeVisible();
  await page.screenshot({
    path: testInfo.outputPath('marketplace-popularity-narrow.png'),
    animations: 'disabled',
  });
  await results.getByRole('button', { name: 'Показать ещё' }).click();
  await expect(count).toHaveText('Загружено 1 пакет');
  await expect(results.getByRole('heading')).toHaveText(['SQL service']);
  await expect(
    results.getByRole('button', { name: 'Показать ещё' }),
  ).toHaveCount(0);
});

test('opens marketplace details from the card, title and footer action', async ({
  desktop,
  home,
}, testInfo) => {
  await mockMarketplace(desktop, testInfo.outputPath('card-links.txt'));
  await desktop.evaluate(() => {
    const upstream = globalThis.fetch;
    const pending = new Promise<void>((resolve) => {
      process.once('toolroom-market-card-ready', resolve);
    });
    globalThis.fetch = async (input, init) => {
      if (
        input instanceof URL &&
        input.pathname === '/repos/fixture/release-tools/commits/HEAD'
      )
        await pending;
      return upstream(input, init);
    };
  });
  const page = await desktop.firstWindow();
  await skipGuide(page);
  const contentWidth = () => page.evaluate(() => innerWidth);
  await desktop.evaluate(({ BrowserWindow }) =>
    BrowserWindow.getAllWindows().at(0)?.setSize(1040, 720),
  );
  await expect.poll(contentWidth).toBe(1040);
  await page.getByRole('tab', { name: 'Маркетплейс', exact: true }).click();
  await marketSearch(page, 'release-helper');
  const card = page.locator('[data-slot="card"]').filter({
    has: page.getByRole('heading', { name: /^release-helper\b/u }),
  });
  const inspector = page.getByRole('complementary', {
    name: 'Сведения о пакете',
  });
  const inspectorHeading = inspector.getByRole('heading', {
    name: 'Сведения о пакете',
  });
  const title = card.getByRole('button', {
    name: 'release-helper, fixture/release-tools',
    exact: true,
  });
  const packageName = inspector.getByRole('heading', {
    name: 'release-helper',
    exact: true,
  });
  const close = inspector.getByRole('button', { name: 'Закрыть', exact: true });
  const source = inspector.getByRole('link', { name: 'fixture/release-tools' });
  const cardBody = { x: 24, y: 84 };

  await card.click({ position: cardBody });
  await expect(packageName).toBeInViewport();
  await expect(title).toHaveAttribute('aria-expanded', 'true');
  await expect(inspectorHeading).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(close).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(source).toBeFocused();
  await desktop.evaluate(() => {
    const events: NodeJS.EventEmitter = process;
    events.emit('toolroom-market-card-ready');
  });
  await expect(
    inspector.getByRole('combobox', { name: 'Провайдер' }),
  ).toBeVisible();
  await expect(source).toBeFocused();
  await close.click();
  await expect(title).toBeFocused();
  await expect(title).toHaveAttribute('aria-expanded', 'false');

  await page.keyboard.press('Space');
  await expect(packageName).toBeInViewport();
  await close.click();
  await expect(title).toBeFocused();

  const install = card.getByRole('button', {
    name: /^Установить release-helper/u,
  });
  await install.click();
  await expect(packageName).toBeInViewport();
  await close.click();
  await expect(install).toBeFocused();

  await desktop.evaluate(({ BrowserWindow }) =>
    BrowserWindow.getAllWindows().at(0)?.setSize(400, 430),
  );
  await expect.poll(contentWidth).toBe(400);
  await card.click({ position: cardBody });
  await expect(packageName).toBeInViewport();
  await page.screenshot({
    path: testInfo.outputPath('card-details-narrow.png'),
  });
  await card.scrollIntoViewIfNeeded();
  await expect(inspectorHeading).not.toBeInViewport();
  await card.click({ position: cardBody });
  await expect(inspectorHeading).toBeInViewport();
  await install.scrollIntoViewIfNeeded();
  await expect(inspectorHeading).not.toBeInViewport();
  await install.click();
  await expect(inspectorHeading).toBeInViewport();
  await expect(inspectorHeading).toBeFocused();
  await close.click();
  await expect(install).toBeFocused();
  await expect(inspector).toHaveCount(0);

  await marketSearch(page, 'infographic-studio');
  const ambiguous = page.locator('[data-slot="card"]').filter({
    has: page.getByRole('heading', { name: /^infographic-studio\b/u }),
  });
  await ambiguous.click({ position: cardBody });
  await expect(
    inspector.getByRole('heading', { name: 'infographic-studio', exact: true }),
  ).toBeInViewport();
  await expect(
    inspector.getByRole('link', { name: 'fixture/release-tools' }),
  ).toBeVisible();
  await expect(
    inspector.getByRole('combobox', { name: 'Пакет в репозитории' }),
  ).toBeVisible();
  await expect(
    inspector.getByRole('combobox', { name: 'Провайдер' }),
  ).toHaveCount(0);

  await expect(
    stat(path.join(home, '.agents/skills/release-helper/SKILL.md')),
  ).rejects.toMatchObject({ code: 'ENOENT' });
});

test('shows catalogue insights, source help and switchable public translations', async ({
  desktop,
}, testInfo) => {
  const openedSources = testInfo.outputPath('market-insights-links.txt');
  await writeFile(openedSources, '', 'utf8');
  await mockMarketplace(desktop, openedSources);
  const english =
    'This skill helps review React application code and write reliable implementation notes.';
  const russian =
    'Этот навык помогает проверять приложение и писать понятные технические отчёты.';
  const failed =
    'This utility helps write thorough package documentation and run reliable unit tests.';
  const translationLog = testInfo.outputPath('translation-requests.txt');
  await desktop.evaluate(
    ({ app }, { english, russian, failed, translationLog }) => {
      const upstream = globalThis.fetch;
      const translated = new Promise<void>((resolve) => {
        const events: NodeJS.EventEmitter = app;
        events.once('toolroom-description-translated', resolve);
      });
      globalThis.fetch = async (input, init) => {
        if (!(input instanceof URL)) return upstream(input, init);
        const { hostname, pathname, searchParams } = input;
        if (
          hostname === 'skills.sh' &&
          searchParams.get('q') === 'detail-proof'
        )
          return Response.json({
            skills: [
              { name: 'catalogue-helper', description: english },
              { name: 'russian-guide', description: russian },
              { name: 'translation-unavailable', description: failed },
            ].map((skill) => ({
              ...skill,
              id: `fixture/release-tools/${skill.name}`,
              source: 'fixture/release-tools',
              installs: 924463,
            })),
          });
        if (hostname === 'www.skills.sh')
          return new Response(
            [
              '<script type="application/ld+json">',
              JSON.stringify({
                '@type': 'SoftwareApplication',
                url: input.href,
              }),
              '</script><svg aria-label="Weekly installs: 2,100, 0, 21,289"></svg>',
            ].join(''),
          );
        if (
          hostname === 'api.github.com' &&
          pathname === '/repos/fixture/release-tools'
        )
          return Response.json({
            full_name: 'fixture/release-tools',
            stargazers_count: 34731,
          });
        if (hostname === 'api.mymemory.translated.net') {
          const requested = searchParams.get('q');
          if (requested === english) {
            await process
              .getBuiltinModule('node:fs/promises')
              .appendFile(translationLog, 'english\n');
            await translated;
            return Response.json({
              responseStatus: 200,
              responseData: {
                translatedText:
                  'Навык помогает проверять код React и писать заметки.',
              },
            });
          }
          if (requested === 'Verifies feature acceptance.')
            return Response.json({
              responseStatus: 200,
              responseData: {
                translatedText: 'Проверяет готовность задачи к приёмке.',
              },
            });
          return Response.json({
            responseStatus: requested === failed ? 429 : 400,
          });
        }
        if (
          hostname === 'clawhub.ai' &&
          searchParams.get('q') === 'detail-proof'
        )
          return Response.json({
            results: [
              {
                slug: 'sample',
                ownerHandle: 'fixture',
                displayName: 'Public guide',
                summary: russian,
                stats: { downloads: 0, stars: 8 },
              },
            ],
          });
        return upstream(input, init);
      };
    },
    { english, russian, failed, translationLog },
  );

  const page = await desktop.firstWindow();
  await skipGuide(page);
  await page.getByRole('tab', { name: 'Маркетплейс', exact: true }).click();
  const types = page.getByRole('tablist', { name: 'Тип пакета' });
  await types.getByRole('tab', { name: 'Скиллы' }).click();
  await chooseMarketSource(page, 'skills.sh');
  await marketSearch(page, 'detail-proof');
  const panel = page.getByRole('complementary', { name: 'Сведения о пакете' });
  const description = panel.getByRole('region', { name: 'Описание пакета' });
  const language = description.getByRole('switch', {
    name: 'Перевод на русский',
  });
  const openEnglish = page.getByRole('button', {
    name: 'catalogue-helper, fixture/release-tools',
    exact: true,
  });
  await openEnglish.click();
  await expect(description.getByText(english)).toBeVisible();
  await expect.poll(() => readFile(translationLog, 'utf8')).toBe('english\n');
  await page
    .getByRole('button', {
      name: 'russian-guide, fixture/release-tools',
      exact: true,
    })
    .click();
  await desktop.evaluate(({ app }) => {
    const events: NodeJS.EventEmitter = app;
    events.emit('toolroom-description-translated');
  });
  await expect(description.getByText(russian)).toBeVisible();
  await expect(language).toHaveCount(0);
  await openEnglish.click();
  await expect(
    description.getByText(
      'Навык помогает проверять код React и писать заметки.',
    ),
  ).toBeVisible();
  await expect(language).toBeChecked();
  await language.press('Space');
  await expect(description.getByText(english)).toBeVisible();
  await expect(language).not.toBeChecked();
  await language.click();
  await expect(language).toBeChecked();
  expect(await readFile(translationLog, 'utf8')).toBe('english\n');

  await chooseFieldOption(
    panel.getByRole('combobox', { name: 'Пакет в репозитории' }),
    'test-guide (skills/test-guide/SKILL.md)',
  );
  await expect(
    panel.getByRole('heading', { name: 'catalogue-helper' }),
  ).toBeVisible();

  const metrics = panel.getByRole('list', {
    name: 'Популярность',
    exact: true,
  });
  await expect(metrics.getByText(/924\s463 установки/u)).toBeVisible();
  await expect(
    metrics.getByText(/34\s731 звезда репозитория GitHub/u),
  ).toBeVisible();
  await expect(panel.getByText(/21\s289 установок/u)).toBeVisible();
  await expect(
    panel.getByRole('img', { name: /^Установки по неделям/u }),
  ).toBeVisible();
  const label = panel.getByText('skills.sh', { exact: true });
  const help = page.getByRole('tooltip', {
    name: 'Каталог скиллов для ИИ-агентов от Vercel.',
  });
  await label.hover();
  await expect(help).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(help).toBeHidden();
  await page.mouse.move(0, 0);
  await label.focus();
  await expect(help).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(help).toBeHidden();
  await expect(label).toBeFocused();
  await label.press('Enter');
  await expect
    .poll(() => readFile(openedSources, 'utf8'))
    .toContain('https://www.skills.sh/fixture/release-tools/catalogue-helper');
  await page.screenshot({ path: testInfo.outputPath('package-insights.png') });

  await desktop.evaluate(({ BrowserWindow }) =>
    BrowserWindow.getAllWindows().at(0)?.setContentSize(400, 720),
  );
  await expect.poll(() => page.evaluate(() => innerWidth)).toBe(400);
  await metrics.scrollIntoViewIfNeeded();
  await expect(metrics).toBeInViewport({ ratio: 1 });
  await expect(language).toBeVisible();
  await page.screenshot({
    path: testInfo.outputPath('package-insights-narrow.png'),
  });

  await panel.getByRole('button', { name: 'Закрыть' }).click();
  await types.getByRole('tab', { name: 'Агенты' }).click();
  await marketSearch(page, 'qa');
  await page.getByRole('button', { name: 'Установить qa-companion' }).click();
  await expect(description.getByText('Описание файла')).toBeVisible();
  await expect(
    description.getByText('Проверяет готовность задачи к приёмке.'),
  ).toBeVisible();
  await language.press('Space');
  await expect(
    description.getByText('Verifies feature acceptance.'),
  ).toBeVisible();
  await panel.getByRole('button', { name: 'Закрыть' }).click();
  await types.getByRole('tab', { name: 'Скиллы' }).click();
  await chooseMarketSource(page, 'skills.sh');
  await marketSearch(page, 'detail-proof');

  await page
    .getByRole('button', {
      name: 'translation-unavailable, fixture/release-tools',
      exact: true,
    })
    .click();
  await expect(description.getByText(failed)).toBeVisible();
  await expect(description.getByRole('status')).toHaveText(
    'Перевод недоступен',
  );
  await expect(language).toHaveCount(0);
  await panel.getByRole('button', { name: 'Закрыть' }).click();
  await chooseMarketSource(page, 'ClawHub');
  await page
    .getByRole('button', { name: 'Public guide, fixture', exact: true })
    .click();
  await expect(metrics.getByText('0 скачиваний')).toBeVisible();
  await expect(metrics.getByText('8 звёзд ClawHub')).toBeVisible();
  await expect(
    panel.getByRole('img', { name: /^Установки по неделям/u }),
  ).toHaveCount(0);
});

test('opens link import without reflow and restores focus on dismissal', async ({
  desktop,
}, testInfo) => {
  await mockMarketplace(
    desktop,
    testInfo.outputPath('market-import-source.txt'),
  );
  const page = await desktop.firstWindow();
  await skipGuide(page);
  await page.getByRole('tab', { name: 'Маркетплейс' }).click();
  const gallery = page.locator('section[aria-label="Результаты поиска"]');
  await expect(
    gallery.getByRole('heading', { name: 'codex-fixture' }),
  ).toBeVisible();
  const link = page.getByRole('button', { name: 'Добавить по ссылке' });
  const dialog = page.getByRole('dialog', { name: 'Добавить по ссылке' });
  const url = dialog.getByLabel('Публичная ссылка GitHub');
  for (const width of [1040, 400]) {
    await desktop.evaluate(({ BrowserWindow }, width) => {
      BrowserWindow.getAllWindows().at(0)?.setSize(width, 600);
    }, width);
    await expect.poll(() => page.evaluate(() => innerWidth)).toBe(width);
    await expect
      .poll(() =>
        gallery.evaluate((element) => {
          const panel = element.closest('main');
          if (!panel) return Infinity;
          const style = getComputedStyle(panel);
          const available =
            panel.clientWidth -
            Number.parseFloat(style.paddingLeft) -
            Number.parseFloat(style.paddingRight);
          return Math.abs(available - element.getBoundingClientRect().width);
        }),
      )
      .toBeLessThan(0.1);
    const before = await gallery.boundingBox();
    await link.press('Enter');
    await expect(dialog).toBeInViewport({ ratio: 1 });
    await expect(dialog).toHaveCSS('background-color', 'rgb(255, 254, 250)');
    await expect(url).toBeFocused();
    const after = await gallery.boundingBox();
    if (!before || !after) throw new Error('Missing marketplace layout');
    for (const axis of ['x', 'y', 'width', 'height'] as const) {
      expect(after[axis]).toBeCloseTo(before[axis], 0);
    }
    await page.screenshot({
      path: testInfo.outputPath(`market-import-${String(width)}.png`),
      animations: 'disabled',
    });
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
    await expect(link).toBeFocused();
    await link.click();
    await expect
      .poll(() =>
        page.evaluate(() =>
          document.elementFromPoint(6, 64)?.getAttribute('data-slot'),
        ),
      )
      .toBe('market-import-backdrop');
    await page.mouse.click(6, 64);
    await expect(dialog).toBeHidden();
    await expect(link).toBeFocused();
  }
  await link.click();
  await dialog.getByRole('button', { name: 'Закрыть' }).click();
  await expect(link).toBeFocused();
});

test('reads and changes login startup with system approval and save feedback', async ({
  desktop,
}, testInfo) => {
  const page = await desktop.firstWindow();
  await skipGuide(page);
  const settings = page.getByRole('button', { name: 'Настройки', exact: true });
  const sheet = page.getByRole('dialog', { name: 'Настройки' });
  const startup = sheet.getByRole('switch', {
    name: 'Запускать при входе в систему',
  });
  await settings.press('Enter');
  await expect(
    sheet.getByText('Автозапуск доступен в собранном приложении.'),
  ).toBeVisible();
  await expect(startup).toBeDisabled();
  await page.mouse.click(10, 250);
  await expect(sheet).toBeHidden();
  await expect(settings).toBeFocused();

  await desktop.evaluate(({ app, BrowserWindow }) => {
    Object.defineProperty(app, 'isPackaged', { value: true });
    let state: Electron.LoginItemSettings['status'] = 'not-found';
    let enableRequests = 0;
    app.getLoginItemSettings = () => ({
      status: state,
      openAtLogin: state === 'enabled',
      wasOpenedAtLogin: false,
      executableWillLaunchAtLogin: state === 'enabled',
      launchItems: [],
    });
    app.setLoginItemSettings = ({ openAtLogin }) => {
      if (!openAtLogin) {
        state = 'not-registered';
      } else {
        enableRequests++;
        if (enableRequests > 2)
          throw new Error('Synthetic registration failure');
        state = enableRequests === 1 ? 'requires-approval' : 'enabled';
      }
    };
    process.on('toolroom-test-login-approve', () => {
      state = 'enabled';
    });
    BrowserWindow.getAllWindows().at(0)?.setSize(400, 430);
  });
  await page.getByRole('tab', { name: 'Маркетплейс', exact: true }).click();
  await settings.press('Enter');
  await expect(sheet.getByRole('heading', { name: 'Настройки' })).toBeFocused();
  await expect(startup).toBeEnabled();
  await expect(startup).not.toBeChecked();
  await startup.press('Space');
  await expect(startup).toBeChecked();
  await expect(
    sheet.getByText(/Разрешите автозапуск в Системных настройках/u),
  ).toBeVisible();
  await page.screenshot({
    path: testInfo.outputPath('startup-approval-narrow.png'),
    animations: 'disabled',
  });
  await desktop.evaluate(() => {
    const events: NodeJS.EventEmitter = process;
    events.emit('toolroom-test-login-approve');
  });
  await page.evaluate(() => {
    window.dispatchEvent(new Event('focus'));
  });
  await expect(sheet.getByText('Автозапуск включён.')).toBeVisible();
  await startup.press('Space');
  await expect(startup).not.toBeChecked();
  await startup.press('Space');
  await expect(startup).toBeChecked();
  await startup.press('Escape');
  await expect(sheet).toBeHidden();
  await expect(settings).toBeFocused();
  await settings.press('Enter');
  await expect(startup).toBeChecked();
  await startup.press('Space');
  await expect(startup).not.toBeChecked();
  await startup.press('Space');
  await expect(sheet.getByRole('alert')).toHaveText(
    'Не удалось изменить автозапуск.',
  );
  await expect(startup).not.toBeChecked();
});

test('switches desktop language and remembers a dismissed GitHub invitation', async ({
  home,
}, testInfo) => {
  const profile = testInfo.outputPath('profile');
  const journal = testInfo.outputPath('project-support-actions.txt');
  await fixture(
    profile,
    'desktop-preferences.json',
    JSON.stringify({
      locale: 'ru',
      firstSessionAt: Date.now() - 86_400_000 - 1000,
      sessions: 1,
      supportDismissed: false,
    }),
  );
  await writeSkillCatalogueCache(skillCatalogueCacheFile(profile), {
    nextCheck: Date.now() + 86_400_000,
    snapshot: null,
  });
  await writeFile(journal, '', 'utf8');

  let application = await launchDesktop(home, profile);
  try {
    const early = await application.firstWindow();
    await expect(
      early.getByRole('heading', { name: 'Библиотека инструментов' }),
    ).toBeVisible();
    await expect(
      early.getByRole('region', { name: 'Toolroom помогает в работе?' }),
    ).toHaveCount(0);
    await skipGuide(early);
    await application.close();

    application = await launchDesktop(home, profile);
    await mockMarketplace(application, journal);
    const page = await application.firstWindow();
    const invitation = page.getByRole('region', {
      name: 'Toolroom помогает в работе?',
    });
    await expect(invitation).toBeVisible();
    await invitation
      .getByRole('button', { name: 'Поставить звезду на GitHub' })
      .press('Enter');
    const repository = 'https://github.com/FantaStudio/AgentToolRoom';
    const author = 'https://github.com/FantaStudio';
    await expect.poll(() => readFile(journal, 'utf8')).toBe(`${repository}\n`);

    await page.getByRole('tab', { name: 'Маркетплейс', exact: true }).click();
    const russianSearch = page.getByRole('textbox', {
      name: 'Поиск в маркетплейсе',
    });
    await russianSearch.fill('release-helper');
    await russianSearch.press('Enter');
    await page
      .getByRole('button', { name: 'Настройки', exact: true })
      .press('Enter');
    const language = page.getByRole('combobox', { name: 'Язык интерфейса' });
    await expect(language).toHaveText('Русский');
    await language.press('Enter');
    await page.getByRole('option', { name: 'English', exact: true }).click();

    const settings = page.getByRole('dialog', {
      name: 'Settings',
      exact: true,
    });
    const settingsButton = page.getByRole('button', {
      name: 'Settings',
      exact: true,
    });
    await expect(settings).toBeVisible();
    await expect(page.getByRole('listbox')).toBeHidden();
    await expect(
      settings.getByRole('combobox', { name: 'Interface language' }),
    ).toHaveText('English');
    await expect(
      settings.getByRole('combobox', { name: 'Interface language' }),
    ).toBeFocused();
    await expect(
      settings.getByRole('region', { name: 'App updates' }),
    ).toContainText('Updates are unavailable in this build.');
    await settings
      .getByRole('region', { name: 'Support the project' })
      .getByRole('button', { name: 'Follow the author' })
      .click();
    await expect
      .poll(() => readFile(journal, 'utf8'))
      .toBe(`${repository}\n${author}\n`);
    await expect(
      page.evaluate(async () => {
        const bridge = (window as Window & { toolroom?: ToolroomApi }).toolroom;
        if (!bridge) throw new Error('Missing application bridge');
        await Reflect.apply(bridge.openProjectSupport.bind(bridge), bridge, [
          'unrecognized',
        ]);
      }),
    ).rejects.toThrow(/invalid_value/u);
    expect(await readFile(journal, 'utf8')).toBe(`${repository}\n${author}\n`);
    await page.keyboard.press('Escape');
    await expect(settings).toBeHidden();
    await expect(settingsButton).toBeFocused();
    await expect(
      page.getByRole('heading', { name: 'Marketplace' }),
    ).toBeVisible();
    await expect(
      page.getByRole('textbox', { name: 'Search marketplace' }),
    ).toHaveValue('release-helper');
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');

    const englishLibrary = page.getByRole('tab', {
      name: 'Library',
      exact: true,
    });
    await englishLibrary.click();
    await expect(
      page.getByRole('heading', { name: 'Tool library' }),
    ).toBeVisible();
    const inspector = await inspect(page, 'schema-review');
    await expect(
      inspector.getByText('Сверяет изменения API с JSON Schema.'),
    ).toBeVisible();
    await expect(
      inspector.getByRole('heading', { name: 'Source file' }),
    ).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(inspector).toBeHidden();

    await page
      .getByRole('region', { name: 'Finding Toolroom useful?' })
      .getByRole('button', { name: 'Dismiss invitation' })
      .press('Enter');
    await expect(
      page.getByRole('region', { name: 'Finding Toolroom useful?' }),
    ).toHaveCount(0);
    await expect(englishLibrary).toBeFocused();
    await application.close();

    application = await launchDesktop(home, profile);
    const reopened = await application.firstWindow();
    await expect(
      reopened.getByRole('heading', { name: 'Tool library' }),
    ).toBeVisible();
    await expect(
      reopened.getByRole('region', { name: 'Finding Toolroom useful?' }),
    ).toHaveCount(0);
    await reopened
      .getByRole('button', { name: 'Settings', exact: true })
      .press('Enter');
    const reopenedSettings = reopened.getByRole('dialog', {
      name: 'Settings',
      exact: true,
    });
    await expect(
      reopenedSettings
        .getByRole('region', { name: 'Support the project' })
        .getByRole('button', { name: 'Star on GitHub' }),
    ).toBeVisible();
    await reopenedSettings
      .getByRole('combobox', { name: 'Interface language' })
      .press('Enter');
    await reopened
      .getByRole('option', { name: 'Русский', exact: true })
      .click();
    await expect(
      reopened.getByRole('dialog', { name: 'Настройки', exact: true }),
    ).toBeVisible();
    await expect(reopened.locator('html')).toHaveAttribute('lang', 'ru');
  } finally {
    const child = application.process();
    if (child.exitCode === null && child.signalCode === null)
      await application.close();
  }
});

test('shows application update availability and retries before install', async ({
  desktop,
}, testInfo) => {
  const page = await desktop.firstWindow();
  await skipGuide(page);
  const settings = page.getByRole('button', { name: 'Настройки', exact: true });
  await settings.press('Enter');
  const section = page.getByRole('region', { name: 'Обновления приложения' });
  await expect(
    section.getByText('Обновления недоступны в этой сборке.'),
  ).toBeVisible();
  await expect(section.getByRole('switch')).toHaveCount(0);
  await expect(section.getByRole('button')).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(settings).toBeFocused();

  await desktop.evaluate(({ BrowserWindow, ipcMain }, channels) => {
    const window = BrowserWindow.getAllWindows().at(0);
    window?.setContentSize(400, 640);
    let checks = 0;
    let snapshot: AppUpdateSnapshot = {
      platform: 'windows',
      automatic: true,
      status: 'idle',
      version: null,
    };
    window?.webContents.send(channels.changed, snapshot);
    ipcMain.removeHandler(channels.read);
    ipcMain.handle(channels.read, () => snapshot);
    ipcMain.removeHandler(channels.setAutomatic);
    ipcMain.handle(channels.setAutomatic, (_, automatic: boolean) => {
      snapshot = { ...snapshot, automatic };
      return snapshot;
    });
    ipcMain.removeHandler(channels.check);
    ipcMain.handle(channels.check, () => {
      checks++;
      snapshot =
        checks === 1
          ? { ...snapshot, status: 'error' }
          : { ...snapshot, status: 'available', version: '0.2.0' };
      return snapshot;
    });
    ipcMain.removeHandler(channels.download);
    ipcMain.handle(channels.download, () => {
      snapshot = { ...snapshot, status: 'ready' };
      return snapshot;
    });
    ipcMain.removeHandler(channels.install);
    ipcMain.handle(channels.install, () => {
      snapshot = { ...snapshot, status: 'current', version: null };
      return snapshot;
    });
  }, appUpdateChannels);

  await settings.press('Enter');
  await expect.poll(() => page.evaluate(() => innerWidth)).toBe(400);
  const automatic = section.getByRole('switch', {
    name: 'Автоматически проверять обновления',
  });
  await expect(automatic).toBeChecked();
  await automatic.press('Space');
  await expect(automatic).not.toBeChecked();

  const check = section.getByRole('button', { name: 'Проверить обновления' });
  await check.press('Enter');
  await expect(
    section.getByText(/Не удалось обновить приложение/u),
  ).toBeVisible();
  await expect(check).toBeFocused();
  await check.press('Enter');
  await expect(section.getByText('Доступна версия 0.2.0.')).toBeVisible();
  await section.getByRole('button', { name: 'Скачать обновление' }).click();
  await expect(
    section.getByText('Обновление готово к установке.'),
  ).toBeVisible();
  await page.screenshot({
    path: testInfo.outputPath('app-update-narrow.png'),
    animations: 'disabled',
  });
  await section
    .getByRole('button', { name: 'Установить и перезапустить' })
    .click();
  await expect(
    section.getByText('Установлена последняя версия.'),
  ).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(settings).toBeFocused();

  const journal = testInfo.outputPath('browser-update-actions.txt');
  await desktop.evaluate(
    ({ BrowserWindow, ipcMain }, { channels, file }) => {
      const snapshot: AppUpdateSnapshot = {
        platform: 'macos',
        automatic: false,
        status: 'available',
        version: '0.2.0',
      };
      const files = process.getBuiltinModule('node:fs/promises');
      BrowserWindow.getAllWindows()
        .at(0)
        ?.webContents.send(channels.changed, snapshot);
      ipcMain.removeHandler(channels.install);
      ipcMain.handle(channels.install, async () => {
        await files.appendFile(file, 'download\n');
        return snapshot;
      });
      ipcMain.removeHandler(channels.openRelease);
      ipcMain.handle(channels.openRelease, async () => {
        await files.appendFile(file, 'release\n');
        return snapshot;
      });
      ipcMain.removeHandler(channels.check);
      const releaseCheck = Promise.withResolvers<undefined>();
      process.once('toolroom-test-resume-version-check', () => {
        releaseCheck.resolve(undefined);
      });
      ipcMain.handle(channels.check, async ({ sender }) => {
        sender.send(channels.changed, {
          ...snapshot,
          status: 'checking',
          version: null,
        });
        await releaseCheck.promise;
        const latest = { ...snapshot, version: '0.3.0' };
        sender.send(channels.changed, latest);
        return latest;
      });
    },
    { channels: appUpdateChannels, file: journal },
  );
  const update = page.getByRole('button', {
    name: 'Обновление приложения — открыть настройки',
    exact: true,
  });
  await update.press('Enter');
  await expect(
    section.getByRole('heading', { name: 'Обновления приложения' }),
  ).toBeFocused();
  await expect(section.getByText('Доступна версия 0.2.0.')).toBeVisible();
  await section.getByRole('button', { name: 'Скачать ZIP' }).press('Enter');
  await expect.poll(() => readFile(journal, 'utf8')).toBe('download\n');
  const release = section.getByRole('button', { name: 'Страница релиза' });
  await expect(release).toBeEnabled();
  await release.press('Enter');
  await expect
    .poll(() => readFile(journal, 'utf8'))
    .toBe('download\nrelease\n');
  await expect(automatic).not.toBeChecked();
  const checkAgain = section.getByRole('button', {
    name: 'Проверить обновления снова',
  });
  await expect(checkAgain).toBeEnabled();
  await checkAgain.press('Enter');
  await expect(
    section.getByText('Проверяем наличие обновлений…'),
  ).toBeVisible();
  await expect(check).toBeFocused();
  await desktop.evaluate(() => {
    const events: NodeJS.EventEmitter = process;
    events.emit('toolroom-test-resume-version-check');
  });
  await expect(section.getByText('Доступна версия 0.3.0.')).toBeVisible();
  await expect(
    section.getByRole('button', { name: 'Проверить обновления снова' }),
  ).toBeFocused();
  await page.screenshot({
    path: testInfo.outputPath('app-update-macos-narrow.png'),
    animations: 'disabled',
  });
  await page.keyboard.press('Escape');
  await expect(update).toBeFocused();
});

test('copies local MCP setup and context from settings', async ({
  desktop,
}, testInfo) => {
  const journal = testInfo.outputPath('clipboard.txt');
  await desktop.evaluate(({ clipboard }, file) => {
    clipboard.writeText = (value) => {
      return process
        .getBuiltinModule('node:fs/promises')
        .writeFile(file, value);
    };
  }, journal);

  const page = await desktop.firstWindow();
  await skipGuide(page);
  await desktop.evaluate(({ BrowserWindow }) => {
    BrowserWindow.getAllWindows().at(0)?.setContentSize(400, 640);
  });
  await expect.poll(() => page.evaluate(() => innerWidth)).toBe(400);
  const settings = page.getByRole('button', { name: 'Настройки', exact: true });
  await settings.press('Enter');
  const sheet = page.getByRole('dialog', { name: 'Настройки' });
  const connection = sheet.getByRole('region', { name: 'ИИ-агенты' });
  const client = connection.getByRole('combobox', { name: 'Клиент MCP' });
  const setup = connection.getByRole('button', {
    name: 'Скопировать настройку',
  });

  await setup.press('Enter');
  await expect(connection.getByRole('status')).toHaveText(
    'Настройка скопирована',
  );
  expect(await readFile(journal, 'utf8')).toMatch(
    /^codex mcp add agent-toolroom -- '.+' '.+' '--toolroom-mcp'$/u,
  );
  await client.press('Space');
  await page.getByRole('option', { name: 'Cursor' }).click();
  await expect(connection.getByRole('status')).toBeEmpty();
  await expect(
    connection.getByText('~/.cursor/mcp.json', { exact: false }),
  ).toBeVisible();
  await setup.click();
  await expect(connection.getByRole('status')).toHaveText(
    'Настройка скопирована',
  );
  const cursorConfig: unknown = JSON.parse(await readFile(journal, 'utf8'));
  expect(cursorConfig).toMatchObject({
    mcpServers: {
      'agent-toolroom': { args: [expect.any(String), '--toolroom-mcp'] },
    },
  });
  await chooseFieldOption(client, 'VS Code');
  await setup.click();
  await expect(connection.getByRole('status')).toHaveText(
    'Настройка скопирована',
  );
  expect(await readFile(journal, 'utf8')).toContain(
    'code --add-mcp \'{"name":"agent-toolroom","type":"stdio"',
  );
  await chooseFieldOption(client, 'Claude Code');
  await setup.click();
  await expect(connection.getByRole('status')).toHaveText(
    'Настройка скопирована',
  );
  expect(await readFile(journal, 'utf8')).toMatch(
    /^claude mcp add --scope user --transport stdio agent-toolroom -- /u,
  );
  await connection
    .getByRole('button', { name: 'Скопировать контекст' })
    .press('Enter');
  await expect(connection.getByRole('status')).toHaveText(
    'Контекст скопирован',
  );
  const context = await readFile(journal, 'utf8');
  expect(context).toContain('toolroom_weekly_skills');
  expect(context).not.toContain('schema-review');
  expect(await sheet.evaluate((element) => element.scrollWidth)).toBe(
    await sheet.evaluate((element) => element.clientWidth),
  );
  await page.screenshot({ path: testInfo.outputPath('agent-setup-400.png') });
  await desktop.evaluate(({ BrowserWindow }) => {
    BrowserWindow.getAllWindows().at(0)?.setContentSize(400, 430);
  });
  await expect.poll(() => page.evaluate(() => innerHeight)).toBe(430);
  await connection.getByRole('status').scrollIntoViewIfNeeded();
  expect(
    await connection.evaluate((element) => {
      const bottom = element.getBoundingClientRect().bottom;
      return [...element.querySelectorAll('button,output')].every(
        (child) => child.getBoundingClientRect().bottom <= bottom,
      );
    }),
  ).toBe(true);
  await page.screenshot({
    path: testInfo.outputPath('agent-setup-400x430.png'),
  });
  await page.keyboard.press('Escape');
  await expect(sheet).toBeHidden();
  await expect(settings).toBeFocused();
});

test('shows the gallery and preserves the restricted application bridge', async ({
  desktop,
  project,
}, testInfo) => {
  const page = await desktop.firstWindow();
  const windowInfo = await desktop.evaluate(
    ({ app, BrowserWindow, screen }) => {
      const window = BrowserWindow.getAllWindows().at(0);
      return {
        version: app.getVersion(),
        bounds: window?.getBounds(),
        workArea: screen.getPrimaryDisplay().workArea,
        fullScreen: window?.isFullScreen(),
        resizable: window?.isResizable(),
      };
    },
  );
  const { height, ...workAreaPositionAndWidth } = windowInfo.workArea;
  expect(windowInfo.bounds).toMatchObject(workAreaPositionAndWidth);
  // The Dock can change the work-area height while the window is loading.
  expect(windowInfo.bounds?.height).toBeGreaterThanOrEqual(height - 2);
  expect(windowInfo.bounds?.height).toBeLessThanOrEqual(height + 2);
  expect(windowInfo.fullScreen).toBe(false);
  expect(windowInfo.resizable).toBe(true);

  await skipGuide(page);
  const errors: string[] = [];
  page.on('pageerror', (error) => {
    errors.push(error.message);
  });
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });

  await expect(page).toHaveURL('toolroom://app/');
  await expect(
    page.getByRole('heading', { name: 'Библиотека инструментов' }),
  ).toBeVisible();
  const schemaCard = page.locator('[data-slot="card"]').filter({
    has: page.getByRole('button', { name: /^schema-review,/u }),
  });
  await expect(
    schemaCard.getByText('Сверяет изменения API с JSON Schema.'),
  ).toBeVisible();
  await expect(schemaCard.locator('time')).toHaveAttribute(
    'datetime',
    '2024-02-06T09:00:00.000Z',
  );
  await expect(schemaCard.locator('time')).toContainText('2024');
  await page.evaluate(async () => {
    await document.fonts.ready;
  });
  await page.screenshot({ path: testInfo.outputPath('gallery-wide.png') });

  const schema = await inspect(page, 'schema-review');
  await page.keyboard.press('Tab');
  await expect(
    schema.getByRole('button', { name: 'Закрыть', exact: true }),
  ).toBeFocused();
  await expect(
    schema.getByText('~/.agents/skills/schema-review/SKILL.md', {
      exact: true,
    }),
  ).toBeVisible();
  await expect(
    schema.getByText('Сверяет изменения API с JSON Schema.', { exact: true }),
  ).toBeVisible();
  await expect(schema.getByText('Cursor', { exact: true })).toBeVisible();

  const observation = await page.evaluate(async () => {
    const bridge = (window as Window & { toolroom?: ToolroomApi }).toolroom;
    if (!bridge) throw new Error('Missing application bridge');
    return {
      methods: Object.keys(bridge),
      version: (await bridge.getAppInfo()).version,
      snapshot: JSON.stringify(await bridge.getCatalogue()),
      nodeIntegration: 'require' in window || 'process' in window,
      secureContext: window.isSecureContext,
      unwantedWindow: window.open('about:blank') !== null,
    };
  });
  expect(observation).toMatchObject({
    methods: [
      'getAppInfo',
      'getDesktopPreferences',
      'setDesktopLocale',
      'dismissProjectSupport',
      'openProjectSupport',
      'getAppUpdate',
      'setAppUpdateAutomatic',
      'checkForAppUpdate',
      'downloadAppUpdate',
      'installAppUpdate',
      'openAppUpdateRelease',
      'onAppUpdateChanged',
      'getLaunchAtLogin',
      'setLaunchAtLogin',
      'copyAgentIntegration',
      'getCatalogue',
      'refreshCatalogue',
      'attachCatalogueProject',
      'chooseCatalogueSource',
      'removeCatalogueSource',
      'shouldShowCatalogueGuide',
      'dismissCatalogueGuide',
      'markOwnSkill',
      'checkSkillUpdates',
      'updateSkill',
      'getSkillAutoUpdate',
      'listSkillAutoUpdates',
      'setSkillAutoUpdate',
      'onSkillAutoCatalogueChanged',
      'getSkillAutoOverview',
      'onSkillAutoOverviewChanged',
      'copySkill',
      'openSkillSource',
      'openCatalogueFile',
      'trashSkillFiles',
      'browseMarketplace',
      'readMarketplaceDescription',
      'readMarketplacePopularity',
      'translateMarketplaceDescription',
      'resolveMarketplacePackage',
      'planMarketplaceInstall',
      'installMarketplacePackage',
      'openMarketplaceSource',
      'openMarketplaceEditor',
    ],
    version: windowInfo.version,
    nodeIntegration: false,
    secureContext: true,
    unwantedWindow: false,
  });
  expect(observation.snapshot).not.toContain('DESKTOP_SECRET_CANARY');
  await closeInspection(page, 'schema-review');

  const tabs = page.getByRole('tablist', { name: 'Раздел каталога' });
  await tabs.getByRole('tab', { name: 'Скиллы', exact: true }).click();
  await page.keyboard.press('ArrowRight');
  await expect(
    tabs.getByRole('tab', { name: 'MCP', exact: true }),
  ).toHaveAttribute('aria-selected', 'true');
  const mcp = await inspect(page, 'browser');
  for (const evidence of [
    'Отключён в конфиге',
    'Конфиг изменён',
    'Не проверялась',
    'Codex TOML',
  ]) {
    await expect(mcp.getByText(evidence, { exact: true })).toBeVisible();
  }
  await closeInspection(page, 'browser');

  const missing = page.getByText('Не найденные источники', { exact: true });
  await missing.click();
  await expect(
    page.getByText('~/.codex/agents', { exact: true }),
  ).toBeVisible();
  await missing.click();

  for (const { editor, entry, evidence, origin } of [
    {
      editor: 'Cursor',
      entry: 'web',
      evidence: '~/.cursor/mcp.json',
      origin: 'Cursor',
    },
    {
      editor: 'VS Code',
      entry: 'copilot-audit',
      evidence: 'JSON (mcpServers)',
      origin: 'VS Code / Copilot',
    },
    {
      editor: 'VS Code',
      entry: 'editor-bridge',
      evidence: 'VS Code (servers)',
      origin: 'VS Code / Copilot',
    },
  ]) {
    await chooseEditor(page, editor);
    const sheet = await inspect(page, entry);
    await expect(sheet.getByText(evidence, { exact: true })).toBeVisible();
    await expect(sheet.getByText(origin, { exact: true })).toBeVisible();
    await closeInspection(page, entry);
  }
  await tabs.getByRole('tab', { name: 'Агенты', exact: true }).click();
  await expect(record(page, 'focus')).toBeVisible();

  await desktop.evaluate(({ dialog }, folder) => {
    dialog.showOpenDialog = () =>
      Promise.resolve({ canceled: false, filePaths: [folder] });
  }, project);
  await page
    .getByRole('button', { name: 'Подключить папку', exact: true })
    .click();
  const attached = await inspect(page, 'project-review');
  await expect(
    attached.getByText('Проект parcel', { exact: true }),
  ).toBeVisible();
  await closeInspection(page, 'project-review');
  const folders = page.getByText('Подключённые папки', { exact: true });
  await folders.click();
  await expect(page.getByText(project, { exact: true })).toBeVisible();
  await folders.click();

  const search = page.getByRole('textbox', {
    name: 'Поиск по имени, описанию или пути',
  });
  const refresh = page.getByRole('button', { name: 'Обновить', exact: true });
  const tooltip = page.locator('[data-slot="tooltip-content"]');
  await refresh.hover();
  await expect(tooltip).toHaveText('Обновить');
  await search.hover();
  await expect(tooltip).toBeHidden();
  await page.keyboard.press('Control+f');
  await expect(search).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(refresh).toBeFocused();
  await expect(tooltip).toHaveText('Обновить');
  await page.keyboard.press('Escape');
  await expect(tooltip).toBeHidden();
  await expect(refresh).toBeFocused();
  const scannedAt = page
    .getByRole('region', { name: 'Библиотека инструментов' })
    .locator('time');
  const beforeRefresh = await scannedAt.getAttribute('datetime');
  await page.keyboard.press('Enter');
  await expect(refresh).toHaveAttribute('aria-disabled', 'false');
  await expect
    .poll(() => scannedAt.getAttribute('datetime'))
    .not.toBe(beforeRefresh);

  await search.fill('keyboard-no-match');
  await expect(
    page.getByText('По этим условиям ничего не найдено.'),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Сбросить фильтры' }).click();
  await expect(search).toBeFocused();
  await expect(record(page, 'schema-review')).toBeVisible();
  expect(errors).toEqual([]);
});

test('separates library actions from status and keeps disclosures readable', async ({
  desktop,
  home,
  project,
}, testInfo) => {
  const page = await desktop.firstWindow();
  await skipGuide(page);
  await fixture(home, '.codex/config.toml', '[mcp_servers.broken\n');
  await desktop.evaluate(({ dialog }, folder) => {
    dialog.showOpenDialog = () =>
      Promise.resolve({ canceled: false, filePaths: [folder] });
  }, project);
  await page.getByRole('button', { name: 'Подключить папку' }).click();
  const diagnostics = page.getByRole('button', {
    name: 'Не все источники прочитаны',
  });
  const panel = page.getByRole('dialog', {
    name: 'Не все источники прочитаны',
  });
  const search = page.getByRole('textbox', {
    name: 'Поиск по имени, описанию или пути',
  });
  await expect(diagnostics).toBeVisible();
  const management = page.getByRole('group', {
    name: 'Управление библиотекой',
  });
  const controls = [
    { label: 'Источники', dialog: 'Источники' },
    { label: 'Автообновления, включено 0', dialog: 'Автообновления' },
    { label: 'Гайд', dialog: 'Первые шаги' },
  ];
  const hero = page.getByRole('region', { name: 'Библиотека инструментов' });
  await expect(hero.getByRole('status')).toContainText('Проверено в');
  await expect(hero.getByRole('button')).toHaveCount(0);
  for (const width of [1040, 400]) {
    await desktop.evaluate(({ BrowserWindow }, size) => {
      BrowserWindow.getAllWindows().at(0)?.setContentSize(size, 430);
    }, width);
    await expect.poll(() => page.evaluate(() => innerWidth)).toBe(width);
    for (const { label, dialog } of controls) {
      const trigger = management.getByRole('button', {
        name: label,
        exact: true,
      });
      const popup = page.getByRole('dialog', { name: dialog, exact: true });
      await expect(trigger).toBeInViewport({ ratio: 1 });
      await expect(trigger).toHaveCSS('border-top-width', '1px');
      await expect(trigger).toHaveAttribute('data-variant', 'outline');
      await trigger.press('Enter');
      await expect(popup).toBeVisible();
      await page.keyboard.press('Escape');
      await expect(popup).toBeHidden();
      await expect(trigger).toBeFocused();
    }
    await diagnostics.press('Enter');
    await expect(panel.getByText('Формат файла не распознан')).toBeVisible();
    await expect(diagnostics.locator('svg').last()).not.toHaveCSS(
      'transform',
      'none',
    );
    await expectInsideWindow(panel);
    if (width === 400)
      await page.screenshot({
        path: testInfo.outputPath('source-diagnostics-400.png'),
        scale: 'css',
      });
    await panel.getByText('Формат файла не распознан').click();
    await expect(panel).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(panel).toBeHidden();
    await expect(diagnostics).toBeFocused();
    await diagnostics.click();
    await expect(panel).toBeVisible();
    await page.getByRole('tab', { name: 'Библиотека' }).click();
    await expect(panel).toBeHidden();
    const folders = page.getByRole('button', { name: 'Подключённые папки' });
    await expectInsideWindow(folders);
    await folders.press('Enter');
    const projectPanel = page.getByRole('dialog', {
      name: 'Подключённые папки',
    });
    await expect(
      projectPanel.getByText(project, { exact: true }),
    ).toBeVisible();
    await search.click();
    await expect(projectPanel).toBeHidden();
    await expect(search).toBeFocused();
    await page.screenshot({
      path: testInfo.outputPath(`library-actions-${String(width)}.png`),
      animations: 'disabled',
    });
  }
});

test('opens the sources of skills, MCP and agents and reports their filesystem dates', async ({
  desktop,
  home,
}, testInfo) => {
  const page = await desktop.firstWindow();
  await skipGuide(page);
  const opened = testInfo.outputPath('opened-files.txt');
  await writeFile(opened, '', { flag: 'wx' });
  await desktop.evaluate(({ shell }, log) => {
    shell.openPath = async (file) => {
      await process
        .getBuiltinModule('node:fs/promises')
        .appendFile(log, `${file}\n`);
      return '';
    };
  }, opened);

  const cases = [
    ['schema-review', '.agents/skills/schema-review/SKILL.md', 'Файл'],
    ['browser', '.codex/config.toml', 'Конфиг'],
    ['verify', '.cursor/agents/verify.md', 'Файл'],
  ] as const;
  const homePath = await realpath(home);
  const expected: string[] = [];
  for (const [name, relative, label] of cases) {
    const file = path.join(homePath, relative);
    const info = await stat(file, { bigint: true });
    const sheet = await inspect(page, name);
    await expect(evidenceTime(sheet, `${label} создан`)).toHaveAttribute(
      'datetime',
      info.birthtime.toISOString(),
    );
    await expect(evidenceTime(sheet, `${label} изменён`)).toHaveAttribute(
      'datetime',
      info.mtime.toISOString(),
    );
    if (name === 'schema-review')
      await sheet.screenshot({
        path: testInfo.outputPath('entry-source.png'),
        scale: 'css',
      });
    await expect(
      sheet.getByRole('button', { name: 'Открыть файл', exact: true }),
    ).toHaveCount(0);
    await sheet
      .getByRole('link', {
        name: `~${path.sep}${relative.split('/').join(path.sep)}`,
        exact: true,
      })
      .press('Enter');
    expected.push(file);
    await expect
      .poll(async () => readFile(opened, 'utf8'))
      .toBe(`${expected.join('\n')}\n`);
    await closeInspection(page, name);
  }

  const sheet = await inspect(page, 'verify');
  await writeFile(
    path.join(homePath, cases[2][1]),
    '---\nname: verify\ndescription: Changed.\n---\n',
  );
  await sheet.getByRole('link', { name: /verify\.md$/u }).click();
  await expect(sheet.getByRole('alert')).toHaveText(
    /Файл изменился или недоступен/u,
  );
  expect(await readFile(opened, 'utf8')).toBe(`${expected.join('\n')}\n`);
});

test('lets users pick skill files across editors, preserves other files and reports a stale selection', async ({
  desktop,
  home,
  project,
}, testInfo) => {
  const page = await desktop.firstWindow();
  await skipGuide(page);
  const skillBody =
    '---\nname: schema-review\ndescription: A separate skill file.\n---\n';
  const homePath = await realpath(home);
  const shared = path.join(homePath, '.agents/skills/schema-review/SKILL.md');
  const cursor = await fixture(
    homePath,
    '.cursor/skills/schema-review/SKILL.md',
    skillBody,
  );
  const stale = await fixture(
    homePath,
    '.claude/skills/schema-review/SKILL.md',
    skillBody,
  );
  const remaining = await fixture(
    project,
    '.cursor/skills/schema-review/SKILL.md',
    skillBody,
  );
  const support = await fixture(
    homePath,
    '.agents/skills/schema-review/helper.md',
    'keep resource',
  );
  const external = await fixture(
    homePath,
    'outside/SKILL.md',
    'keep external file',
  );
  const trashTarget = testInfo.outputPath('trash');
  await mkdir(trashTarget);
  const paths = [
    [shared, path.join(trashTarget, 'shared.md')],
    [cursor, path.join(trashTarget, 'cursor.md')],
  ] as const;
  await desktop.evaluate(
    ({ BrowserWindow, dialog, shell }, { project, paths }) => {
      BrowserWindow.getAllWindows().at(0)?.setSize(400, 430);
      dialog.showOpenDialog = () =>
        Promise.resolve({ canceled: false, filePaths: [project] });
      const destinations = new Map(paths);
      shell.trashItem = async (file) => {
        const target = destinations.get(file);
        if (!target) throw new Error('Unexpected test removal target');
        await process.getBuiltinModule('node:fs/promises').rename(file, target);
      };
    },
    { project, paths },
  );
  await page
    .getByRole('button', { name: 'Подключить папку', exact: true })
    .click();
  await expect(record(page, 'schema-review')).toHaveCount(4);
  await chooseEditor(page, 'Codex');
  await expect(record(page, 'schema-review')).toHaveCount(1);
  const sheet = await inspect(page, 'schema-review');
  const trigger = sheet.getByRole('button', {
    name: 'Удалить скилл',
    exact: true,
  });
  const dialog = page.getByRole('alertdialog', {
    name: 'Удалить schema-review',
  });
  await trigger.press('Enter');
  await expect(
    dialog.getByRole('button', { name: 'Отмена', exact: true }),
  ).toBeFocused();
  await expect(dialog.getByRole('checkbox')).toHaveCount(4);
  await page.screenshot({
    path: testInfo.outputPath('choose-skill-files.png'),
    scale: 'css',
  });
  await expect(
    dialog.getByRole('button', { name: 'В корзину' }),
  ).toBeDisabled();
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(trigger).toBeFocused();
  expect(await readFile(cursor, 'utf8')).toBe(skillBody);

  await page.keyboard.press('Enter');
  const common = dialog.getByRole('checkbox', {
    name: /Codex, Cursor.+~\/.agents\//u,
  });
  const picked = dialog.getByRole('checkbox', { name: /~\/\.cursor\/skills/u });
  const outdated = dialog.getByRole('checkbox', {
    name: /~\/\.claude\/skills/u,
  });
  await common.check();
  await picked.check();
  await outdated.check();
  await rm(stale);
  await symlink(external, stale, 'file');
  const confirm = dialog.getByRole('button', { name: 'В корзину' });
  await expect(confirm).toBeInViewport({ ratio: 1 });
  await page.screenshot({
    path: testInfo.outputPath('remove-skill-narrow.png'),
    animations: 'disabled',
  });
  await desktop.evaluate(({ BrowserWindow }) => {
    BrowserWindow.getAllWindows().at(0)?.setSize(920, 650);
  });
  await expect.poll(() => page.evaluate(() => window.innerWidth)).toBe(920);
  const selectionBounds = await dialog.boundingBox();
  const confirmationBounds = await confirm.boundingBox();
  expect(selectionBounds).not.toBeNull();
  expect(confirmationBounds).not.toBeNull();
  await confirm.click();
  await expect(dialog.getByText('В корзине', { exact: true })).toHaveCount(2);
  await expect(
    dialog.getByText('Файл изменился или недоступен', { exact: true }),
  ).toBeVisible();
  const done = dialog.getByRole('button', { name: 'Готово', exact: true });
  await expect(done).toBeFocused();
  expect(await dialog.boundingBox()).toEqual(selectionBounds);
  expect((await done.boundingBox())?.y).toBe(confirmationBounds?.y);
  await page.screenshot({
    path: testInfo.outputPath('remove-skill-result.png'),
    animations: 'disabled',
  });

  await page.keyboard.press('Enter');
  await expect(dialog).toBeHidden();
  await expect(sheet).toBeHidden();
  await expect(page.getByRole('textbox')).toBeFocused();
  await expect(record(page, 'schema-review')).toHaveCount(0);
  await chooseEditor(page, 'Cursor');
  await expect(record(page, 'schema-review')).toHaveCount(1);
  expect(await readFile(remaining, 'utf8')).toBe(skillBody);
  expect(await readFile(support, 'utf8')).toBe('keep resource');
  expect(await readFile(external, 'utf8')).toBe('keep external file');
  expect(await readFile(path.join(trashTarget, 'cursor.md'), 'utf8')).toBe(
    skillBody,
  );
  await expect(stat(shared)).rejects.toHaveProperty('code', 'ENOENT');
  await expect(stat(cursor)).rejects.toHaveProperty('code', 'ENOENT');
});

test('refreshes the gallery and keeps its inspector reachable in a narrow window', async ({
  desktop,
  home,
}, testInfo) => {
  const page = await desktop.firstWindow();
  await page.waitForURL('toolroom://app/', { waitUntil: 'load' });
  await page.clock.install();
  await desktop.evaluate(async ({ BrowserWindow }) => {
    const window = BrowserWindow.getAllWindows().at(0);
    if (!window) throw new Error('Missing Electron window');
    await window.loadURL('toolroom://app/');
  });
  await skipGuide(page);
  await inspect(page, 'browser');
  await fixture(
    home,
    '.codex/agents/new-agent.toml',
    'name = "new-agent"\ndescription = "Checks future changes"\n',
  );
  await fixture(
    home,
    '.agents/skills/schema-review/SKILL.md',
    '---\nname: schema-review\ndescription: Updated schema description\n---\n',
  );
  await rm(path.join(home, '.codex/config.toml'));
  await desktop.evaluate(() => {
    const now = Date.now.bind(Date);
    Date.now = () => now() + 30_000;
  });
  await page.clock.fastForward(30_000);
  await expect(
    page.getByRole('dialog', { name: 'Запись не найдена' }),
  ).toBeVisible();
  await page.keyboard.press('Escape');
  const search = page.getByRole('textbox', {
    name: 'Поиск по имени, описанию или пути',
  });
  await expect(search).toBeFocused();
  await expect(record(page, 'new-agent')).toBeVisible();
  await expect(
    page.getByText('Updated schema description', { exact: true }),
  ).toBeVisible();
  await expect(record(page, 'browser')).toHaveCount(0);

  await desktop.evaluate(({ BrowserWindow }) => {
    const window = BrowserWindow.getAllWindows().at(0);
    if (!window) throw new Error('Missing Electron window');
    window.setContentSize(400, 430);
  });
  await page.keyboard.press('Control+f');
  await expect(search).toBeFocused();
  await search.fill('future changes');
  const sheet = await inspect(page, 'new-agent');
  await expect(sheet.getByText('Checks future changes')).toBeVisible();
  await expect(
    sheet.getByRole('button', { name: 'Закрыть', exact: true }),
  ).toBeInViewport();

  const viewport = await page.evaluate(() => ({
    width: window.innerWidth,
    scrollWidth: document.documentElement.scrollWidth,
  }));
  expect(viewport.width).toBe(400);
  expect(viewport.scrollWidth).toBe(viewport.width);
  await page.screenshot({
    path: testInfo.outputPath('gallery-narrow-inspector.png'),
  });
  await closeInspection(page, 'new-agent');
});

test('uses the display width for additional card columns and keeps their width when filtering', async ({
  desktop,
}, testInfo) => {
  const page = await desktop.firstWindow();
  await skipGuide(page);
  await expect(record(page, 'schema-review')).toBeVisible();
  const results = page
    .getByRole('tabpanel', { name: 'Все', exact: true })
    .locator('[aria-busy]');

  async function measure(width: number) {
    await page.setViewportSize({ width, height: 750 });
    await expect.poll(() => page.evaluate(() => window.innerWidth)).toBe(width);
    return results.evaluate((grid) => {
      const rect = grid.getBoundingClientRect();
      return {
        columns: window.getComputedStyle(grid).gridTemplateColumns.split(/\s+/u)
          .length,
        left: rect.left,
        right: window.innerWidth - rect.right,
      };
    });
  }

  const regular = await measure(1040);
  const wide = await measure(1800);
  expect(wide.columns).toBeGreaterThan(regular.columns);
  expect(wide.left).toBeLessThanOrEqual(32);
  expect(wide.right).toBeLessThanOrEqual(48);

  await page.getByRole('button', { name: /^Сортировка:/u }).click();
  await page.getByRole('menuitemradio', { name: 'Сначала старые' }).click();
  await expect(results.getByRole('button').first()).toHaveText('schema-review');
  const before = await record(page, 'schema-review')
    .locator('xpath=ancestor::*[@data-slot="card"]')
    .boundingBox();
  await page.getByRole('textbox').fill('schema-review');
  await expect(results.getByRole('button')).toHaveCount(1);
  const after = await record(page, 'schema-review')
    .locator('xpath=ancestor::*[@data-slot="card"]')
    .boundingBox();
  expect(before).not.toBeNull();
  expect(after?.width).toBe(before?.width);

  await page.getByRole('textbox').clear();
  await measure(732);
  const header = await page.evaluate(() => ({
    navigation: document
      .querySelector('[aria-label="Разделы приложения"]')
      ?.getBoundingClientRect().bottom,
    search: document.querySelector('header input')?.getBoundingClientRect().top,
    width: document.documentElement.scrollWidth,
  }));
  expect(header.navigation).toBeDefined();
  expect(header.search).toBeGreaterThanOrEqual(header.navigation ?? 0);
  expect(header.width).toBe(732);
  await page.screenshot({
    path: testInfo.outputPath('gallery-intermediate.png'),
  });
});

test('opens the optional guide with two working actions and remembers dismissal', async ({
  desktop,
  home,
}, testInfo) => {
  const page = await desktop.firstWindow();
  const walkthrough = guide(page);
  const attachment = walkthrough.getByRole('button', {
    name: /^Подключить проект/u,
  });
  const chooseScope = walkthrough.getByRole('button', {
    name: /^Выбрать редактор/u,
  });
  await expect(attachment).toBeVisible();
  await expect(chooseScope).toBeVisible();
  await expect(
    walkthrough.getByRole('heading', { name: 'Первые шаги' }),
  ).toBeFocused();
  await expect(
    page.getByRole('button', { name: 'Подключить папку', exact: true }),
  ).toBeInViewport();
  await expect(record(page, 'local-kilo')).toBeVisible();
  await expect(record(page, 'release-note')).toBeVisible();
  await page.evaluate(async () => {
    await document.fonts.ready;
  });
  await page.screenshot({
    path: testInfo.outputPath('guide-wide.png'),
    animations: 'disabled',
  });

  await desktop.evaluate(({ BrowserWindow, dialog }) => {
    BrowserWindow.getAllWindows().at(0)?.setContentSize(400, 430);
    dialog.showOpenDialog = () =>
      Promise.resolve({ canceled: true, filePaths: [] });
  });
  await expect(attachment).toBeInViewport({ ratio: 1 });
  await expect(chooseScope).toBeInViewport({ ratio: 1 });
  await expect(walkthrough).not.toHaveCSS(
    'background-color',
    'rgba(0, 0, 0, 0)',
  );
  expect(
    await page
      .getByRole('textbox', { name: 'Поиск по имени, описанию или пути' })
      .evaluate((input) => {
        const rect = input.getBoundingClientRect();
        return (
          document.elementFromPoint(
            rect.left + rect.width / 2,
            rect.top + rect.height / 2,
          ) === input
        );
      }),
  ).toBe(true);
  await page.keyboard.press('Tab');
  await expect(attachment).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(attachment).toHaveAttribute('aria-disabled', 'false');
  await expect(walkthrough).toBeInViewport({ ratio: 1 });
  await page.screenshot({
    path: testInfo.outputPath('guide-narrow.png'),
    animations: 'disabled',
  });
  await page.keyboard.press('Tab');
  await expect(chooseScope).toBeFocused();
  await page.keyboard.press('Enter');
  const codex = page.getByRole('menuitemradio', { name: 'Codex', exact: true });
  await expect(codex).toBeVisible();
  await codex.press('Enter');
  await expect(walkthrough).toBeHidden();
  await expect(
    page.getByRole('button', { name: 'Редактор: Codex' }),
  ).toBeFocused();
  await expect(record(page, 'local-kilo')).toHaveCount(0);

  const profile = testInfo.outputPath('profile');
  await expect
    .poll(() =>
      stat(path.join(profile, 'catalogue-guide-dismissed-v2')).then(
        (info) => info.isDirectory(),
        () => false,
      ),
    )
    .toBe(true);
  await desktop.close();
  const reopened = await launchDesktop(home, profile);
  try {
    const existing = await reopened.firstWindow();
    await expect(record(existing, 'local-kilo')).toBeVisible();
    await expect(guide(existing)).toHaveCount(0);
    const replay = existing.getByRole('button', { name: 'Гайд', exact: true });
    await replay.press('Enter');
    await expect(
      guide(existing).getByRole('heading', { name: 'Первые шаги' }),
    ).toBeFocused();
    await existing.keyboard.press('Escape');
    await expect(guide(existing)).toHaveCount(0);
    await expect(replay).toBeFocused();
  } finally {
    await reopened.close();
  }
});

test('shows updates and origin filters in the catalogue and opens the installed source', async ({
  desktop,
}, testInfo) => {
  const page = await desktop.firstWindow();
  await skipGuide(page);
  const opened = testInfo.outputPath('opened-source.txt');
  await desktop.evaluate(({ shell }, log) => {
    shell.openExternal = async (url) => {
      await process
        .getBuiltinModule('node:fs/promises')
        .appendFile(log, `${url}\n`);
    };
    globalThis.fetch = (target) => {
      if (
        !(target instanceof URL) ||
        target.href !==
          'https://api.github.com/repos/toolroom-fixture/design/git/trees/HEAD?recursive=1'
      ) {
        return Promise.resolve(new Response('', { status: 404 }));
      }
      return Promise.resolve(
        Response.json({
          sha: 'e'.repeat(40),
          truncated: false,
          tree: [
            { path: 'skills/schema-review', type: 'tree', sha: 'b'.repeat(40) },
            {
              path: 'skills/schema-review/SKILL.md',
              type: 'blob',
              sha: 'd'.repeat(40),
            },
          ],
        }),
      );
    };
  }, opened);
  await expect(record(page, 'release-note')).toBeVisible();
  await desktop.evaluate(({ BrowserWindow }) => {
    BrowserWindow.getAllWindows().at(0)?.setSize(400, 430);
  });
  await expect.poll(() => page.evaluate(() => window.innerWidth)).toBe(400);
  const updates = page.getByRole('tab', { name: 'Обновления', exact: true });
  await updates.click();
  await expect(record(page, 'schema-review')).toBeVisible();
  await expect(record(page, 'release-note')).toHaveCount(0);
  await expect(record(page, 'browser')).toHaveCount(0);
  await expect(
    page.getByText('Есть обновление', { exact: true }),
  ).toBeVisible();
  const check = page.getByRole('button', {
    name: 'Проверить обновления',
    exact: true,
  });
  await expect(check).toHaveText('Проверить');
  await expect(check.locator('svg')).toBeVisible();
  const bounds = await check.evaluate((button) => {
    const { left, right, top, bottom } = button.getBoundingClientRect();
    return { left, right, top, bottom, width: innerWidth, height: innerHeight };
  });
  await testInfo.attach('narrow-update-action', {
    body: JSON.stringify(bounds),
    contentType: 'application/json',
  });
  expect(bounds.left).toBeGreaterThanOrEqual(0);
  expect(bounds.right).toBeLessThanOrEqual(bounds.width);
  await check.scrollIntoViewIfNeeded();
  await expect(check).toBeInViewport({ ratio: 1 });
  await desktop.evaluate(({ BrowserWindow }) => {
    BrowserWindow.getAllWindows().at(0)?.setSize(1040, 720);
  });
  await expect.poll(() => page.evaluate(() => window.innerWidth)).toBe(1040);
  await page.screenshot({
    path: testInfo.outputPath('skill-manager.png'),
    animations: 'disabled',
    scale: 'css',
  });
  await page.getByRole('tab', { name: 'Все', exact: true }).click();
  await expect(record(page, 'release-note')).toBeVisible();
  await expect(record(page, 'schema-review')).toHaveAccessibleDescription(
    'Есть обновление',
  );
  await page.getByRole('tab', { name: 'Скиллы', exact: true }).click();
  const origins = page.getByRole('group', { name: 'Происхождение скиллов' });
  const installed = origins.getByRole('button', {
    name: 'Установленные',
    exact: true,
  });
  const own = origins.getByRole('button', { name: 'Свои', exact: true });
  await expect(own).toBeVisible();
  await installed.click();
  await expect(installed).toHaveAttribute('aria-pressed', 'true');
  await expect(record(page, 'release-note')).toHaveCount(0);
  await expect(record(page, 'schema-review')).toBeVisible();
  const details = await inspect(page, 'schema-review');
  const repo = details.getByRole('link', {
    name: 'toolroom-fixture/design',
    exact: true,
  });
  await expect(repo).toHaveAttribute(
    'href',
    'https://github.com/toolroom-fixture/design',
  );
  await repo.press('Enter');
  await expect
    .poll(async () => readFile(opened, 'utf8'))
    .toBe('https://github.com/toolroom-fixture/design\n');
  await expect(page).toHaveURL('toolroom://app/');
  await expect(
    details.getByText('~/.agents/.skill-lock.json', { exact: true }),
  ).toBeVisible();
  await expect(
    details.getByText('Есть обновление', { exact: true }),
  ).toBeVisible();
  await page.screenshot({
    path: testInfo.outputPath('skill-detail.png'),
    animations: 'disabled',
    scale: 'css',
  });
  await closeInspection(page, 'schema-review');
  await origins
    .getByRole('button', { name: 'Без источника', exact: true })
    .click();
  const author = await inspect(page, 'release-note');
  await author.getByRole('button', { name: 'Отметить как свой' }).click();
  await expect(author.getByText('Отмечен как свой')).toBeVisible();
  await page.keyboard.press('Escape');
  await own.press('Enter');
  await expect(own).toHaveAttribute('aria-pressed', 'true');
  await expect(record(page, 'release-note')).toBeVisible();
  await expect(record(page, 'schema-review')).toHaveCount(0);
});

test('updates a checked skill after confirmation and keeps its previous package', async ({
  desktop,
  home,
}, testInfo) => {
  const page = await desktop.firstWindow();
  await skipGuide(page);
  const root = path.join(home, '.agents/skills/schema-review');
  const definition = path.join(root, 'SKILL.md');
  const previous = await readFile(definition, 'utf8');
  await fixture(root, 'references/local.md', 'Local notes');
  const version =
    '---\nname: schema-review\ndescription: Новая версия схемы.\n---\n';
  await desktop.evaluate(({ dialog, BrowserWindow }, markdown) => {
    let confirmations = 0;
    dialog.showMessageBox = () =>
      Promise.resolve({ response: confirmations++, checkboxChecked: false });
    BrowserWindow.getAllWindows().at(0)?.setSize(400, 430);
    const parent = 'skills/schema-review';
    const commit = 'c'.repeat(40);
    const digest = 'e'.repeat(40);
    const assets: Record<string, string> = {
      [`${parent}/SKILL.md`]: markdown,
      [`${parent}/references/upstream.md`]: 'Upstream reference',
    };
    const crypto = process.getBuiltinModule('node:crypto');
    globalThis.fetch = (target) => {
      if (!(target instanceof URL)) throw new Error('Expected a URL');
      if (target.pathname.endsWith('/commits/HEAD'))
        return Promise.resolve(
          Response.json({ sha: commit, commit: { tree: { sha: digest } } }),
        );
      if (target.pathname.includes('/git/trees/'))
        return Promise.resolve(
          Response.json({
            sha: digest,
            truncated: false,
            tree: [
              { path: parent, type: 'tree', sha: 'b'.repeat(40) },
              ...Object.entries(assets).map(([file, content]) => {
                const size = Buffer.byteLength(content);
                const sha = crypto
                  .createHash('sha1')
                  .update(`blob ${String(size)}\0`)
                  .update(content)
                  .digest('hex');
                return { path: file, sha, size, type: 'blob', mode: '100644' };
              }),
            ],
          }),
        );
      const prefix = `/toolroom-fixture/design/${commit}/`;
      const content =
        target.hostname === 'raw.githubusercontent.com'
          ? assets[target.pathname.slice(prefix.length)]
          : undefined;
      return Promise.resolve(
        content === undefined
          ? new Response('', { status: 404 })
          : new Response(content),
      );
    };
  }, version);

  await page.getByRole('tab', { name: 'Обновления', exact: true }).click();
  const details = await inspect(page, 'schema-review');
  const update = details.getByRole('button', { name: 'Обновить', exact: true });
  await expect(update).toBeInViewport({ ratio: 1 });
  await page.screenshot({
    path: testInfo.outputPath('skill-update-action.png'),
    animations: 'disabled',
    scale: 'css',
  });
  await update.press('Enter');
  await expect(update).toBeEnabled();
  expect(await readFile(definition, 'utf8')).toBe(previous);
  await update.press('Enter');
  await expect(
    details.getByRole('button', { name: 'Обновлено', exact: true }),
  ).toBeDisabled();
  await expect(
    details.getByText('Источник без изменений', { exact: true }),
  ).toBeVisible();
  expect(await readFile(definition, 'utf8')).toBe(version);
  expect(
    await readFile(path.join(root, 'references/upstream.md'), 'utf8'),
  ).toBe('Upstream reference');
  const backup = await details
    .getByText(/Резервная копия/u)
    .locator('code')
    .innerText();
  expect(await readFile(path.join(backup, 'SKILL.md'), 'utf8')).toBe(previous);
  expect(await readFile(path.join(backup, 'references/local.md'), 'utf8')).toBe(
    'Local notes',
  );
  const updatedLock = await readFile(
    path.join(home, '.agents/.skill-lock.json'),
    'utf8',
  );
  expect(updatedLock).toContain('b'.repeat(40));
});

test('auto-updates a GitHub skill across providers and preserves an edited copy', async ({
  desktop,
  home,
  project,
}, testInfo) => {
  const page = await desktop.firstWindow();
  await skipGuide(page);
  const autoUpdates = page.getByRole('button', { name: 'Автообновления' });
  const activity = page.getByRole('contentinfo');
  await expect(autoUpdates).toHaveAccessibleName('Автообновления, включено 0');
  const installedFolder = '.agents/skills/schema-review';
  const source = path.join(home, installedFolder, 'SKILL.md');
  const before = await readFile(source, 'utf8');
  await fixture(
    home,
    `${installedFolder}/references/notes.md`,
    'Original notes',
  );
  await fixture(home, '.claude/skills/schema-review/SKILL.md', before);
  await fixture(
    home,
    '.claude/skills/schema-review/references/notes.md',
    'Original notes',
  );
  const unrelated = await fixture(
    home,
    '.roo/skills/schema-review/SKILL.md',
    before,
  );
  await fixture(
    home,
    '.roo/skills/schema-review/references/notes.md',
    'A different skill',
  );
  const projectDefinition = await fixture(
    project,
    `${installedFolder}/SKILL.md`,
    before,
  );
  await fixture(
    project,
    `${installedFolder}/references/notes.md`,
    'Original notes',
  );
  await fixture(
    project,
    'skills-lock.json',
    JSON.stringify({
      version: 2,
      skills: {
        'schema-review': {
          sourceType: 'github',
          source: 'toolroom-fixture/design',
          skillPath: 'skills/schema-review/SKILL.md',
          commit: 'd'.repeat(40),
        },
      },
    }),
  );

  const marker = testInfo.outputPath('auto-fetch-started');
  const after =
    '---\nname: schema-review\ndescription: Автоматически обновлённая версия.\n---\n';
  await desktop.evaluate(
    ({ dialog, BrowserWindow }, options) => {
      dialog.showOpenDialog = () =>
        Promise.resolve({ canceled: false, filePaths: [options.project] });
      BrowserWindow.getAllWindows().at(0)?.setSize(400, 430);
      const parent = 'skills/schema-review';
      const latestCommit = 'c'.repeat(40);
      const treeHash = 'e'.repeat(40);
      const contents: Record<string, string> = {
        [`${parent}/SKILL.md`]: options.after,
        [`${parent}/references/notes.md`]: 'Upstream notes',
      };
      const original: Record<string, string> = {
        [`${parent}/SKILL.md`]: options.before,
        [`${parent}/references/notes.md`]: 'Original notes',
      };
      const crypto = process.getBuiltinModule('node:crypto');
      const filesystem = process.getBuiltinModule('node:fs/promises');
      const ready = new Promise<void>((resolve) => {
        process.once('toolroom-fixture-release', resolve);
      });
      const notesReady = new Promise<void>((resolve) => {
        process.once('toolroom-fixture-release-notes', resolve);
      });
      globalThis.fetch = async (target, request) => {
        if (!(target instanceof URL)) throw new Error('Expected a URL');
        if (target.pathname.endsWith('/commits/HEAD')) {
          await filesystem.writeFile(options.marker, 'ready');
          await Promise.race([
            ready,
            new Promise<void>((resolve) => {
              const signal = request?.signal;
              if (signal?.aborted) resolve();
              else
                signal?.addEventListener(
                  'abort',
                  () => {
                    resolve();
                  },
                  { once: true },
                );
            }),
          ]);
          return Response.json({
            sha: latestCommit,
            commit: { tree: { sha: treeHash } },
          });
        }
        if (target.pathname.includes('/git/trees/')) {
          const personal = target.pathname.endsWith('a'.repeat(40));
          const previous = personal || target.pathname.endsWith('d'.repeat(40));
          const entries = Object.entries(previous ? original : contents);
          return Response.json({
            sha: personal ? 'a'.repeat(40) : treeHash,
            truncated: false,
            tree: [
              ...(!personal
                ? [
                    {
                      path: parent,
                      type: 'tree',
                      sha: (previous ? 'a' : 'b').repeat(40),
                    },
                  ]
                : []),
              ...entries.map(([file, text]) => {
                const size = Buffer.byteLength(text);
                const sha = crypto.hash(
                  'sha1',
                  `blob ${String(size)}\0${text}`,
                );
                return {
                  path: personal ? file.slice(parent.length + 1) : file,
                  sha,
                  size,
                  type: 'blob',
                  mode: '100644',
                };
              }),
            ],
          });
        }
        const asset =
          contents[target.pathname.split(`/${latestCommit}/`)[1] ?? ''];
        if (target.pathname.endsWith('/references/notes.md')) await notesReady;
        return asset === undefined
          ? new Response(null, { status: 404 })
          : new Response(asset);
      };
    },
    { project, marker, before, after },
  );
  await page
    .getByRole('button', { name: 'Подключить папку', exact: true })
    .click();
  await expect(record(page, 'project-review')).toBeVisible();
  const copied = await page.evaluate(async () => {
    const api = (window as Window & { toolroom?: ToolroomApi }).toolroom;
    if (!api) throw new Error('Missing desktop bridge');
    const snapshot = await api.getCatalogue();
    const source = snapshot.entries.find(
      (entry) => entry.sourcePath === '~/.agents/skills/schema-review/SKILL.md',
    );
    if (!source) throw new Error('Missing fixture skill');
    return api.copySkill(
      { id: source.id, sourceRevision: source.sourceRevision },
      { provider: 'cursor', scope: 'home' },
    );
  });
  expect(copied.state).toBe('copied');
  const copyFolder = path.join(home, '.cursor/skills/schema-review');
  const search = page.getByRole('textbox', {
    name: 'Поиск по имени, описанию или пути',
  });
  await search.fill('~/.agents/skills/schema-review/SKILL.md');
  const details = await inspect(page, 'schema-review');
  const setting = details.getByRole('switch', {
    name: 'Автообновление',
    exact: true,
  });
  await expect(setting).toBeInViewport({ ratio: 1 });
  await setting.press('Space');
  await expect(setting).toBeChecked();
  await expect
    .poll(() => readFile(marker, 'utf8').catch(() => undefined))
    .toBe('ready');
  const checking = details.getByRole('progressbar', {
    name: 'Проверяем версию',
  });
  await expect(checking).toBeVisible();
  await expect(checking).not.toHaveAttribute('value', /\d/u);
  await closeInspection(page, 'schema-review');
  await expect(autoUpdates).toHaveAccessibleName('Автообновления, включено 1');
  await page.getByRole('tab', { name: 'Маркетплейс', exact: true }).click();
  await expect(
    activity.getByRole('progressbar', { name: 'Проверяем версию' }),
  ).toBeInViewport({ ratio: 1 });
  await writeFile(
    path.join(copyFolder, 'references/notes.md'),
    'My local change',
  );
  await desktop.evaluate(() => {
    const events: NodeJS.EventEmitter = process;
    events.emit('toolroom-fixture-release');
  });
  const downloading = activity.getByRole('progressbar', {
    name: 'Загружаем файлы',
  });
  await expect(downloading).toHaveAttribute('max', '2');
  await expect(downloading).toHaveAttribute('value', '1');
  await page.screenshot({
    path: testInfo.outputPath('update-progress-marketplace.png'),
    animations: 'disabled',
  });
  await page.getByRole('tab', { name: 'Библиотека', exact: true }).click();
  await autoUpdates.click();
  const manager = page.getByRole('dialog', { name: 'Автообновления' });
  await expect(
    manager.getByRole('progressbar', { name: 'Загружаем файлы' }),
  ).toHaveAttribute('value', '1');
  await manager.getByRole('button', { name: 'Закрыть' }).click();
  await inspect(page, 'schema-review');
  await setting.focus();
  await desktop.evaluate(() => {
    const events: NodeJS.EventEmitter = process;
    events.emit('toolroom-fixture-release-notes');
  });
  await expect(
    details.getByText('Обновлены доступные папки. Некоторые пропущены'),
  ).toBeVisible({ timeout: 12_000 });
  await expect(details.getByText('Связанные папки (4)')).toBeVisible();
  await expect(
    details.getByText('Автоматически обновлённая версия.'),
  ).toBeVisible();
  await expect(setting).toBeFocused();
  await page.screenshot({
    path: testInfo.outputPath('skill-auto-update-narrow.png'),
    animations: 'disabled',
  });
  const healthyCopies = [
    source,
    projectDefinition,
    path.join(home, '.claude/skills/schema-review/SKILL.md'),
  ];
  expect(
    await Promise.all(healthyCopies.map((file) => readFile(file, 'utf8'))),
  ).toEqual([after, after, after]);
  expect(
    await readFile(path.join(copyFolder, 'references/notes.md'), 'utf8'),
  ).toBe('My local change');
  expect(await readFile(unrelated, 'utf8')).toBe(before);

  await closeInspection(page, 'schema-review');
  await expect(
    activity.getByText('Обновлены доступные папки. Некоторые пропущены'),
  ).toBeVisible();
  await autoUpdates.click();
  await expect(manager.getByText(/Следующая проверка/u)).toBeVisible();
  const managerSearch = manager.getByRole('textbox', {
    name: 'Поиск скиллов с автообновлением',
  });
  await expect(managerSearch).toBeFocused();
  const enabledFilter = manager.getByRole('button', {
    name: 'Включены',
    exact: true,
  });
  await enabledFilter.press('Space');
  const managedSkill = manager.getByRole('switch', {
    name: 'Автообновление для schema-review',
  });
  await expect(managedSkill).toBeChecked();
  await expect(managedSkill).toBeInViewport({ ratio: 1 });
  await expect(manager.getByRole('switch')).toHaveCount(1);
  await page.screenshot({
    path: testInfo.outputPath('skill-auto-manager-narrow.png'),
    animations: 'disabled',
  });
  await managerSearch.fill('неизвестный репозиторий');
  await expect(managedSkill).toBeHidden();
  await managerSearch.fill('toolroom-fixture/design');
  await expect(managedSkill).toBeVisible();
  await managerSearch.press('Escape');
  await expect(manager).toBeHidden();
  await expect(autoUpdates).toBeFocused();

  const profile = await desktop.evaluate(({ app }) => app.getPath('userData'));
  await desktop.close();
  const reopened = await launchDesktop(home, profile);
  try {
    const next = await reopened.firstWindow();
    const nextAutoUpdates = next.getByRole('button', {
      name: 'Автообновления',
    });
    await expect(nextAutoUpdates).toHaveAccessibleName(
      'Автообновления, включено 1',
    );
    const pendingMarker = testInfo.outputPath('auto-disable-pending');
    await reopened.evaluate((_electron, checkMarker) => {
      const filesystem = process.getBuiltinModule('node:fs/promises');
      const release = new Promise<void>((resolve) => {
        process.once('toolroom-fixture-disable-release', resolve);
      });
      globalThis.fetch = async () => {
        await filesystem.writeFile(checkMarker, 'ready');
        await Promise.race([
          release,
          new Promise<void>((resolve) => {
            const timer = setTimeout(resolve, 8000);
            timer.unref();
          }),
        ]);
        return new Response(null, { status: 503 });
      };
    }, pendingMarker);
    await nextAutoUpdates.click();
    const nextManager = next.getByRole('dialog', { name: 'Автообновления' });
    const nextManagedSkill = nextManager.getByRole('switch', {
      name: 'Автообновление для schema-review',
    });
    await expect(nextManagedSkill).toBeChecked();
    await nextManagedSkill.press('Space');
    await expect(nextManagedSkill).not.toBeChecked();
    await expect(nextManagedSkill).toBeFocused();
    await nextManagedSkill.press('Space');
    await expect(nextManagedSkill).toBeChecked();
    await expect
      .poll(() => readFile(pendingMarker, 'utf8').catch(() => undefined))
      .toBe('ready');
    await nextManagedSkill.press('Space');
    await expect(nextManagedSkill).toHaveAttribute('aria-busy', 'true');
    const nextEnabledFilter = nextManager.getByRole('button', {
      name: 'Включены',
      exact: true,
    });
    await nextEnabledFilter.press('Space');
    await nextEnabledFilter.press('Tab');
    await expect(nextManagedSkill).toBeFocused();
    await reopened.evaluate(() => {
      const events: NodeJS.EventEmitter = process;
      events.emit('toolroom-fixture-disable-release');
    });
    await expect(nextManagedSkill).toHaveCount(0);
    const nextSearch = nextManager.getByRole('textbox', {
      name: 'Поиск скиллов с автообновлением',
    });
    await expect(nextSearch).toBeFocused();
    await nextSearch.press('Escape');
    await expect(nextManager).toBeHidden();
    await expect(nextAutoUpdates).toHaveAccessibleName(
      'Автообновления, включено 0',
    );
    await expect(
      next.getByRole('contentinfo').getByText('Автообновление отменено'),
    ).toBeVisible();
    await next
      .getByRole('textbox', { name: 'Поиск по имени, описанию или пути' })
      .fill('~/.claude/skills/schema-review/SKILL.md');
    const copyDetails = await inspect(next, 'schema-review');
    const copySetting = copyDetails.getByRole('switch', {
      name: 'Автообновление',
      exact: true,
    });
    await expect(copySetting).not.toBeChecked();
  } finally {
    await reopened.close();
  }
});

test('copies local skill packages to a personal provider and an attached project', async ({
  desktop,
  home,
  project,
}, testInfo) => {
  const page = await desktop.firstWindow();
  await skipGuide(page);
  const downloaded = await fixture(
    home,
    '.agents/skills/schema-review/references/api.md',
    'Packaged reference',
  );
  await desktop.evaluate(({ dialog }, directory) => {
    dialog.showOpenDialog = () =>
      Promise.resolve({ canceled: false, filePaths: [directory] });
  }, project);
  await page
    .getByRole('button', { name: 'Подключить папку', exact: true })
    .click();
  await expect(record(page, 'project-review')).toBeVisible();
  const details = await inspect(page, 'schema-review');
  const copy = details.getByRole('button', { name: 'Скопировать в провайдер' });
  await desktop.evaluate(({ BrowserWindow }) => {
    BrowserWindow.getAllWindows().at(0)?.setSize(400, 430);
  });
  await expect.poll(() => page.evaluate(() => window.innerWidth)).toBe(400);
  await copy.press('Enter');
  const picker = page.getByRole('dialog', { name: 'Скопировать в провайдер' });
  const provider = picker.getByLabel('Провайдер');
  await expect(provider).toBeFocused();
  await expectAlignedSelect(provider);
  await provider.press('ArrowDown');
  const providerList = page.getByRole('listbox', { name: 'Провайдер' });
  await expect(providerList).toBeVisible();
  await expect(
    providerList.getByRole('option', { selected: true }),
  ).toBeFocused();
  await providerList.evaluate(async (list) => {
    await Promise.allSettled(
      list.getAnimations().map(({ finished }) => finished),
    );
  });
  await page.mouse.click(8, 8);
  await expect(providerList).toBeHidden();
  await expect(picker).toBeVisible();
  await expect(provider).toBeFocused();
  await provider.press('ArrowDown');
  await expect(
    providerList.getByRole('option', { selected: true }),
  ).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(provider).toBeFocused();
  const copyBounds = await picker.boundingBox();
  if (!copyBounds) throw new Error('Expected the copy window');
  const backdropPoint = await page.evaluate(
    ({ x, width, y, height }) => ({
      x: x + width / 2,
      y: (y + height + innerHeight) / 2,
    }),
    copyBounds,
  );
  await expect
    .poll(() =>
      page.evaluate(
        ({ x, y }) =>
          document.elementFromPoint(x, y)?.getAttribute('data-slot'),
        backdropPoint,
      ),
    )
    .toBe('skill-copy-backdrop');
  await page.mouse.click(backdropPoint.x, backdropPoint.y);
  await expect(picker).toBeHidden();
  await expect(details).toBeVisible();
  await expect(copy).toBeFocused();
  await copy.press('Enter');
  await provider.press('ArrowDown');
  await expect(providerList).toBeVisible();
  await expect(
    providerList.getByRole('option', { selected: true }),
  ).toBeFocused();
  await page.keyboard.press('Home');
  await expect(
    providerList.getByRole('option', { name: 'Codex', exact: true }),
  ).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await expect(
    providerList.getByRole('option', { name: 'Cursor', exact: true }),
  ).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(provider).toHaveText('Cursor');
  const contained = await picker.evaluate((panel) => {
    const boundary = panel.getBoundingClientRect();
    return Array.from(panel.querySelectorAll('button')).every((control) => {
      const rect = control.getBoundingClientRect();
      return rect.left >= boundary.left && rect.right <= boundary.right;
    });
  });
  expect(contained).toBe(true);
  await expectAlignedSelect(picker.getByLabel('Куда добавить'));
  await provider.press('Space');
  await expect(providerList).toBeVisible();
  await expectInsideWindow(providerList);
  await page.screenshot({
    path: testInfo.outputPath('skill-copy-options.png'),
    scale: 'css',
  });
  await page.keyboard.press('Escape');
  await expect(provider).toBeFocused();
  await page.screenshot({
    path: testInfo.outputPath('skill-copy-dialog.png'),
    animations: 'disabled',
    scale: 'css',
  });
  await picker
    .getByRole('button', { name: 'Скопировать', exact: true })
    .click();
  await expect(
    details.getByText('Скилл скопирован.', { exact: true }),
  ).toBeVisible();
  await expect(copy).toBeFocused();
  const installed = path.join(
    home,
    '.cursor/skills/schema-review/references/api.md',
  );
  expect(await readFile(installed, 'utf8')).toBe(
    await readFile(downloaded, 'utf8'),
  );
  await copy.press('Enter');
  await chooseFieldOption(provider, 'Cursor');
  await picker
    .getByRole('button', { name: 'Скопировать', exact: true })
    .click();
  await expect(picker.getByRole('alert')).toHaveText(
    'В этой папке уже есть скилл с таким именем.',
  );
  await page.keyboard.press('Escape');
  await expect(copy).toBeFocused();
  await details.getByRole('button', { name: 'Закрыть', exact: true }).click();

  const own = await inspect(page, 'release-note');
  await own.getByRole('button', { name: 'Отметить как свой' }).click();
  await expect(own.getByText('Отмечен как свой')).toBeVisible();
  await own.getByRole('button', { name: 'Скопировать в провайдер' }).click();
  await chooseFieldOption(provider, 'VS Code / Copilot');
  const destination = picker.getByLabel('Куда добавить');
  await chooseFieldOption(destination, `Проект ${project}`);
  await expectAlignedSelect(destination);
  await expect(destination.locator('[data-slot="select-value"]')).toHaveCSS(
    'text-overflow',
    'ellipsis',
  );
  await picker
    .getByRole('button', { name: 'Скопировать', exact: true })
    .click();
  await expect(
    own.getByText('Скилл скопирован.', { exact: true }),
  ).toBeVisible();
  expect(
    await readFile(
      path.join(project, '.github/skills/release-note/SKILL.md'),
      'utf8',
    ),
  ).toContain('name: release-note');
});

test('filters by real provider origins and adds or disconnects a source using the desktop bridge', async ({
  desktop,
}, testInfo) => {
  const page = await desktop.firstWindow();
  await skipGuide(page);
  await page.getByRole('button', { name: 'Провайдер: Все провайдеры' }).click();
  await page
    .getByRole('menuitemradio', { name: 'Kilo Code', exact: true })
    .click();
  await chooseEditor(page, 'VS Code');
  await expect(record(page, 'release-note')).toHaveCount(0);
  const details = await inspect(page, 'local-kilo');
  await expect(
    details.getByText('Kilo Code (VS Code)', { exact: true }),
  ).toBeVisible();
  await expect(
    details.getByText('Kilo Code (Cursor)', { exact: true }),
  ).toBeVisible();
  await closeInspection(page, 'local-kilo');
  await chooseEditor(page, 'Все редакторы');

  const extra = testInfo.outputPath('external');
  const valid = await fixture(
    extra,
    'kilo.jsonc',
    '{"mcp":{"external-kilo":{"description":"Extra source"}}}',
  );
  const invalid = await fixture(
    extra,
    'auth.json',
    '{"mcp":{"never-discovered":{"description":"CANARY"}}}',
  );
  const trigger = page.getByRole('button', { name: 'Источники', exact: true });
  await trigger.click();
  const sources = page.getByRole('dialog', { name: 'Источники', exact: true });
  const provider = sources.getByRole('combobox', { name: 'Провайдер' });
  await expect(provider).toBeFocused();
  await expectAlignedSelect(provider);
  await chooseFieldOption(provider, 'Kilo Code');
  const add = sources.getByRole('button', {
    name: 'Добавить файл',
    exact: true,
  });
  await desktop.evaluate(({ dialog }, file) => {
    dialog.showOpenDialog = () =>
      Promise.resolve({ canceled: false, filePaths: [file] });
  }, invalid);
  await add.click();
  await expect(sources.getByRole('alert')).toContainText(
    'Выберите папку или файл настроек',
  );
  await desktop.evaluate(({ dialog }, file) => {
    dialog.showOpenDialog = () =>
      Promise.resolve({ canceled: false, filePaths: [file] });
  }, valid);
  await add.click();
  await expect(sources.getByText(valid, { exact: true })).toBeVisible();
  await expect(sources.getByRole('alert')).toHaveCount(0);
  await page.screenshot({
    path: testInfo.outputPath('source-sheet.png'),
    animations: 'disabled',
  });
  await page.mouse.click(8, 8);
  await expect(sources).toBeHidden();
  await expect(trigger).toBeFocused();
  await expect(record(page, 'external-kilo')).toBeVisible();
  await expect(record(page, 'never-discovered')).toHaveCount(0);

  await trigger.press('Enter');
  await sources
    .getByRole('button', { name: `Отключить ${valid}` })
    .press('Enter');
  await expect(
    sources.getByText('Дополнительных источников пока нет.'),
  ).toBeVisible();
  await expect(provider).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(record(page, 'external-kilo')).toHaveCount(0);
  expect((await stat(valid)).isFile()).toBe(true);
});

test('sorts and filters ClawHub, then installs the previewed publisher version', async ({
  desktop,
  home,
}, testInfo) => {
  const downloadLog = testInfo.outputPath('clawhub-downloads.txt');
  await desktop.evaluate(
    (_, { release, files, zip, downloadLog }) => {
      const upstream = globalThis.fetch;
      const { owner, slug, version } = release;
      const skill = {
        ownerHandle: owner,
        slug,
        displayName: 'Review kit',
        summary: 'Проверяет заметки к выпуску.',
        stats: { downloads: 800, stars: 24 },
        latestVersion: { version },
      };
      const separatePublisher = {
        ...skill,
        ownerHandle: 'another-team',
        displayName: 'Separate kit',
        stats: { downloads: 1040, stars: 8 },
      };
      const third = {
        ...skill,
        slug: 'third',
        displayName: 'Third result',
        stats: { downloads: 200, stars: 10 },
      };
      globalThis.fetch = async (input, init) => {
        if (!(input instanceof URL) || input.hostname !== 'clawhub.ai')
          return upstream(input, init);
        const { pathname, searchParams } = input;
        if (pathname === '/api/v1/search')
          return Response.json({
            results: [
              { ...separatePublisher, latestVersion: undefined, version: null },
              { ...skill, latestVersion: undefined, version: null },
            ],
          });
        if (pathname === '/api/v1/skills') {
          const order = searchParams.get('sort');
          const ranked =
            order === 'stars'
              ? [skill, third, separatePublisher]
              : [separatePublisher, skill, third];
          return Response.json(
            searchParams.has('cursor')
              ? { items: ranked.slice(2), nextCursor: null }
              : { items: ranked.slice(0, 2), nextCursor: 'next' },
          );
        }
        if (searchParams.get('ownerHandle') !== owner)
          return new Response(null, { status: 404 });
        if (pathname === `/api/v1/skills/${slug}`)
          return Response.json({
            owner: { handle: owner },
            skill: { slug },
            latestVersion: { version },
          });
        if (pathname === `/api/v1/skills/${slug}/versions/${version}`)
          return Response.json({
            skill: { slug },
            version: { version, files },
          });
        if (
          pathname !== '/api/v1/download' ||
          searchParams.get('slug') !== slug ||
          searchParams.get('version') !== version
        )
          return new Response(null, { status: 404 });
        await process
          .getBuiltinModule('node:fs/promises')
          .appendFile(downloadLog, `${owner}@${version}\n`);
        return new Response(Uint8Array.from(Buffer.from(zip, 'base64')));
      };
    },
    {
      release: clawHubRelease,
      files: clawHubManifest,
      zip: clawHubZip,
      downloadLog,
    },
  );

  const page = await desktop.firstWindow();
  await skipGuide(page);
  await desktop.evaluate(({ BrowserWindow }) => {
    BrowserWindow.getAllWindows().at(0)?.setSize(400, 560);
  });
  await page.getByRole('tab', { name: 'Маркетплейс', exact: true }).click();
  await page.getByRole('tab', { name: 'Скиллы', exact: true }).click();
  await chooseMarketSource(page, 'ClawHub');
  const results = page.getByRole('region', { name: 'Результаты поиска' });
  const cards = results.getByRole('heading', { level: 2 });
  await expect(cards).toHaveText(['Separate kit', 'Review kit']);
  const sort = results.getByRole('button', { name: /^Сортировка ClawHub:/u });
  await sort.press('Enter');
  await page.getByRole('menuitemradio', { name: 'По звёздам ClawHub' }).click();
  await expect(cards).toHaveText(['Review kit', 'Third result']);
  await results.getByRole('button', { name: 'Показать ещё' }).click();
  await expect(cards).toHaveText([
    'Review kit',
    'Third result',
    'Separate kit',
  ]);
  await sort.click();
  await page.getByRole('menuitemradio', { name: 'По скачиваниям' }).click();
  await expect(cards).toHaveText(['Separate kit', 'Review kit']);

  const thresholds = results.getByRole('button', { name: 'Пороги' });
  const editor = page.getByRole('dialog', { name: 'Пороги популярности' });
  const downloads = editor.getByRole('spinbutton', { name: 'Скачивания от' });
  const stars = editor.getByRole('spinbutton', { name: 'Звёзды от' });
  await thresholds.press('Enter');
  await expect(downloads).toBeFocused();
  await expectInsideWindow(editor);
  await stars.fill('100');
  await page.keyboard.press('Escape');
  await expect(editor).toBeHidden();
  await expect(thresholds).toBeFocused();
  await thresholds.click();
  await expect(stars).toHaveValue('');
  await stars.fill('100');
  await page.getByRole('textbox', { name: 'Поиск в маркетплейсе' }).click();
  await expect(editor).toBeHidden();
  await expect(cards).toHaveText(['Separate kit', 'Review kit']);

  await thresholds.click();
  await downloads.fill('500');
  await stars.fill('10');
  await editor.getByRole('button', { name: 'Применить' }).click();
  await expect(cards).toHaveText(['Review kit']);
  await expect(
    results.getByText('Скачивания от 500, Звёзды от 10'),
  ).toBeVisible();
  await thresholds.click();
  await editor.getByRole('button', { name: 'Сбросить' }).click();
  await expect(cards).toHaveText(['Separate kit', 'Review kit']);

  await desktop.evaluate(({ BrowserWindow }) => {
    BrowserWindow.getAllWindows().at(0)?.setSize(1040, 720);
  });
  await sort.click();
  await page.getByRole('menuitemradio', { name: 'По звёздам ClawHub' }).click();
  await marketSearch(page, 'kit');
  await expect(
    results.getByText('По результатам поиска ClawHub'),
  ).toBeVisible();
  await expect(cards).toHaveText(['Review kit', 'Separate kit']);

  const openInstall = results.getByRole('button', {
    name: 'Установить Review kit из fixture-team',
  });
  await openInstall.click();
  const panel = page.getByRole('complementary', { name: 'Сведения о пакете' });
  await expect(
    panel.getByText(clawHubRelease.version, { exact: true }),
  ).toBeVisible();
  await chooseFieldOption(
    panel.getByRole('combobox', { name: 'Провайдер' }),
    'Codex',
  );
  const preview = panel.getByRole('button', { name: 'Предпросмотр установки' });
  await preview.click();
  await expect(
    panel.getByText('refs/checklist.md', { exact: true }),
  ).toBeVisible();
  await panel.getByRole('button', { name: 'Отмена', exact: true }).click();
  const folder = path.join(home, '.agents/skills', clawHubRelease.slug);
  await expect(readFile(path.join(folder, 'SKILL.md'))).rejects.toMatchObject({
    code: 'ENOENT',
  });

  await preview.click();
  await confirmMarketInstall(panel);
  for (const [relative, text] of Object.entries(clawHubFiles)) {
    await expect(readFile(path.join(folder, relative), 'utf8')).resolves.toBe(
      text,
    );
  }
  const downloadsMade = (await readFile(downloadLog, 'utf8'))
    .trim()
    .split('\n');
  expect(downloadsMade).toEqual(['fixture-team@1.2.3', 'fixture-team@1.2.3']);
  await panel.getByRole('button', { name: 'В библиотеку' }).click();
  const installed = await inspect(page, clawHubRelease.slug);
  await expect(
    installed.getByRole('link', { name: clawHubRelease.owner, exact: true }),
  ).toBeVisible();
  const entries = await page.evaluate(async (name) => {
    const api = Reflect.get(window, 'toolroom') as ToolroomApi;
    return (await api.getCatalogue()).entries.filter(
      (entry) => entry.name === name,
    );
  }, clawHubRelease.slug);
  expect(entries).toEqual([
    expect.objectContaining({
      installation: expect.objectContaining({
        provider: 'codex',
        url: 'https://clawhub.ai/fixture-team/skills/review-kit',
        version: clawHubRelease.version,
      }),
    }),
  ]);
});
