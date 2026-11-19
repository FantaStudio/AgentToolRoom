import path from 'node:path';
import { parse as parseJsonc } from 'jsonc-parser';
import type { ParseError } from 'jsonc-parser';
import { parse as parseToml } from 'smol-toml';
import { parse as parseYaml } from 'yaml';
import type { EntryKind, McpFormat } from '../contracts/catalogue';
import type { SourceFormat } from './providers';

export interface EntryMetadata {
  key: string;
  kind: EntryKind;
  name: string;
  description: string | null;
  enabled: boolean | null;
  mcpFormat: McpFormat | null;
}

function object(value: unknown): Record<string, unknown> | undefined {
  if (typeof value !== 'object' || value === null || Array.isArray(value))
    return undefined;
  return Object.fromEntries(Object.entries(value));
}

function metadataText(value: unknown, length: number) {
  if (typeof value !== 'string') return null;
  const normalized = value.replace(/\s+/gu, ' ').trim().toWellFormed();
  return normalized ? normalized.slice(0, length) : null;
}

function frontMatter(text: string) {
  const match =
    /^(?:\uFEFF)?---[ \t]*\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)/u.exec(text);
  if (!match?.[1]) return undefined;
  return yamlObject(match[1]);
}

function yamlObject(text: string) {
  const parsed: unknown = parseYaml(text, {
    maxAliasCount: 0,
    schema: 'core',
    logLevel: 'silent',
  });
  return object(parsed);
}

function jsonc(text: string) {
  const errors: ParseError[] = [];
  const parsed: unknown = parseJsonc(text, errors, {
    allowTrailingComma: true,
  });
  if (errors.length) throw new Error('Invalid JSONC metadata');
  const root = object(parsed);
  if (!root) throw new Error('Invalid configuration root');
  return root;
}

function mcpEntries(
  collection: unknown,
  key: McpFormat,
  flagName: 'enabled' | 'disabled' | 'enable' = 'enabled',
): EntryMetadata[] {
  if (collection === undefined) return [];
  const servers = object(collection);
  if (!servers) throw new Error('Invalid MCP map');
  return Object.entries(servers).flatMap(([serverName, input]) => {
    const metadata = object(input);
    const name = metadataText(serverName, 256);
    if (!metadata || !name) throw new Error('Invalid MCP definition');
    const flag = metadata[flagName];
    let enabled: boolean | null = null;
    if (typeof flag === 'boolean')
      enabled = flagName === 'disabled' ? !flag : flag;
    return configuredMcp(name, serverName, key, metadata, enabled);
  });
}

function configuredMcp(
  name: string,
  key: string,
  format: McpFormat,
  metadata: Record<string, unknown>,
  enabled: boolean | null = null,
): EntryMetadata {
  return {
    key: JSON.stringify([format, key]),
    mcpFormat: format,
    kind: 'mcp',
    name,
    description: metadataText(metadata.description, 2048),
    enabled,
  };
}

function configuredAgent(
  key: string,
  name: string,
  description: string | null,
): EntryMetadata {
  return {
    key,
    kind: 'agent',
    name,
    description,
    enabled: null,
    mcpFormat: null,
  };
}

function inlineAgents(collection: unknown): EntryMetadata[] {
  if (collection === undefined) return [];
  const agents = object(collection);
  if (!agents) throw new Error('Invalid agent map');
  return Object.entries(agents).map(([key, input]) => {
    const metadata = object(input);
    const name = metadataText(key, 256);
    if (!metadata || !name) throw new Error('Invalid agent definition');
    return configuredAgent(key, name, metadataText(metadata.description, 2048));
  });
}

