import { mkdir, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { _electron, expect, test as base } from '@playwright/test';
import type { ElectronApplication } from '@playwright/test';
import type { ToolroomApi } from '../../src/contracts/app-info';

async function fixture(home: string, relative: string, text: string) {
  const file = path.join(home, relative);
  await mkdir(path.dirname(file), { recursive: true });
  await writeFile(file, text, 'utf8');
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
    const desktop = await _electron.launch({
      args: ['.', `--user-data-dir=${profile}`],
      env: { HOME: home, USERPROFILE: home, TMPDIR: home, TEMP: home },
    });
    try {
      expect(await desktop.evaluate(({ app }) => app.getPath('userData'))).toBe(
        profile,
      );
      await use(desktop);
    } finally {
      await desktop.close();
    }
  },
});

test('shows the local catalogue and preserves the restricted application bridge', async ({
  desktop,
  project,
}, testInfo) => {
  const runningVersion = await desktop.evaluate(({ app }) => app.getVersion());
  const page = await desktop.firstWindow();
  const errors: string[] = [];
  page.on('pageerror', (error) => {
    errors.push(error.message);
  });

  await expect(page).toHaveURL('toolroom://app/');
  const inspector = page.getByRole('complementary', {
    name: 'Детали инструмента',
  });
  await expect(
    page.getByRole('heading', { name: 'Codex', exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole('button', { name: /^schema-review/ }),
  ).toBeVisible();
  await page.getByRole('button', { name: /^schema-review/ }).press('Enter');
  await expect(
    inspector.getByText('~/.agents/skills/schema-review/SKILL.md', {
      exact: true,
    }),
  ).toBeVisible();
  await expect(
    inspector.getByText('Сверяет изменения API с JSON Schema.', {
      exact: true,
    }),
  ).toBeVisible();
  await expect(inspector.getByText('Cursor', { exact: true })).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath('catalogue-wide.png') });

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
      'getCatalogue',
      'refreshCatalogue',
      'attachCatalogueProject',
    ],
    version: runningVersion,
    nodeIntegration: false,
    secureContext: true,
    unwantedWindow: false,
  });
  expect(observation.snapshot).not.toContain('DESKTOP_SECRET_CANARY');

  await page.getByRole('button', { name: 'MCP', exact: true }).click();
  await expect(inspector.getByText('Отключён в конфиге')).toBeVisible();
  await expect(inspector.getByText('Конфиг изменён')).toBeVisible();
  await expect(inspector.getByText('Не проверялась')).toBeVisible();
  await expect(inspector.getByText('Codex TOML')).toBeVisible();
  const missing = page.getByText('Не найденные источники', { exact: true });
  await missing.click();
  await expect(
    page.getByText('~/.codex/agents', { exact: true }),
  ).toBeVisible();
  await missing.click();

  await page.getByRole('button', { name: 'Cursor', exact: true }).click();
  await expect(
    inspector.getByText('~/.cursor/mcp.json', { exact: true }),
  ).toBeVisible();
  await page.getByRole('button', { name: 'VS Code', exact: true }).click();
  await page.getByRole('button', { name: /^copilot-audit/ }).click();
  await expect(
    inspector.getByText('Copilot (mcpServers)', { exact: true }),
  ).toBeVisible();
  await page.getByRole('button', { name: /^editor-bridge/ }).click();
  await expect(
    inspector.getByText('VS Code (servers)', { exact: true }),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Агенты', exact: true }).click();
  await expect(
    inspector.getByRole('heading', { name: 'focus', exact: true }),
  ).toBeVisible();

  await desktop.evaluate(({ dialog }, folder) => {
    dialog.showOpenDialog = () =>
      Promise.resolve({ canceled: false, filePaths: [folder] });
  }, project);
  await page
    .getByRole('button', { name: 'Подключить папку', exact: true })
    .click();
  await page.getByRole('button', { name: /^project-review/ }).press('Enter');
  await expect(
    inspector.getByText('Проект parcel', { exact: true }),
  ).toBeVisible();

  await page
    .getByRole('textbox', { name: 'Поиск по имени, описанию или пути' })
    .fill('keyboard-no-match');
  await expect(
    page.getByText('По этим условиям ничего не найдено.'),
  ).toBeVisible();
  expect(errors).toEqual([]);
});

test('updates the catalogue automatically and keeps controls reachable in a narrow window', async ({
  desktop,
  home,
}, testInfo) => {
  const page = await desktop.firstWindow();
  await expect(
    page.getByRole('button', { name: /^schema-review/ }),
  ).toBeVisible();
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
  await expect(page.getByRole('button', { name: /^new-agent/ })).toBeVisible({
    timeout: 36_000,
  });
  await expect(
    page.getByText('Updated schema description', { exact: true }).first(),
  ).toBeVisible();
  await expect(page.getByRole('button', { name: /^browser/ })).toHaveCount(0);

  await desktop.evaluate(({ BrowserWindow }) => {
    const window = BrowserWindow.getAllWindows().at(0);
    if (!window) throw new Error('Missing Electron window');
    window.setContentSize(400, 430);
  });
  const search = page.getByRole('textbox', {
    name: 'Поиск по имени, описанию или пути',
  });
  await page.keyboard.press('Control+f');
  await expect(search).toBeFocused();
  await search.fill('new-agent');
  await page.getByRole('button', { name: /^new-agent/ }).press('Enter');
  const inspector = page.getByRole('complementary', {
    name: 'Детали инструмента',
  });
  await expect(inspector.getByText('Checks future changes')).toBeVisible();

  const viewport = await page.evaluate(() => ({
    width: window.innerWidth,
    scrollWidth: document.documentElement.scrollWidth,
  }));
  expect(viewport.width).toBe(400);
  expect(viewport.scrollWidth).toBe(viewport.width);
  await page.screenshot({
    path: testInfo.outputPath('catalogue-narrow.png'),
    fullPage: true,
  });
});
