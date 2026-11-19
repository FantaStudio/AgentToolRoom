import path from 'node:path';
import { parse as parseJsonc } from 'jsonc-parser';
import type { ParseError } from 'jsonc-parser';
import { parse as parseToml } from 'smol-toml';
import { parse as parseYaml } from 'yaml';
import type { EntryKind, McpFormat } from '../contracts/catalogue';
import type { SourceFormat } from './locations';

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
  const parsed: unknown = parseYaml(match[1], {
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
  document: Record<string, unknown>,
  key: McpFormat,
): EntryMetadata[] {
  const collection = document[key];
  if (collection === undefined) return [];
  const servers = object(collection);
  if (!servers) throw new Error('Invalid MCP map');
  return Object.entries(servers).flatMap(([serverName, input]) => {
    const metadata = object(input);
    const name = metadataText(serverName, 256);
    if (!metadata || !name) throw new Error('Invalid MCP definition');
    return [
      {
        key: JSON.stringify([key, serverName]),
        mcpFormat: key,
        kind: 'mcp',
        name,
        description: metadataText(metadata.description, 2048),
        enabled:
          typeof metadata.enabled === 'boolean' ? metadata.enabled : null,
      },
    ];
  });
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
      return mcpEntries(config, 'mcp_servers');
    }
    case 'portable-mcp':
      return mcpEntries(jsonc(text), 'mcpServers');
    case 'vscode-mcp':
      return mcpEntries(jsonc(text), 'servers');
    default:
      return documentEntry(text, format, file);
  }
}
