import path from 'node:path';
import type { MarketplaceReceipt, ProviderId } from '../contracts/catalogue';
import type {
  MarketDestination,
  MarketPackage,
} from '../contracts/marketplace';
import { catalogueEntryId, mcpEntryFingerprint } from '../local-files/revision';
import {
  addMcpEndpoint,
  fileIsCurrent,
  MarketplaceConflict,
  MarketplaceCopilotCliFormat,
  MarketplaceUnsupported,
  mcpEndpointEntry,
  readLocalConfig,
  writeMarketplaceFile,
} from './marketplace-config';
import type { InstalledFiles, LocalConfig } from './marketplace-config';
import type { ResolvedPackage } from './marketplace-packages';
import { installPreparedSkill, prepareSkill } from './marketplace-skill';
import type { PreparedSkill } from './marketplace-skill';
import { currentRevision } from './skill-package';

type Scope = { home: string; project: string };
const mcpFiles: Partial<Record<ProviderId, Scope>> = {
  codex: { home: '.codex/config.toml', project: '.codex/config.toml' },
  cursor: { home: '.cursor/mcp.json', project: '.cursor/mcp.json' },
  copilot: { home: '.copilot/mcp-config.json', project: '.mcp.json' },
};
const agentFolders: Partial<Record<ProviderId, Scope>> = {
  codex: { home: '.codex/agents', project: '.codex/agents' },
  cursor: { home: '.cursor/agents', project: '.cursor/agents' },
  claude: { home: '.claude/agents', project: '.claude/agents' },
  copilot: { home: '.copilot/agents', project: '.github/agents' },
};

type PreparedFile = {
  relative: string;
  bytes: Buffer;
  before: LocalConfig;
  key: string;
  fingerprint: string | null;
};

export type InstallPlan = {
  root: string;
  destination: MarketDestination;
  view: MarketPackage;
  paths: string[];
  shared: boolean;
  keepsBackup: boolean;
  change:
    | { kind: 'skill'; data: PreparedSkill }
    | { kind: 'file'; data: PreparedFile };
};

export async function prepareInstall(
  root: string,
  destination: MarketDestination,
  { view, recipe }: ResolvedPackage,
): Promise<InstallPlan> {
  const { provider, project } = destination;
  if (!recipe || !view.providers.includes(provider))
    throw new MarketplaceUnsupported();
  if (recipe.kind === 'skill' || recipe.kind === 'clawhub-skill') {
    const data = await prepareSkill(root, destination, recipe);
    return {
      root,
      destination,
      view: { ...view, description: data.description },
      paths: data.paths,
      shared: data.sharedRevision === null,
      keepsBackup:
        data.sharedRevision === null && data.before.revision !== null,
      change: { kind: 'skill', data },
    };
  }
  const scope = project === null ? 'home' : 'project';
  const directoryOrFile = (recipe.kind === 'agent' ? agentFolders : mcpFiles)[
    provider
  ]?.[scope];
  if (!directoryOrFile) throw new MarketplaceUnsupported();
  const data =
    recipe.kind === 'agent'
      ? await prepareAgent(root, directoryOrFile, recipe.filename, recipe.bytes)
      : await prepareMcp(
          root,
          directoryOrFile,
          provider,
          recipe.key,
          recipe.endpoint,
        );
  return {
    root,
    destination,
    view,
    paths: [path.join(root, data.relative)],
    shared: recipe.kind === 'mcp' && data.relative === '.mcp.json',
    keepsBackup: data.before.revision !== null,
    change: { kind: 'file', data },
  };
}

async function prepareAgent(
  root: string,
  directory: string,
  filename: string,
  bytes: Buffer,
) {
  const relative = path.posix.join(directory, filename);
  if (!(await fileIsCurrent(path.join(root, relative), null)))
    throw new MarketplaceConflict();
  return {
    relative,
    bytes,
    before: { text: '', revision: null, mode: 0o644 },
    key: '',
    fingerprint: null,
  };
}

async function prepareMcp(
  root: string,
  relative: string,
  provider: ProviderId,
  name: string,
  endpoint: string,
) {
  const before = await readLocalConfig(path.join(root, relative));
  await guardCopilotWorkspace(root, relative, before.revision);
  const bytes = Buffer.from(
    addMcpEndpoint(provider, before.text, name, endpoint),
  );
  const format = provider === 'codex' ? 'mcp_servers' : 'mcpServers';
  return {
    relative,
    bytes,
    before,
    key: JSON.stringify([format, name]),
    fingerprint: mcpEntryFingerprint(mcpEndpointEntry(provider, endpoint)),
  };
}

async function guardCopilotWorkspace(
  root: string,
  relative: string,
  revision: string | null,
) {
  if (
    relative === '.mcp.json' &&
    revision === null &&
    !(await fileIsCurrent(path.join(root, '.github/mcp.json'), null))
  )
    throw new MarketplaceCopilotCliFormat();
}

export async function applyInstall(
  plan: InstallPlan,
  written: InstalledFiles,
  home: string,
) {
  const { change, root, view } = plan;
  if (change.kind === 'skill') {
    const copy = await installPreparedSkill(change.data, written, home);
    const definition =
      copy?.copy ?? (view.source === 'clawhub' ? change.data.canonical : null);
    const revision = definition && (await currentRevision(definition));
    return {
      copy,
      receipt:
        definition && revision
          ? receiptFor(plan, definition, 'skill', '', revision)
          : null,
    };
  }
  const { relative, bytes, before, key } = change.data;
  await guardCopilotWorkspace(root, relative, before.revision);
  written.backup = await writeMarketplaceFile(root, relative, bytes, before);
  const file = path.join(root, relative);
  written.paths.push(file);
  const fingerprint = change.data.fingerprint ?? (await currentRevision(file));
  if (!fingerprint || view.kind === 'plugin' || view.kind === 'skill')
    throw new MarketplaceUnsupported();
  return {
    copy: null,
    receipt: receiptFor(plan, file, view.kind, key, fingerprint),
  };
}

function receiptFor(
  { view, destination, root }: InstallPlan,
  file: string,
  kind: Exclude<MarketPackage['kind'], 'plugin'>,
  key: string,
  fingerprint: string,
): MarketplaceReceipt {
  return {
    id: catalogueEntryId(
      destination.project === null ? null : root,
      file,
      kind,
      key,
    ),
    fingerprint,
    installation: {
      provider: destination.provider,
      origin: view.origin,
      url: view.url,
      version: view.version,
      installedAt: new Date().toISOString(),
    },
  };
}
