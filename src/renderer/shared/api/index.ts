import type { ToolroomApi } from '../../../contracts/app-info';

declare global {
  interface Window {
    toolroom?: ToolroomApi;
  }
}

function desktop() {
  if (!window.toolroom) throw new Error('Missing application bridge');
  return window.toolroom;
}

export async function getCatalogue() {
  return desktop().getCatalogue();
}

export async function refreshCatalogue() {
  return desktop().refreshCatalogue();
}

export async function attachCatalogueProject() {
  return desktop().attachCatalogueProject();
}
