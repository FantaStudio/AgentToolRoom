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
  const profile = mkdtempSync(path.join(tmpdir(), 'agent-toolroom-mcp-'));
  app.once('quit', () => {
    try {
      rmSync(profile, { recursive: true, force: true });
    } catch {
      process.stderr.write(
        'Could not remove the temporary Toolroom MCP profile.\n',
      );
    }
  });
  app.setPath('userData', profile);
  app.setPath('sessionData', profile);
  if (process.platform === 'darwin') app.setActivationPolicy('prohibited');
  const { connectToolroomMcp } = await import('./agent-mcp-server');
  await app.whenReady();
  connectToolroomMcp(app.getVersion(), () => {
    app.quit();
  });
}
