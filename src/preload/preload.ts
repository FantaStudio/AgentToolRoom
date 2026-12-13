import { contextBridge, ipcRenderer } from 'electron';
import {
  agentIntegrationChannel,
  agentIntegrationCopyResult,
} from '../contracts/agent-integration';
import {
  skillActionChannels,
  skillActionResultSchema,
} from '../contracts/skill-actions';
import {
  skillAutoChannels,
  skillAutoListSchema,
  skillAutoOverviewSchema,
  skillAutoStatusSchema,
} from '../contracts/skill-auto';
import {
  openSkillSourceResultSchema,
  skillChannels,
  skillUpdateReportSchema,
} from '../contracts/skill-management';
import {
  appInfoChannel,
  appInfoSchema,
  catalogueGuideChannels,
  catalogueGuideSchema,
} from '../contracts/app-info';
import type { ToolroomApi } from '../contracts/app-info';
import {
  desktopPreferencesChannels,
  desktopPreferencesSchema,
  projectSupportResultSchema,
} from '../contracts/desktop-preferences';
import {
  appUpdateChannels,
  appUpdateSnapshotSchema,
} from '../contracts/app-update';
import {
  launchAtLoginChannels,
  launchAtLoginSchema,
} from '../contracts/launch-at-login';
import {
  marketplaceChannels,
  marketBrowseResultSchema,
  marketDescriptionSchema,
  marketPopularitySchema,
  marketTranslationSchema,
  marketResolveResultSchema,
  marketPlanResultSchema,
  marketInstallResultSchema,
} from '../contracts/marketplace';
import {
  catalogueChannels,
  catalogueSnapshotSchema,
  chooseProjectResultSchema,
  openFileResultSchema,
  trashSkillsResultSchema,
} from '../contracts/catalogue';

