import { contextBridge, ipcRenderer } from 'electron';
import { appInfoChannel, appInfoSchema } from '../contracts/app-info';
import type { ToolroomApi } from '../contracts/app-info';

const toolroom: ToolroomApi = {
  async getAppInfo() {
    const response: unknown = await ipcRenderer.invoke(appInfoChannel);
    return appInfoSchema.parse(response);
  },
};

contextBridge.exposeInMainWorld('toolroom', toolroom);
