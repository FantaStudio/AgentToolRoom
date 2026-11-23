import { randomBytes } from 'node:crypto';
import { realpath } from 'node:fs/promises';
import { shell } from 'electron';
import type {
  MarketBrowse,
  MarketBrowseResult,
  MarketDestination,
  MarketInstallResult,
  MarketItem,
  MarketPlanResult,
  MarketPopularity,
  MarketReference,
  MarketResolveResult,
  MarketTranslation,
} from '../contracts/marketplace';
import { displayPath, SourceAccessError } from '../local-files/metadata';
import { cataloguePath, CatalogueFilesBusy } from './catalogue-files';
import type { CatalogueFiles } from './catalogue-files';
import type { CatalogueService } from './catalogue-service';
import { ImpeccableEngineUnavailable } from './impeccable-engine';
import {
  MarketplaceConflict,
  MarketplaceCopilotCliFormat,
  MarketplaceRateLimited,
  MarketplaceRecovery,
  MarketplaceStale,
  MarketplaceUnavailable,
  MarketplaceUnsupported,
} from './marketplace-config';
import type { InstalledFiles } from './marketplace-config';
import { applyInstall, prepareInstall } from './marketplace-installer';
import { MarketplaceMetadata } from './marketplace-public-metadata';
import type { InstallPlan } from './marketplace-installer';
import {
  resolveMarketListing,
  resolvePublicImport,
} from './marketplace-packages';
import type { ResolvedPackage } from './marketplace-packages';
import type { MarketListing } from './marketplace-feed';
import { MarketplaceDiscovery } from './marketplace-sources';
import { MarketplaceTranslations } from './marketplace-translation';
import type { SkillAutoUpdates } from './skill-auto-updates';
import { InvalidSkillPackage } from './skill-package';

function remember<T>(
  entries: Map<string, T>,
  id: string,
  value: T,
  limit: number,
) {
  entries.delete(id);
  entries.set(id, value);
  if (entries.size > limit) {
    const oldest = entries.keys().next().value;
    if (oldest !== undefined) entries.delete(oldest);
  }
}

function installResult(
  state: MarketInstallResult['state'],
  home: string,
  files?: InstalledFiles,
): MarketInstallResult {
  return {
    state,
    paths: files?.paths.map((file) => displayPath(file, home)) ?? [],
    backupPath: files?.backup ? displayPath(files.backup, home) : null,
  };
}

function failure(error: unknown) {
  if (error instanceof MarketplaceConflict) return 'conflict';
  if (error instanceof MarketplaceCopilotCliFormat) return 'copilot-cli-format';
  if (error instanceof MarketplaceStale) return 'stale';
  if (
    error instanceof MarketplaceUnsupported ||
    error instanceof InvalidSkillPackage ||
    error instanceof SourceAccessError
  )
    return 'unsupported';
  if (error instanceof MarketplaceUnavailable) return 'unavailable';
  if (error instanceof CatalogueFilesBusy) return 'busy';
  return 'failed';
}

async function openExternal(url: string) {
  try {
    await shell.openExternal(url);
    return true;
  } catch {
    return false;
  }
}

const hostGuides: Partial<Record<MarketItem['source'], string>> = {
  codex: 'https://developers.openai.com/plugins/build/plugins',
  'claude-official':
    'https://code.claude.com/docs/en/plugins/anthropic-marketplaces',
  'claude-community':
    'https://code.claude.com/docs/en/plugins/anthropic-marketplaces',
  'claude-work':
    'https://github.com/anthropics/knowledge-work-plugins#installation',
  cursor: 'https://cursor.com/docs/plugins',
  gemini: 'https://geminicli.com/docs/extensions/',
};

const catalogueHomes: Partial<Record<MarketItem['source'], string>> = {
  skills: 'https://www.skills.sh/',
  skillsmp: 'https://skillsmp.com/',
  clawhub: 'https://clawhub.ai/',
  registry: 'https://registry.modelcontextprotocol.io/',
  'github-mcp': 'https://github.com/mcp',
};

