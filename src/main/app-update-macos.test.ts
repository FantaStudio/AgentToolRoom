import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, expect, it, jest } from '@jest/globals';
import type { AppUpdateSnapshot } from '../contracts/app-update';
import { MacAppUpdates } from './app-update-macos';

const releaseListingUrl =
  'https://api.github.com/repos/FantaStudio/AgentToolRoom/releases?per_page=20';
const stableAsset = 'Agent-Toolroom-0.10.0-macos-arm64.zip';
const directDownload =
  'https://github.com/FantaStudio/AgentToolRoom/releases/download/v0.10.0/Agent-Toolroom-0.10.0-macos-arm64.zip';

function release(tag: string, name: string, draft = false, state = 'uploaded') {
  return {
    tag_name: tag,
    draft,
    prerelease: true,
    html_url: 'https://example.invalid/release',
    assets: [
      {
        name,
        state,
        browser_download_url: 'https://example.invalid/replacement.zip',
      },
    ],
  };
}

async function usingDriver(
  test: (fixtures: {
    driver: MacAppUpdates;
    open: ReturnType<typeof mockOpenExternal>;
    notify: ReturnType<typeof mockNotify>;
    profile: string;
  }) => Promise<void>,
  automatic = false,
) {
  const profile = await mkdtemp(path.join(tmpdir(), 'toolroom-macos-update-'));
  const open = mockOpenExternal();
  const notify = mockNotify();
  const driver = new MacAppUpdates(profile, '0.9.9', open, notify);
  driver.start();
  try {
    await driver.setAutomatic(automatic);
    await test({ driver, open, notify, profile });
  } finally {
    driver.stop();
    await rm(profile, { recursive: true, force: true });
  }
}

function mockOpenExternal() {
  return jest.fn<(url: string) => Promise<void>>().mockResolvedValue(undefined);
}

function mockNotify() {
  return jest.fn<(snapshot: AppUpdateSnapshot) => void>();
}

afterEach(() => {
  jest.restoreAllMocks();
  jest.useRealTimers();
});

it('opens only the canonical ZIP for a newer published compatible preview', async () => {
  const fetch = jest
    .spyOn(globalThis, 'fetch')
    .mockResolvedValue(
      Response.json([
        release('v50.0.0', 'Agent-Toolroom-50.0.0-macos-arm64.zip', true),
        release(
          'v40.0.0',
          'Agent-Toolroom-40.0.0-macos-arm64.zip',
          false,
          'new',
        ),
        release('v30.0.0', 'Agent-Toolroom-30.0.0-windows-x64.exe'),
        release('v99.0.0/anything', 'Agent-Toolroom-99.0.0-macos-arm64.zip'),
        release('v0.9.9', 'Agent-Toolroom-0.9.9-macos-arm64.zip'),
        release('v0.10.0', stableAsset),
      ]),
    );
  await usingDriver(async ({ driver, notify, open, profile }) => {
    await driver.install();
    expect(open).not.toHaveBeenCalled();
    await driver.check();
    expect(notify).toHaveBeenCalledWith(
      expect.objectContaining({ status: 'checking' }),
    );
    expect(driver.read()).toEqual({
      platform: 'macos',
      automatic: false,
      status: 'available',
      version: '0.10.0',
    });
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(fetch).toHaveBeenCalledWith(
      new URL(releaseListingUrl),
      expect.objectContaining({ redirect: 'error' }),
    );
    expect(
      await readFile(path.join(profile, 'app-updates.disabled'), 'utf8'),
    ).toBe('');
    await driver.install();
    expect(open).toHaveBeenCalledTimes(1);
    expect(open).toHaveBeenCalledWith(directDownload);
  });
});

it('allows retry after GitHub backoff and retains the direct download when the browser fails', async () => {
  jest.useFakeTimers();
  const fetch = jest
    .spyOn(globalThis, 'fetch')
    .mockResolvedValueOnce(
      new Response(null, {
        status: 429,
        headers: { 'Retry-After': '60' },
      }),
    )
    .mockResolvedValueOnce(Response.json([release('v0.10.0', stableAsset)]));
  await usingDriver(async ({ driver, open }) => {
    await driver.check();
    expect(driver.read().status).toBe('error');
    await driver.check();
    expect(fetch).toHaveBeenCalledTimes(1);
    await jest.advanceTimersByTimeAsync(60_000);
    await driver.check();
    open.mockRejectedValueOnce(new Error('Browser unavailable'));
    await expect(driver.install()).rejects.toThrow('Browser unavailable');
    expect(driver.read().status).toBe('available');
    await driver.install();
    expect(open).toHaveBeenLastCalledWith(directDownload);
  });
});

it('checks automatically after launch and daily until the preference is turned off', async () => {
  jest.useFakeTimers();
  const fetch = jest
    .spyOn(globalThis, 'fetch')
    .mockImplementation(() =>
      Promise.resolve(Response.json([release('v0.10.0', stableAsset)])),
    );
  await usingDriver(async ({ driver }) => {
    await jest.advanceTimersByTimeAsync(4_000);
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(driver.read().status).toBe('available');
    await jest.advanceTimersByTimeAsync(24 * 60 * 60 * 1_000);
    expect(fetch).toHaveBeenCalledTimes(2);
    await driver.setAutomatic(false);
    await jest.advanceTimersByTimeAsync(24 * 60 * 60 * 1_000);
    expect(fetch).toHaveBeenCalledTimes(2);
  }, true);
});

it('cancels the in-flight check on quit and does not publish late results', async () => {
  const reply = Promise.withResolvers<Response>();
  const fetch = jest.spyOn(globalThis, 'fetch').mockReturnValue(reply.promise);
  await usingDriver(async ({ driver, notify }) => {
    const request = driver.check();
    const signal = fetch.mock.calls[0]?.[1]?.signal;
    expect(signal?.aborted).toBe(false);
    const previous = notify.mock.calls.length;
    driver.stop();
    expect(signal?.aborted).toBe(true);
    reply.resolve(Response.json([release('v0.10.0', stableAsset)]));
    await request;
    expect(notify).toHaveBeenCalledTimes(previous);
  });
});