const toolroom: ToolroomApi = {
  async getAppInfo() {
    const response: unknown = await ipcRenderer.invoke(appInfoChannel);
    return appInfoSchema.parse(response);
  },
  async getDesktopPreferences() {
    const response: unknown = await ipcRenderer.invoke(
      desktopPreferencesChannels.read,
    );
    return desktopPreferencesSchema.parse(response);
  },
  async setDesktopLocale(locale) {
    const response: unknown = await ipcRenderer.invoke(
      desktopPreferencesChannels.setLocale,
      locale,
    );
    return desktopPreferencesSchema.parse(response);
  },
  async dismissProjectSupport() {
    const response: unknown = await ipcRenderer.invoke(
      desktopPreferencesChannels.dismissSupport,
    );
    return desktopPreferencesSchema.parse(response);
  },
  async openProjectSupport(target) {
    const response: unknown = await ipcRenderer.invoke(
      desktopPreferencesChannels.openSupport,
      target,
    );
    return projectSupportResultSchema.parse(response);
  },
  async getAppUpdate() {
    const response: unknown = await ipcRenderer.invoke(appUpdateChannels.read);
    return appUpdateSnapshotSchema.parse(response);
  },
  async setAppUpdateAutomatic(automatic) {
    const response: unknown = await ipcRenderer.invoke(
      appUpdateChannels.setAutomatic,
      automatic,
    );
    return appUpdateSnapshotSchema.parse(response);
  },
  async checkForAppUpdate() {
    const response: unknown = await ipcRenderer.invoke(appUpdateChannels.check);
    return appUpdateSnapshotSchema.parse(response);
  },
  async downloadAppUpdate() {
    const response: unknown = await ipcRenderer.invoke(
      appUpdateChannels.download,
    );
    return appUpdateSnapshotSchema.parse(response);
  },
  async installAppUpdate() {
    const response: unknown = await ipcRenderer.invoke(
      appUpdateChannels.install,
    );
    return appUpdateSnapshotSchema.parse(response);
  },
  async openAppUpdateRelease() {
    const response: unknown = await ipcRenderer.invoke(
      appUpdateChannels.openRelease,
    );
    return appUpdateSnapshotSchema.parse(response);
  },
  onAppUpdateChanged(listener) {
    const notify = (_event: unknown, response: unknown) => {
      const parsed = appUpdateSnapshotSchema.safeParse(response);
      if (parsed.success) listener(parsed.data);
    };
    ipcRenderer.on(appUpdateChannels.changed, notify);
    return () => {
      ipcRenderer.removeListener(appUpdateChannels.changed, notify);
    };
  },
  async getLaunchAtLogin() {
    const response: unknown = await ipcRenderer.invoke(
      launchAtLoginChannels.read,
    );
    return launchAtLoginSchema.parse(response);
  },
  async setLaunchAtLogin(enabled) {
    const response: unknown = await ipcRenderer.invoke(
      launchAtLoginChannels.set,
      enabled,
    );
    return launchAtLoginSchema.parse(response);
  },
  async copyAgentIntegration(target) {
    const response: unknown = await ipcRenderer.invoke(
      agentIntegrationChannel,
      target,
    );
    return agentIntegrationCopyResult.parse(response);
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
  async chooseCatalogueSource(selection) {
    const response: unknown = await ipcRenderer.invoke(
      catalogueChannels.chooseSource,
      selection,
    );
    return chooseProjectResultSchema.parse(response);
  },
  async removeCatalogueSource(id) {
    const response: unknown = await ipcRenderer.invoke(
      catalogueChannels.removeSource,
      id,
    );
    return catalogueSnapshotSchema.parse(response);
  },
  async shouldShowCatalogueGuide() {
    const response: unknown = await ipcRenderer.invoke(
      catalogueGuideChannels.read,
    );
    return catalogueGuideSchema.parse(response);
  },
  async dismissCatalogueGuide() {
    const response: unknown = await ipcRenderer.invoke(
      catalogueGuideChannels.dismiss,
    );
    return catalogueGuideSchema.parse(response);
  },
  async markOwnSkill(id, own) {
    const response: unknown = await ipcRenderer.invoke(
      skillChannels.mark,
      id,
      own,
    );
    return catalogueSnapshotSchema.parse(response);
  },
  async checkSkillUpdates() {
    const response: unknown = await ipcRenderer.invoke(skillChannels.check);
    return skillUpdateReportSchema.parse(response);
  },
  async updateSkill(reference) {
    const response: unknown = await ipcRenderer.invoke(
      skillActionChannels.update,
      reference,
    );
    return skillActionResultSchema.parse(response);
  },
  async getSkillAutoUpdate(id) {
    const response: unknown = await ipcRenderer.invoke(
      skillAutoChannels.get,
      id,
    );
    return skillAutoStatusSchema.parse(response);
  },
  async listSkillAutoUpdates() {
    const response: unknown = await ipcRenderer.invoke(skillAutoChannels.list);
    return skillAutoListSchema.parse(response);
  },
  async setSkillAutoUpdate(action) {
    const response: unknown = await ipcRenderer.invoke(
      skillAutoChannels.set,
      action,
    );
    return skillAutoStatusSchema.parse(response);
  },
  onSkillAutoCatalogueChanged(listener) {
    const notify = () => {
      listener();
    };
    ipcRenderer.on(skillAutoChannels.changed, notify);
    return () => {
      ipcRenderer.removeListener(skillAutoChannels.changed, notify);
    };
  },
  async getSkillAutoOverview() {
    const response: unknown = await ipcRenderer.invoke(
      skillAutoChannels.overview,
    );
    return skillAutoOverviewSchema.parse(response);
  },
  onSkillAutoOverviewChanged(listener) {
    const notify = () => {
      listener();
    };
    ipcRenderer.on(skillAutoChannels.overviewChanged, notify);
    return () => {
      ipcRenderer.removeListener(skillAutoChannels.overviewChanged, notify);
    };
  },
  async copySkill(reference, target) {
    const response: unknown = await ipcRenderer.invoke(
      skillActionChannels.copy,
      reference,
      target,
    );
    return skillActionResultSchema.parse(response);
  },
  async openSkillSource(id) {
    const response: unknown = await ipcRenderer.invoke(
      skillChannels.openSource,
      id,
    );
    return openSkillSourceResultSchema.parse(response);
  },
  async openCatalogueFile(reference) {
    const response: unknown = await ipcRenderer.invoke(
      catalogueChannels.openFile,
      reference,
    );
    return openFileResultSchema.parse(response);
  },
  async trashSkillFiles(references) {
    const response: unknown = await ipcRenderer.invoke(
      catalogueChannels.trashSkills,
      references,
    );
    return trashSkillsResultSchema.parse(response);
  },
  async browseMarketplace(input) {
    const response: unknown = await ipcRenderer.invoke(
      marketplaceChannels.browse,
      input,
    );
    return marketBrowseResultSchema.parse(response);
  },
  async readMarketplaceDescription(id) {
    const response: unknown = await ipcRenderer.invoke(
      marketplaceChannels.description,
      id,
    );
    return marketDescriptionSchema.parse(response);
  },
  async readMarketplacePopularity(id) {
    const response: unknown = await ipcRenderer.invoke(
      marketplaceChannels.popularity,
      id,
    );
    return marketPopularitySchema.parse(response);
  },
  async translateMarketplaceDescription(id) {
    const response: unknown = await ipcRenderer.invoke(
      marketplaceChannels.translation,
      id,
    );
    return marketTranslationSchema.parse(response);
  },
  async resolveMarketplacePackage(reference) {
    const response: unknown = await ipcRenderer.invoke(
      marketplaceChannels.resolve,
      reference,
    );
    return marketResolveResultSchema.parse(response);
  },
  async planMarketplaceInstall(id, destination) {
    const response: unknown = await ipcRenderer.invoke(
      marketplaceChannels.plan,
      id,
      destination,
    );
    return marketPlanResultSchema.parse(response);
  },
  async installMarketplacePackage(ticket) {
    const response: unknown = await ipcRenderer.invoke(
      marketplaceChannels.install,
      ticket,
    );
    return marketInstallResultSchema.parse(response);
  },
  async openMarketplaceSource(id, target) {
    const response: unknown = await ipcRenderer.invoke(
      marketplaceChannels.source,
      id,
      target,
    );
    return openSkillSourceResultSchema.parse(response);
  },
  async openMarketplaceEditor(id) {
    const response: unknown = await ipcRenderer.invoke(
      marketplaceChannels.editor,
      id,
    );
    return openSkillSourceResultSchema.parse(response);
  },
};

contextBridge.exposeInMainWorld('toolroom', toolroom);
