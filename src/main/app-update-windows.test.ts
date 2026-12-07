import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { expect, it, jest } from '@jest/globals';

const mockUpdater = {
  on: jest.fn(),
  setFeedURL: jest.fn(),
  downloadUpdate: jest.fn(),
  quitAndInstall: jest.fn(),
};
const mockGetPath = jest.fn<() => string>();
const mockOpenExternal = jest.fn<(url: string) => Promise<void>>();

jest.mock('electron', () => ({
  app: { isPackaged: true, getPath: mockGetPath, getVersion: () => '0.1.0' },
  shell: { openExternal: mockOpenExternal },
}));
jest.mock('./app-update-windows-provider', () => ({
  createWindowsNsisUpdater: () => mockUpdater,
}));

it('hands an unsigned release to the browser even without local signing configuration', async () => {
  const { createWindowsAppUpdateDriver } = await import('./app-update-windows');
  const profile = await mkdtemp(path.join(tmpdir(), 'toolroom-manual-update-'));
  const platform = {
    platform: 'win32',
    arch: 'x64',
    resourcesPath: profile,
  };
  const keys = ['platform', 'arch', 'resourcesPath'] as const;
  const original = keys.map(
    (key) => [key, Object.getOwnPropertyDescriptor(process, key)] as const,
  );
  for (const key of keys)
    Object.defineProperty(process, key, {
      configurable: true,
      value: platform[key],
    });
  mockGetPath.mockReturnValue(profile);
  mockOpenExternal.mockResolvedValue(undefined);
  const fetch = jest.spyOn(globalThis, 'fetch').mockResolvedValue(
    Response.json([
      {
        tag_name: 'v0.1.1',
        draft: false,
        prerelease: true,
        assets: [
          {
            name: 'Agent-Toolroom-0.1.1-windows-x64.exe',
            state: 'uploaded',
            browser_download_url: 'https://unrelated.example/setup.exe',
          },
        ],
      },
    ]),
  );
  const driver = createWindowsAppUpdateDriver(jest.fn());
  try {
    if (!driver) throw new Error('Missing Windows update driver.');
    driver.start();
    await driver.setAutomatic(false);
    await driver.check();
    expect(driver.read()).toMatchObject({ status: 'manual', version: '0.1.1' });
    expect(mockOpenExternal).not.toHaveBeenCalled();
    await driver.download();
    await driver.install();
    expect(mockOpenExternal).toHaveBeenCalledWith(
      'https://github.com/FantaStudio/AgentToolRoom/releases/download/v0.1.1/Agent-Toolroom-0.1.1-windows-x64.exe',
    );
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(mockUpdater.setFeedURL).not.toHaveBeenCalled();
    expect(mockUpdater.downloadUpdate).not.toHaveBeenCalled();
    expect(mockUpdater.quitAndInstall).not.toHaveBeenCalled();
  } finally {
    driver?.stop();
    for (const [key, descriptor] of original) {
      if (descriptor) Object.defineProperty(process, key, descriptor);
      else Reflect.deleteProperty(process, key);
    }
    jest.restoreAllMocks();
    await rm(profile, { force: true, recursive: true });
  }
});
