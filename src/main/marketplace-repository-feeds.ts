import * as z from 'zod/mini';
import {
  repositorySchema,
  skillWebSourceSchema,
} from '../contracts/skill-management';
import { marketCategory } from './marketplace-categories';
import {
  marketIdentity,
  marketMeasures,
  marketText,
  pageListings,
} from './marketplace-feed';
import type { FeedReader, MarketListing } from './marketplace-feed';

const copilotRepository = 'github/awesome-copilot';
const anthropicRepository = 'anthropics/skills';
const voltRepository = 'VoltAgent/awesome-claude-code-subagents';
const manifestRowLimit = 5000;

const pluginManifests = {
  codex: ['openai/plugins', 'main', '.agents/plugins/marketplace.json'],
  copilot: [
    copilotRepository,
    'marketplace',
    '.github/plugin/marketplace.json',
  ],
  'claude-official': [
    'anthropics/claude-plugins-official',
    'main',
    '.claude-plugin/marketplace.json',
  ],
  'claude-community': [
    'anthropics/claude-plugins-community',
    'main',
    '.claude-plugin/marketplace.json',
  ],
  'claude-work': [
    'anthropics/knowledge-work-plugins',
    'main',
    '.claude-plugin/marketplace.json',
  ],
  cursor: ['cursor/plugins', 'main', '.cursor-plugin/marketplace.json'],
} as const;
type PluginSource = keyof typeof pluginManifests;

const rows = z.array(z.unknown());
const manifest = z.object({ plugins: rows });
const slug = z.string().check(z.regex(/^[a-z\d][a-z\d-]{0,100}$/u));
const pluginRow = z.object({
  name: slug,
  description: z.optional(z.string()),
  version: z.optional(z.string()),
  category: z.optional(z.string()),
  repository: z.optional(z.string()),
  homepage: z.optional(z.string()),
  source: z.unknown(),
});
const locationFields = z.object({
  source: z.enum(['local', 'url', 'git-subdir', 'github']),
  path: z.optional(z.string()),
  url: z.optional(z.string()),
  repo: z.optional(repositorySchema),
});
const repositoryPath =
  /^[A-Za-z\d][A-Za-z\d_.-]*(?:\/[A-Za-z\d][A-Za-z\d_.-]*)*$/u;
const agentPath = z.string().check(z.maxLength(256));
const copilotAgentRow = z.object({
  type: z.literal('file'),
  path: agentPath.check(z.regex(/^agents\/[A-Za-z\d_.-]+\.agent\.md$/u)),
});
const voltAgentRow = z.object({
  type: z.literal('blob'),
  path: agentPath.check(z.regex(/^categories\/[a-z\d-]+\/[a-z\d-]+\.md$/u)),
});
const voltTree = z.object({ tree: rows, truncated: z.literal(false) });
const skillGroup = z.object({ skills: z.array(z.unknown()) });
const skillDirectory = z
  .string()
  .check(z.regex(/^\.\/skills\/[a-z\d][a-z\d-]{0,100}$/u));
const geminiRow = z.object({
  fullName: repositorySchema,
  url: skillWebSourceSchema,
  repoDescription: z.optional(z.nullable(z.string())),
  extensionName: z.optional(z.nullable(z.string())),
  extensionVersion: z.optional(z.nullable(z.string())),
  extensionDescription: z.optional(z.nullable(z.string())),
  stars: z.optional(z.unknown()),
});

function rawManifest(repository: string, ref: string, file: string) {
  return new URL(
    `https://raw.githubusercontent.com/${repository}/${ref}/${file}`,
  );
}

function webAddress(value: unknown) {
  const parsed = skillWebSourceSchema.safeParse(value);
  return parsed.success ? parsed.data : null;
}