export class MarketplaceService {
  private readonly discovery: MarketplaceDiscovery;
  private readonly metadata = new MarketplaceMetadata();
  private readonly translations = new MarketplaceTranslations();
  private readonly listings = new Map<
    string,
    { listing: MarketListing; sequence: number }
  >();
  private readonly packages = new Map<string, ResolvedPackage>();
  private readonly plans = new Map<
    string,
    { plan: InstallPlan; expires: number }
  >();
  private pending: Promise<MarketInstallResult> | null = null;
  private stopping = false;
  private browseSequence = 0;

  constructor(
    private readonly catalogue: CatalogueService,
    private readonly files: CatalogueFiles,
    private readonly automation: SkillAutoUpdates,
    private readonly home: string,
    private readonly notify: () => void,
    catalogueFile?: string,
  ) {
    this.discovery = new MarketplaceDiscovery(catalogueFile);
  }

  async browse(input: MarketBrowse): Promise<MarketBrowseResult> {
    const sequence = ++this.browseSequence;
    const { listings, ...result } = await this.discovery.browse(input);
    for (const listing of listings) {
      const { id } = listing.item;
      if ((this.listings.get(id)?.sequence ?? 0) <= sequence)
        remember(this.listings, id, { listing, sequence }, 12_000);
    }
    return { ...result, items: listings.map(({ item }) => item) };
  }

  async describe(id: string): Promise<string | null> {
    const listing = this.listings.get(id)?.listing;
    if (listing?.item.description) return listing.item.description;
    const target = listing?.metadata;
    return target
      ? ((await this.metadata.read(target))?.description ?? null)
      : null;
  }

  async popularity(id: string): Promise<MarketPopularity | null> {
    const listing = this.listings.get(id)?.listing;
    if (listing?.item.source !== 'skills' || listing.asset.kind !== 'skill')
      return null;
    const [skill, repo] = await Promise.all([
      listing.metadata ? this.metadata.read(listing.metadata) : null,
      this.metadata.read({
        format: 'repository',
        url: `https://api.github.com/repos/${listing.asset.repository}`,
      }),
    ]);
    return skill || repo
      ? {
          installs: skill?.installs,
          weeklyInstalls: skill?.weeklyInstalls,
          repositoryStars: repo?.repositoryStars,
        }
      : null;
  }

  async translateDescription(id: string): Promise<MarketTranslation> {
    const description =
      (await this.describe(id)) ?? this.packages.get(id)?.view.description;
    return description
      ? this.translations.read(description)
      : { state: 'original' };
  }

  async resolve(reference: MarketReference): Promise<MarketResolveResult> {
    const result =
      reference.type === 'id'
        ? await this.resolveKnown(reference.id)
        : await resolvePublicImport(reference.url);
    if (result.state !== 'ready') return { state: result.state, packages: [] };
    for (const item of result.packages)
      remember(this.packages, item.view.id, item, 160);
    return {
      state: 'ready',
      packages: result.packages.map(({ view }) => view),
    };
  }

  async plan(
    id: string,
    destination: MarketDestination,
  ): Promise<MarketPlanResult> {
    try {
      const item = this.packages.get(id);
      if (!item) throw new MarketplaceStale();
      const [root, home] = await Promise.all([
        this.root(destination),
        realpath(this.home),
      ]);
      const plan = await prepareInstall(root, destination, item);
      const ticket = randomBytes(32).toString('hex');
      remember(
        this.plans,
        ticket,
        { plan, expires: Date.now() + 5 * 60_000 },
        8,
      );
      return {
        state: 'ready',
        ticket,
        paths: plan.paths.map((file) => displayPath(file, home)),
        shared: plan.shared,
        keepsBackup: plan.keepsBackup,
        resources:
          plan.change.kind === 'skill' ? plan.change.data.resources : [],
        description: plan.view.description,
      };
    } catch (error) {
      const state =
        error instanceof MarketplaceRateLimited
          ? 'rate-limited'
          : failure(error);
      return {
        state: state === 'failed' || state === 'busy' ? 'unavailable' : state,
        ticket: null,
        paths: [],
        shared: false,
        keepsBackup: false,
        resources: [],
        description: null,
      };
    }
  }