function customModes(text: string): EntryMetadata[] {
  const config = yamlObject(text);
  if (!config || !Array.isArray(config.customModes)) {
    throw new Error('Invalid custom mode list');
  }
  return config.customModes.map((input: unknown) => {
    const mode = object(input);
    const slug = metadataText(mode?.slug, 256);
    if (!mode || !slug) throw new Error('Invalid custom mode');
    return configuredAgent(
      slug,
      metadataText(mode.name, 256) ?? slug,
      metadataText(mode.description, 2048) ??
        metadataText(mode.whenToUse, 2048),
    );
  });
}

function continueMcp(text: string): EntryMetadata[] {
  const config = yamlObject(text);
  if (config?.mcpServers === undefined) return [];
  if (!Array.isArray(config.mcpServers))
    throw new Error('Invalid Continue MCP list');
  return config.mcpServers.map((input: unknown) => {
    const server = object(input);
    const name =
      metadataText(server?.name, 256) ?? metadataText(server?.uses, 256);
    if (!server || !name) throw new Error('Invalid Continue MCP definition');
    return configuredMcp(name, name, 'continue-yaml', server);
  });
}

function configEntries(
  text: string,
  format: 'kilo-config' | 'opencode-config' | 'zed-config',
) {
  const config = jsonc(text);
  if (format === 'zed-config') {
    return [
      ...mcpEntries(config.context_servers, 'context_servers'),
      ...inlineAgents(config.agent_servers),
    ];
  }
  // OpenCode v2 groups MCP entries under mcp.servers. Kilo and OpenCode v1 use a flat map.
  const mcp = object(config.mcp);
  const legacyServer = object(mcp?.servers);
  const nested =
    format === 'opencode-config' &&
    mcp &&
    (typeof mcp.timeout === 'number' ||
      (mcp.servers !== undefined &&
        typeof legacyServer?.type !== 'string' &&
        typeof legacyServer?.enabled !== 'boolean'));
  const collection = nested ? mcp.servers : config.mcp;
  const agents =
    format === 'opencode-config'
      ? (config.agents ?? config.agent)
      : config.agent;
  return [
    ...mcpEntries(collection, nested ? 'mcp.servers' : 'mcp'),
    ...inlineAgents(agents),
  ];
}

function documentEntry(
  text: string,
  format: SourceFormat,
  file: string,
): EntryMetadata[] {
  const metadata =
    format === 'toml-agent' ? object(parseToml(text)) : frontMatter(text);
  if (!metadata) throw new Error('Missing definition metadata');
  const kind = format === 'skill' ? 'skill' : 'agent';
  const name = metadataText(metadata.name, 256);
  const fallback =
    kind === 'skill'
      ? path.basename(path.dirname(file))
      : path.basename(file).replace(/(?:\.agent)?\.md$|\.toml$/u, '');
  return [
    {
      key: '',
      kind,
      name: name ?? fallback.slice(0, 256),
      description: metadataText(metadata.description, 2048),
      enabled: null,
      mcpFormat: null,
    },
  ];
}

export function readMetadata(
  text: string,
  format: SourceFormat,
  file: string,
): EntryMetadata[] {
  switch (format) {
    case 'codex-mcp': {
      const config = object(parseToml(text));
      if (!config) throw new Error('Invalid Codex configuration');
      return mcpEntries(config.mcp_servers, 'mcp_servers');
    }
    case 'portable-mcp':
      return mcpEntries(jsonc(text).mcpServers, 'mcpServers');
    case 'disabled-mcp':
      return mcpEntries(jsonc(text).mcpServers, 'mcpServers', 'disabled');
    case 'vscode-mcp':
      return mcpEntries(jsonc(text).servers, 'servers');
    case 'kilo-config':
    case 'opencode-config':
    case 'zed-config':
      return configEntries(text, format);
    case 'zcode-config':
      return mcpEntries(
        object(jsonc(text).mcp)?.servers,
        'mcp.servers',
        'enable',
      );
    case 'custom-modes':
      return customModes(text);
    case 'continue-config':
    case 'continue-directory':
      return continueMcp(text);
    default:
      return documentEntry(text, format, file);
  }
}
