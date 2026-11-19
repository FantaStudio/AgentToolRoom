import { mkdir } from 'node:fs/promises';
import { _electron, expect, test as base } from '@playwright/test';
import type { ElectronApplication } from '@playwright/test';

const test = base.extend<{ desktop: ElectronApplication }>({
  desktop: async ({}, use, testInfo) => {
    const home = testInfo.outputPath('home');
    await mkdir(home, { recursive: true });
    const desktop = await _electron.launch({
      args: ['.', `--user-data-dir=${home}`],
      env: { HOME: home, USERPROFILE: home, TMPDIR: home, TEMP: home },
    });

    try {
      await use(desktop);
    } finally {
      await desktop.close();
    }
  },
});

test('opens the local shell and loads the version over the application bridge', async ({
  desktop,
}, testInfo) => {
  const runningVersion = await desktop.evaluate(({ app }) => app.getVersion());
  const page = await desktop.firstWindow();
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));

  await expect(page).toHaveURL('toolroom://app/');
  await expect(
    page.getByRole('heading', { name: 'Agent Toolroom' }),
  ).toBeVisible();
  await expect(page.getByRole('status')).toContainText(
    `Версия ${runningVersion}`,
  );
  expect(await desktop.evaluate(({ app }) => app.getPath('userData'))).toBe(
    testInfo.outputPath('home'),
  );

  await expect(
    page.evaluate(() => {
      const bridge = 'toolroom' in window ? window.toolroom : undefined;
      return {
        methods:
          typeof bridge === 'object' && bridge ? Object.keys(bridge) : [],
        nodeIntegration: 'require' in window || 'process' in window,
        secureContext: window.isSecureContext,
        unwantedWindow: window.open('about:blank') !== null,
      };
    }),
  ).resolves.toEqual({
    methods: ['getAppInfo'],
    nodeIntegration: false,
    secureContext: true,
    unwantedWindow: false,
  });
  expect(errors).toEqual([]);
  await page.screenshot({ path: testInfo.outputPath('agent-toolroom.png') });
});

test('keeps the shell readable at the narrow window size', async ({
  desktop,
}, testInfo) => {
  const page = await desktop.firstWindow();
  await desktop.evaluate(({ BrowserWindow }) => {
    const window = BrowserWindow.getAllWindows().at(0);
    if (!window) throw new Error('Missing Electron window');
    window.setContentSize(400, 430);
  });
  await expect(
    page.getByRole('heading', { name: 'Agent Toolroom' }),
  ).toBeVisible();
  await expect(page.getByRole('status')).toContainText('Запущено');

  const panel = await page
    .getByRole('region', { name: 'Agent Toolroom' })
    .boundingBox();
  const viewport = await page.evaluate(() => ({
    width: window.innerWidth,
    height: window.innerHeight,
    scrollWidth: document.documentElement.scrollWidth,
  }));
  expect(panel).not.toBeNull();
  expect(viewport.width).toBe(400);
  expect(viewport.scrollWidth).toBe(viewport.width);
  expect(panel && panel.y + panel.height).toBeLessThanOrEqual(viewport.height);
  await page.screenshot({
    path: testInfo.outputPath('agent-toolroom-narrow.png'),
  });
});