function pluginOrigin(source: PluginSource, plugin: z.infer<typeof pluginRow>) {
  const [repository, ref, file] = pluginManifests[source];
  const location = locationFields.safeParse(plugin.source).data;
  const externalRepo = location?.repo
    ? `https://github.com/${location.repo}`
    : null;
  const external =
    webAddress(location?.url ?? plugin.repository) ?? externalRepo;
  const publisher = external ? URL.parse(external) : null;
  const github =
    publisher?.origin === 'https://github.com'
      ? repositorySchema.safeParse(
          publisher.pathname
            .split('/')
            .slice(1, 3)
            .join('/')
            .replace(/\.git$/u, ''),
        ).data
      : undefined;
  const localPath = location?.source === 'local' ? location.path : undefined;
  const route = typeof plugin.source === 'string' ? plugin.source : localPath;
  const directory = route?.replace(/^\.\//u, '') ?? '';
  const url =
    webAddress(plugin.homepage) ??
    external ??
    webAddress(route) ??
    (directory.length <= 256 && repositoryPath.test(directory)
      ? `https://github.com/${repository}/tree/${ref}/${directory}`
      : `https://github.com/${repository}/blob/${ref}/${file}`);
  return { origin: github ?? publisher?.hostname ?? repository, url };
}

export function readManifestPlugins(source: PluginSource): FeedReader {
  return async (read, request) => {
    const [repository, ref, file] = pluginManifests[source];
    const response = await read(rawManifest(repository, ref, file), 'document');
    if ('state' in response) return response;
    const parsed = manifest.safeParse(response.value);
    if (!parsed.success) return { state: 'unavailable' };
    const listings = parsed.data.plugins
      .slice(0, manifestRowLimit)
      .flatMap((row): MarketListing[] => {
        const plugin = pluginRow.safeParse(row);
        if (!plugin.success) return [];
        const { name, description, version, category } = plugin.data;
        const summary = marketText(description, 2048);
        return [
          {
            item: {
              id: marketIdentity([source, repository, name]),
              kind: 'plugin',
              category: marketCategory(
                name,
                `${summary ?? ''} ${category ?? ''}`,
              ),
              name,
              description: summary,
              source,
              ...pluginOrigin(source, plugin.data),
              version: marketText(version, 256),
              setup: 'editor',
            },
            asset: { kind: 'host' },
          },
        ];
      });
    return pageListings(
      listings,
      request,
      parsed.data.plugins.length <= manifestRowLimit,
    );
  };
}

export const readAnthropicSkills: FeedReader = async (read, request) => {
  const response = await read(
    rawManifest(anthropicRepository, 'main', '.claude-plugin/marketplace.json'),
    'document',
  );
  if ('state' in response) return response;
  const parsed = manifest.safeParse(response.value);
  if (!parsed.success) return { state: 'unavailable' };
  const directories = parsed.data.plugins.flatMap(
    (row) => skillGroup.safeParse(row).data?.skills ?? [],
  );
  const listings = directories
    .slice(0, manifestRowLimit)
    .flatMap((row): MarketListing[] => {
      const directory = skillDirectory.safeParse(row);
      if (!directory.success) return [];
      const file = `${directory.data.slice(2)}/SKILL.md`;
      const name = directory.data.slice('./skills/'.length);
      return [
        {
          item: {
            id: marketIdentity(['anthropic-skills', file]),
            kind: 'skill',
            category: marketCategory(name, null),
            name,
            description: null,
            loadDescription: true,
            source: 'anthropic-skills',
            origin: anthropicRepository,
            url: `https://github.com/${anthropicRepository}/blob/main/${file}`,
            version: null,
            setup: 'ready',
          },
          description: {
            format: 'skill-file',
            url: rawManifest(anthropicRepository, 'main', file).href,
          },
          asset: {
            kind: 'skill',
            repository: anthropicRepository,
            ref: 'main',
            file,
            hint: null,
          },
        },
      ];
    });
  return pageListings(
    listings,
    request,
    directories.length <= manifestRowLimit,
  );
};

export function readRepositoryAgents(
  source: 'copilot' | 'voltagent',
): FeedReader {
  const isClaude = source === 'voltagent';
  const repository = isClaude ? voltRepository : copilotRepository;
  const schema = isClaude ? voltAgentRow : copilotAgentRow;
  const extension = isClaude ? '.md' : '.agent.md';
  return async (read, request) => {
    const endpoint = isClaude
      ? 'git/trees/main?recursive=1'
      : 'contents/agents';
    const response = await read(
      new URL(`https://api.github.com/repos/${repository}/${endpoint}`),
      'document',
    );
    if ('state' in response) return response;
    const files = isClaude
      ? voltTree.safeParse(response.value).data?.tree
      : rows.safeParse(response.value).data;
    if (!files) return { state: 'unavailable' };
    const listings = files.slice(0, 1000).flatMap((row): MarketListing[] => {
      const file = schema.safeParse(row).data?.path;
      if (!file) return [];
      const name = file.slice(file.lastIndexOf('/') + 1, -extension.length);
      return [
        {
          item: {
            id: marketIdentity([source, repository, file]),
            kind: 'agent',
            category: marketCategory(name, null),
            name,
            description: null,
            source,
            origin: repository,
            url: `https://github.com/${repository}/blob/main/${file}`,
            version: null,
            setup: 'ready',
          },
          asset: {
            kind: 'agent',
            repository,
            ref: 'main',
            file,
            hint: null,
            ...(isClaude ? { agentProvider: 'claude' } : {}),
          },
        },
      ];
    });
    return pageListings(listings, request, files.length < 1000);
  };
}

export const readGeminiExtensions: FeedReader = async (read, request) => {
  const response = await read(
    new URL('https://geminicli.com/extensions.json'),
    'document',
  );
  if ('state' in response) return response;
  const parsed = rows.safeParse(response.value);
  if (!parsed.success) return { state: 'unavailable' };
  const listings = parsed.data
    .slice(0, manifestRowLimit)
    .flatMap((row): MarketListing[] => {
      const extension = geminiRow.safeParse(row);
      if (!extension.success) return [];
      const {
        fullName,
        extensionName,
        extensionDescription,
        repoDescription,
        extensionVersion,
        stars,
        url,
      } = extension.data;
      if (!url.startsWith('https://github.com/')) return [];
      const name =
        marketText(extensionName ?? '', 256) ??
        fullName.split('/')[1] ??
        fullName;
      const description = marketText(
        extensionDescription ?? repoDescription ?? '',
        2048,
      );
      return [
        {
          item: {
            id: marketIdentity(['gemini', fullName.toLowerCase(), name]),
            kind: 'plugin',
            category: marketCategory(name, description),
            name,
            description,
            measures: marketMeasures({ 'repository-stars': stars }),
            source: 'gemini',
            origin: fullName,
            url,
            version: marketText(extensionVersion ?? '', 256),
            setup: 'editor',
          },
          asset: { kind: 'host' },
        },
      ];
    });
  return pageListings(
    listings,
    request,
    parsed.data.length <= manifestRowLimit,
  );
};
