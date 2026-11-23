import { link, mkdtemp, rename, rm, writeFile } from 'node:fs/promises';
import { isUtf8 } from 'node:buffer';
import path from 'node:path';
import { applyEdits, modify, parse as parseJsonc } from 'jsonc-parser';
import type { ParseError } from 'jsonc-parser';
import { parse as parseToml } from 'smol-toml';
import * as z from 'zod/mini';
import type { ProviderId } from '../contracts/catalogue';
import { errorCode, maxMetadataBytes } from '../local-files/metadata';
import {
  currentRevision,
  directoryBelow,
  readStableFile,
} from './skill-package';

export class MarketplaceConflict extends Error {}
export class MarketplaceUnsupported extends Error {}
export class MarketplaceStale extends Error {}
export class MarketplaceUnavailable extends Error {}
export class MarketplaceRateLimited extends Error {}
export class MarketplaceCopilotCliFormat extends Error {}
export class MarketplaceRecovery extends Error {
  constructor(
    readonly file: string,
    readonly publishedFile: string | null = null,
  ) {
    super('The previous configuration was retained');
  }
}

export type LocalConfig = {
  text: string;
  revision: string | null;
  mode: number;
};

export type InstalledFiles = { paths: string[]; backup: string | null };

const recordSchema = z.record(z.string(), z.unknown());

export async function readLocalConfig(file: string): Promise<LocalConfig> {
  try {
    const { bytes, sourceRevision, mode } = await readStableFile(
      file,
      maxMetadataBytes,
    );
    if (!isUtf8(bytes)) throw new MarketplaceUnsupported();
    return { text: bytes.toString('utf8'), revision: sourceRevision, mode };
  } catch (error) {
    if (errorCode(error) !== 'ENOENT') throw error;
    return { text: '', revision: null, mode: 0o600 };
  }
}

function object(value: unknown) {
  const valid = recordSchema.safeParse(value);
  if (!valid.success) throw new MarketplaceUnsupported();
  return valid.data;
}

export function mcpEndpointEntry(provider: ProviderId, endpoint: string) {
  return provider === 'copilot'
    ? { type: 'http', url: endpoint, tools: ['*'] }
    : { url: endpoint };
}

function jsoncObject(text: string) {
  const errors: ParseError[] = [];
  const input: unknown = parseJsonc(text, errors, { allowTrailingComma: true });
  if (errors.length) throw new MarketplaceUnsupported();
  return object(input);
}

function tomlObject(text: string) {
  try {
    const input: unknown = parseToml(text);
    return object(input);
  } catch {
    throw new MarketplaceUnsupported();
  }
}

function ensureFree(table: unknown, key: string) {
  if (table !== undefined && Object.hasOwn(object(table), key))
    throw new MarketplaceConflict();
}

export function addMcpEndpoint(
  provider: ProviderId,
  text: string,
  key: string,
  endpoint: string,
) {
  if (
    !/^[A-Za-z\d_-]{1,80}$/u.test(key) ||
    ['__proto__', 'constructor', 'prototype'].includes(key)
  )
    throw new MarketplaceUnsupported();
  if (provider === 'codex') {
    const previous = tomlObject(text);
    ensureFree(previous.mcp_servers, key);
    const eol = text.includes('\r\n') ? '\r\n' : '\n';
    const gap = text.endsWith('\n') ? eol : eol.repeat(2);
    const separator = text ? gap : '';
    const next = `${text}${separator}[mcp_servers.${key}]${eol}url = ${JSON.stringify(endpoint)}${eol}`;
    tomlObject(next);
    return next;
  }
  const previous = text || '{}';
  const document = jsoncObject(previous);
  if (
    provider === 'copilot' &&
    !Object.hasOwn(document, 'mcpServers') &&
    Object.keys(document).length
  )
    throw new MarketplaceCopilotCliFormat();
  ensureFree(document.mcpServers, key);
  const entry = mcpEndpointEntry(provider, endpoint);
  const next = applyEdits(
    previous,
    modify(previous, ['mcpServers', key], entry, {
      formattingOptions: {
        tabSize: 2,
        insertSpaces: true,
        eol: text.includes('\r\n') ? '\r\n' : '\n',
      },
    }),
  );
  if (!Object.hasOwn(object(jsoncObject(next).mcpServers), key))
    throw new MarketplaceUnsupported();
  return next.endsWith('\n') ? next : `${next}\n`;
}

export async function fileIsCurrent(file: string, revision: string | null) {
  try {
    const observed = await currentRevision(file);
    return observed !== null && observed === revision;
  } catch (error) {
    if (errorCode(error) === 'ENOENT') return revision === null;
    throw error;
  }
}

export async function writeMarketplaceFile(
  root: string,
  relative: string,
  bytes: Buffer,
  before: LocalConfig,
) {
  if (bytes.length > maxMetadataBytes) throw new MarketplaceUnsupported();
  const directory = await directoryBelow(root, path.posix.dirname(relative));
  const file = path.join(directory, path.posix.basename(relative));
  const staging = await mkdtemp(path.join(directory, '.toolroom-market-'));
  let retain = false;
  try {
    const staged = path.join(staging, 'incoming');
    await writeFile(staged, bytes, { mode: before.mode, flag: 'wx' });
    if (before.revision === null) {
      await publish(staged, file);
      return null;
    }
    await writeFile(path.join(staging, '.gitignore'), '*\n', {
      flag: 'wx',
      mode: 0o600,
    });
    const backup = await replaceConfig(staged, file, before);
    retain = true;
    return backup;
  } catch (error) {
    retain = error instanceof MarketplaceRecovery;
    throw error;
  } finally {
    const cleanup = retain ? path.join(staging, 'incoming') : staging;
    await rm(cleanup, { recursive: true, force: true }).catch(() => undefined);
  }
}

async function publish(staged: string, file: string) {
  try {
    await link(staged, file);
  } catch (error) {
    if (errorCode(error) === 'EEXIST') throw new MarketplaceConflict();
    throw error;
  }
}

async function replaceConfig(
  staged: string,
  file: string,
  before: LocalConfig,
) {
  if (!(await fileIsCurrent(file, before.revision)))
    throw new MarketplaceStale();
  const previous = path.join(path.dirname(staged), 'previous');
  await rename(file, previous);
  let moved: LocalConfig;
  try {
    moved = await readLocalConfig(previous);
    if (moved.text !== before.text || moved.mode !== before.mode)
      throw new MarketplaceStale();
    await publish(staged, file);
  } catch (error) {
    try {
      await link(previous, file);
    } catch {
      // Another writer can acquire the destination while the previous file is held.
      throw new MarketplaceRecovery(previous);
    }
    throw error;
  }
  // A writer with the original file open can still save through that handle.
  const originalUnchanged = await fileIsCurrent(previous, moved.revision).catch(
    () => false,
  );
  if (!originalUnchanged) throw new MarketplaceRecovery(previous, file);
  return previous;
}
