import * as z from 'zod/mini';
import type {
  MarketBrowse,
  MarketBrowseResult,
  MarketDestination,
  MarketInstallResult,
  MarketPlanResult,
  MarketPopularity,
  MarketReference,
  MarketResolveResult,
  MarketTranslation,
} from './marketplace';
import type {
  CatalogueFileRef,
  CatalogueSnapshot,
  OpenFileResult,
  SourceSelection,
  TrashSkillsResult,
} from './catalogue';
import type { SkillUpdateReport } from './skill-management';
import type { SkillActionResult, SkillDestination } from './skill-actions';
import type {
  SkillAutoAction,
  SkillAutoItem,
  SkillAutoOverview,
  SkillAutoStatus,
} from './skill-auto';
import type { LaunchAtLogin } from './launch-at-login';
import type { AgentIntegrationCopy } from './agent-integration';
import type { AppUpdateSnapshot } from './app-update';
import type {
  DesktopLocale,
  DesktopPreferences,
  ProjectSupportTarget,
} from './desktop-preferences';

export const appInfoChannel = 'toolroom:get-app-info';
export const appInfoArguments = z.tuple([]);
export const catalogueGuideChannels = {
  read: 'toolroom:catalogue-guide:read',
  dismiss: 'toolroom:catalogue-guide:dismiss',
} as const;
export const catalogueGuideSchema = z.boolean();

export const appInfoSchema = z.strictObject({
  version: z.string().check(z.trim(), z.minLength(1), z.maxLength(64)),
});

export type AppInfo = z.infer<typeof appInfoSchema>;

export interface ToolroomApi {
  getAppInfo(): Promise<AppInfo>;
  getDesktopPreferences(): Promise<DesktopPreferences>;
  setDesktopLocale(locale: DesktopLocale): Promise<DesktopPreferences>;
  dismissProjectSupport(): Promise<DesktopPreferences>;
  openProjectSupport(target: ProjectSupportTarget): Promise<boolean>;
  getAppUpdate(): Promise<AppUpdateSnapshot>;
  setAppUpdateAutomatic(automatic: boolean): Promise<AppUpdateSnapshot>;
  checkForAppUpdate(): Promise<AppUpdateSnapshot>;
  downloadAppUpdate(): Promise<AppUpdateSnapshot>;
  installAppUpdate(): Promise<AppUpdateSnapshot>;
  openAppUpdateRelease(): Promise<AppUpdateSnapshot>;
  onAppUpdateChanged(
    listener: (snapshot: AppUpdateSnapshot) => void,
  ): () => void;
  getLaunchAtLogin(): Promise<LaunchAtLogin>;
  setLaunchAtLogin(enabled: boolean): Promise<LaunchAtLogin>;
  copyAgentIntegration(target: AgentIntegrationCopy): Promise<boolean>;
  getCatalogue(): Promise<CatalogueSnapshot>;
  refreshCatalogue(): Promise<CatalogueSnapshot>;
  attachCatalogueProject(): Promise<CatalogueSnapshot | null>;
  chooseCatalogueSource(
    selection: SourceSelection,
  ): Promise<CatalogueSnapshot | null>;
  removeCatalogueSource(id: number): Promise<CatalogueSnapshot>;
  shouldShowCatalogueGuide(): Promise<boolean>;
  dismissCatalogueGuide(): Promise<boolean>;
  markOwnSkill(id: string, own: boolean): Promise<CatalogueSnapshot>;
  checkSkillUpdates(): Promise<SkillUpdateReport>;
  updateSkill(reference: CatalogueFileRef): Promise<SkillActionResult>;
  getSkillAutoUpdate(id: string): Promise<SkillAutoStatus>;
  listSkillAutoUpdates(): Promise<SkillAutoItem[]>;
  setSkillAutoUpdate(action: SkillAutoAction): Promise<SkillAutoStatus>;
  onSkillAutoCatalogueChanged(listener: () => void): () => void;
  getSkillAutoOverview(): Promise<SkillAutoOverview>;
  onSkillAutoOverviewChanged(listener: () => void): () => void;
  copySkill(
    reference: CatalogueFileRef,
    target: SkillDestination,
  ): Promise<SkillActionResult>;
  openSkillSource(id: string): Promise<boolean>;
  openCatalogueFile(reference: CatalogueFileRef): Promise<OpenFileResult>;
  trashSkillFiles(references: CatalogueFileRef[]): Promise<TrashSkillsResult>;
  browseMarketplace(input: MarketBrowse): Promise<MarketBrowseResult>;
  readMarketplaceDescription(id: string): Promise<string | null>;
  readMarketplacePopularity(id: string): Promise<MarketPopularity | null>;
  translateMarketplaceDescription(id: string): Promise<MarketTranslation>;
  resolveMarketplacePackage(
    reference: MarketReference,
  ): Promise<MarketResolveResult>;
  planMarketplaceInstall(
    id: string,
    destination: MarketDestination,
  ): Promise<MarketPlanResult>;
  installMarketplacePackage(ticket: string): Promise<MarketInstallResult>;
  openMarketplaceSource(id: string, target?: 'catalogue'): Promise<boolean>;
  openMarketplaceEditor(id: string): Promise<boolean>;
}
