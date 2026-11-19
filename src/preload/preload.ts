import { contextBridge, ipcRenderer } from 'electron';
import { appInfoChannel, appInfoSchema } from '../contracts/app-info';
import type { ToolroomApi } from '../contracts/app-info';
import {
  catalogueChannels,
  catalogueSnapshotSchema,
  chooseProjectResultSchema,
} from '../contracts/catalogue';

const toolroom: ToolroomApi = {
  async getAppInfo() {
    const response: unknown = await ipcRenderer.invoke(appInfoChannel);
    return appInfoSchema.parse(response);
  },
  async getCatalogue() {
    const response: unknown = await ipcRenderer.invoke(catalogueChannels.read);
    return catalogueSnapshotSchema.parse(response);
  },
  async refreshCatalogue() {
    const response: unknown = await ipcRenderer.invoke(
      catalogueChannels.refresh,
    );
    return catalogueSnapshotSchema.parse(response);
  },
  async attachCatalogueProject() {
    const response: unknown = await ipcRenderer.invoke(
      catalogueChannels.attachProject,
    );
    return chooseProjectResultSchema.parse(response);
  },
};

contextBridge.exposeInMainWorld('toolroom', toolroom);