  install(ticket: string): Promise<MarketInstallResult> {
    if (this.pending || this.stopping)
      return Promise.resolve(installResult('busy', this.home));
    const selected = this.plans.get(ticket);
    this.plans.delete(ticket);
    if (!selected || Date.now() > selected.expires)
      return Promise.resolve(installResult('stale', this.home));
    this.pending = this.apply(selected.plan).finally(() => {
      this.pending = null;
    });
    return this.pending;
  }

  stop() {
    this.stopping = true;
    return this.pending;
  }

  async openSource(id: string, target?: 'catalogue'): Promise<boolean> {
    if (target === 'catalogue') {
      const listing = this.listings.get(id)?.listing;
      if (!listing) return false;
      const url =
        listing.metadata?.format === 'skill-page'
          ? listing.metadata.url
          : catalogueHomes[listing.item.source];
      return url ? openExternal(url) : false;
    }
    const item =
      this.packages.get(id)?.view ?? this.listings.get(id)?.listing.item;
    if (item) return openExternal(item.url);
    const { entries } = await this.catalogue.read();
    const url = entries.find((entry) => entry.id === id)?.installation?.url;
    return url ? openExternal(url) : false;
  }

  openEditor(id: string): Promise<boolean> {
    const view = this.packages.get(id)?.view;
    if (view?.setup !== 'editor') return Promise.resolve(false);
    if (view.source === 'copilot') {
      const url = new URL('vscode://chat-plugin/install');
      url.searchParams.set('source', 'github/awesome-copilot');
      url.searchParams.set('plugin', view.name);
      return openExternal(url.href);
    }
    const guide = hostGuides[view.source];
    return guide ? openExternal(guide) : Promise.resolve(false);
  }

  private async resolveKnown(id: string) {
    const listing = this.listings.get(id)?.listing;
    return listing
      ? resolveMarketListing(listing)
      : ({ state: 'invalid' } as const);
  }

  private async root({ project }: MarketDestination) {
    if (project && !(await this.catalogue.read()).projects.includes(project))
      throw new MarketplaceStale();
    const root = await cataloguePath(this.home, project ?? '~');
    if ((await realpath(root)) !== root) throw new MarketplaceStale();
    return root;
  }

  private async apply(plan: InstallPlan): Promise<MarketInstallResult> {
    const written: InstalledFiles = { paths: [], backup: null };
    const home = await realpath(this.home).catch(() => this.home);
    try {
      return await this.files.change(async () => {
        if ((await this.root(plan.destination)) !== plan.root)
          throw new MarketplaceStale();
        const { copy, receipt } = await applyInstall(plan, written, home);
        const snapshot = receipt
          ? await this.catalogue.mutate({
              type: 'record-marketplace-install',
              receipt,
            })
          : await this.catalogue.rescanAfterFileChange();
        if (copy) {
          const canonical = snapshot.entries.find(
            ({ sourcePath }) =>
              sourcePath === displayPath(copy.canonical, home),
          );
          if (canonical)
            await this.automation.noteCopy(
              canonical,
              displayPath(copy.copy, home),
              copy.bundle,
            );
        }
        this.notify();
        return installResult('installed', home, written);
      });
    } catch (error) {
      if (error instanceof MarketplaceRecovery) {
        written.backup = error.file;
        if (error.publishedFile) written.paths.push(error.publishedFile);
      }
      if (written.paths.length || written.backup) {
        await this.catalogue.rescanAfterFileChange().catch(() => undefined);
        this.notify();
        return installResult('partial', home, written);
      }
      if (error instanceof ImpeccableEngineUnavailable)
        return installResult('runtime-unavailable', home);
      return installResult(failure(error), home);
    }
  }
}
