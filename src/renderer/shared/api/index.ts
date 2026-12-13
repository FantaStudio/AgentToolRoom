import type { ToolroomApi } from '../../../contracts/app-info';
import type { AgentIntegrationCopy } from '../../../contracts/agent-integration';
import type { AppUpdateSnapshot } from '../../../contracts/app-update';
import type {
  DesktopLocale,
  ProjectSupportTarget,
} from '../../../contracts/desktop-preferences';
import type { SkillDestination } from '../../../contracts/skill-actions';
import type { SkillAutoAction } from '../../../contracts/skill-auto';
import type {
  MarketBrowse,
  MarketDestination,
  MarketReference,
} from '../../../contracts/marketplace';
import type {
  CatalogueFileRef,
  SourceSelection,
} from '../../../contracts/catalogue';

declare global {
  interface Window {
    toolroom?: ToolroomApi;
  }
}

function desktop() {
  if (!window.toolroom) throw new Error('Missing application bridge');
  return window.toolroom;
}

export async function getAppInfo() {
  return desktop().getAppInfo();
}

export async function getDesktopPreferences() {
  return desktop().getDesktopPreferences();
}

export async function setDesktopLocale(locale: DesktopLocale) {
  return desktop().setDesktopLocale(locale);
}

export async function dismissProjectSupport() {
  return desktop().dismissProjectSupport();
}

export async function openProjectSupport(target: ProjectSupportTarget) {
  return desktop().openProjectSupport(target);
}

export async function getAppUpdate() {
  return desktop().getAppUpdate();
}

export async function setAppUpdateAutomatic(automatic: boolean) {
  return desktop().setAppUpdateAutomatic(automatic);
}

export async function checkForAppUpdate() {
  return desktop().checkForAppUpdate();
}

export async function downloadAppUpdate() {
  return desktop().downloadAppUpdate();
}

export async function installAppUpdate() {
  return desktop().installAppUpdate();
}

export async function openAppUpdateRelease() {
  return desktop().openAppUpdateRelease();
}

export function onAppUpdateChanged(
  listener: (snapshot: AppUpdateSnapshot) => void,
) {
  return window.toolroom?.onAppUpdateChanged(listener);
}

export async function getLaunchAtLogin() {
  return desktop().getLaunchAtLogin();
}

export async function setLaunchAtLogin(enabled: boolean) {
  return desktop().setLaunchAtLogin(enabled);
}

export async function copyAgentIntegration(target: AgentIntegrationCopy) {
  return desktop().copyAgentIntegration(target);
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

export async function chooseCatalogueSource(selection: SourceSelection) {
  return desktop().chooseCatalogueSource(selection);
}

export async function removeCatalogueSource(id: number) {
  return desktop().removeCatalogueSource(id);
}

export async function shouldShowCatalogueGuide() {
  return desktop().shouldShowCatalogueGuide();
}

export async function dismissCatalogueGuide() {
  return desktop().dismissCatalogueGuide();
}

export async function markOwnSkill(id: string, own: boolean) {
  return desktop().markOwnSkill(id, own);
}

export async function checkSkillUpdates() {
  return desktop().checkSkillUpdates();
}

export async function updateSkill(reference: CatalogueFileRef) {
  return desktop().updateSkill(reference);
}

export async function getSkillAutoUpdate(id: string) {
  return desktop().getSkillAutoUpdate(id);
}

export async function listSkillAutoUpdates() {
  return desktop().listSkillAutoUpdates();
}

export async function setSkillAutoUpdate(action: SkillAutoAction) {
  return desktop().setSkillAutoUpdate(action);
}

export function onSkillAutoCatalogueChanged(listener: () => void) {
  return window.toolroom?.onSkillAutoCatalogueChanged(listener);
}

export async function getSkillAutoOverview() {
  return desktop().getSkillAutoOverview();
}

export function onSkillAutoOverviewChanged(listener: () => void) {
  return window.toolroom?.onSkillAutoOverviewChanged(listener);
}

export async function copySkill(
  reference: CatalogueFileRef,
  target: SkillDestination,
) {
  return desktop().copySkill(reference, target);
}

export async function openSkillSource(id: string) {
  return desktop().openSkillSource(id);
}

export async function openCatalogueFile(reference: CatalogueFileRef) {
  return desktop().openCatalogueFile(reference);
}

export async function trashSkillFiles(references: CatalogueFileRef[]) {
  return desktop().trashSkillFiles(references);
}

export async function browseMarketplace(input: MarketBrowse) {
  return desktop().browseMarketplace(input);
}

export async function readMarketplaceDescription(id: string) {
  return desktop().readMarketplaceDescription(id);
}

export async function readMarketplacePopularity(id: string) {
  return desktop().readMarketplacePopularity(id);
}

export async function translateMarketplaceDescription(id: string) {
  return desktop().translateMarketplaceDescription(id);
}

export async function resolveMarketplacePackage(reference: MarketReference) {
  return desktop().resolveMarketplacePackage(reference);
}

export async function planMarketplaceInstall(
  id: string,
  destination: MarketDestination,
) {
  return desktop().planMarketplaceInstall(id, destination);
}

export async function installMarketplacePackage(ticket: string) {
  return desktop().installMarketplacePackage(ticket);
}

export async function openMarketplaceSource(id: string, target?: 'catalogue') {
  return desktop().openMarketplaceSource(id, target);
}

export async function openMarketplaceEditor(id: string) {
  return desktop().openMarketplaceEditor(id);
}
