import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { app, clipboard, ipcMain } from 'electron';
import type { IpcMainInvokeEvent } from 'electron';
import {
  agentIntegrationChannel,
  copyAgentIntegrationArguments,
} from '../contracts/agent-integration';
import {
  agentIntegrationText,
  toolroomMcpFlag,
} from './agent-integration-context';
import { skillCatalogueCacheFile } from './marketplace-catalogue-cache';

const cleanupAfterExit = `attempt=0
while kill -0 "$1" 2>/dev/null
do
  [ "$attempt" -ge 100 ] && exit 0
  attempt=$((attempt + 1))
  /bin/sleep 0.05
done
/bin/rm -rf -- "$2"`;

function removeProfile(profile: string) {
  try {
    rmSync(profile, { recursive: true, force: true });
  } catch {
    process.stderr.write(
      'Could not remove the temporary Toolroom MCP profile.\n',
    );
  }
}

function reclaimProfile(profile: string) {
  if (process.platform !== 'darwin') {
    removeProfile(profile);
    return;
  }

  // Chromium can rewrite its preferences after Electron emits quit.
  const cleanup = spawn(
    '/bin/sh',
    [
      '-c',
      cleanupAfterExit,
      'toolroom-profile-cleanup',
      String(process.pid),
      profile,
    ],
    {
      detached: true,
      stdio: 'ignore',
      env: { PATH: '/usr/bin:/bin' },
    },
  );
  cleanup.once('error', () => {
    removeProfile(profile);
  });
  cleanup.unref();
}

export function registerAgentIntegrationIpc(
  authorize: (event: IpcMainInvokeEvent) => void,
) {
  ipcMain.handle(agentIntegrationChannel, async (event, ...args: unknown[]) => {
    authorize(event);
    const [target] = copyAgentIntegrationArguments.parse(args);
    const flags = [`--${toolroomMcpFlag}`];
    if (!app.isPackaged) flags.unshift(app.getAppPath());
    await clipboard.writeText(
      agentIntegrationText(target, process.execPath, flags),
    );
    return true;
  });
}

export async function startMcpMode() {
  const catalogueFile = skillCatalogueCacheFile(app.getPath('userData'));
  const profile = mkdtempSync(path.join(tmpdir(), 'agent-toolroom-mcp-'));
  app.once('quit', () => {
    reclaimProfile(profile);
  });
  app.setPath('userData', profile);
  app.setPath('sessionData', profile);
  if (process.platform === 'darwin') app.setActivationPolicy('prohibited');
  const { connectToolroomMcp } = await import('./agent-mcp-server');
  await app.whenReady();
  connectToolroomMcp(app.getVersion(), catalogueFile, () => {
    app.quit();
  });
}
