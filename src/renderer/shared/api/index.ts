import type { ToolroomApi } from '../../../contracts/app-info';

declare global {
  interface Window {
    toolroom?: ToolroomApi;
  }
}

export async function getAppInfo() {
  if (!window.toolroom) throw new Error('Missing application bridge');
  return window.toolroom.getAppInfo();
}
