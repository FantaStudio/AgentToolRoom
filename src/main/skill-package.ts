import { createHash, hash } from 'node:crypto';
import { lstat, mkdir, realpath, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { mapLimited } from '../local-files/concurrency';
import {
  directoryEntries,
  errorCode,
  readBoundedFile,
} from '../local-files/metadata';
import { fileRevision } from '../local-files/revision';
import { frontMatter } from '../local-files/yaml-metadata';

export const maxPackageFiles = 256;
export const maxPackageBytes = 24 * 1024 * 1024;
export const maxSkillMarkdownBytes = 512 * 1024;

export interface SkillFile {
  relative: string;
  bytes: Buffer;
  executable: boolean;
}

export function hasSkillName(files: readonly SkillFile[], name: string) {
  const definition = files.find(({ relative }) => relative === 'SKILL.md');
  return (
    !!definition &&
    frontMatter(definition.bytes.toString('utf8'))?.name === name
  );
}

export class InvalidSkillPackage extends Error {}

export function skillDefinition(fields: Record<string, unknown> | undefined) {
  const name = fields?.name;
  const description = fields?.description;
  if (
    typeof name !== 'string' ||
    !/^[a-z\d]+(?:-[a-z\d]+)*$/u.test(name) ||
    name.length > 64 ||
    !isSkillPath(name) ||
    name === 'constructor' ||
    typeof description !== 'string'
  )
    return null;
  const summary = description.trim().slice(0, 2048);
  return summary ? { name, description: summary } : null;
}

export function isSkillPath(relative: string) {
  const parts = relative.split('/');
  return (
    relative.length <= 512 &&
    parts.length <= 16 &&
    parts.every(
      (part) =>
        part.length > 0 &&
        !/(?:^\.|[. ]$|[<>:"\\|?*])/u.test(part) &&
        Buffer.from(part).every((byte) => byte >= 32) &&
        !/^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/iu.test(part),
    )
  );
}

export function isPortableAsset(relative: string) {
  return !relative
    .split('/')
    .some(
      (part) =>
        part.startsWith('.') ||
        ['node_modules', '__pycache__', '__pypackages__'].includes(part),
    );
}

export function isProtectedAsset(relative: string) {
  const parts = relative.toLowerCase().split('/');
  return parts.some(
    (part) =>
      /^(?:auth|credentials|secrets|tokens?|service-account)\.json$/u.test(
        part,
      ) ||
      /\.(?:key|pem|p12|pfx)$/u.test(part) ||
      /^id_(?:rsa|dsa|ecdsa(?:_sk)?|ed25519(?:_sk)?|xmss)$/u.test(part),
  );
}

export async function directoryBelow(root: string, relative: string) {
  if ((await realpath(root)) !== root) throw new InvalidSkillPackage();
  if (relative === '.') return root;
  async function create(parent: string, part: string) {
    const directory = path.join(parent, part);
    try {
      await mkdir(directory);
    } catch (error) {
      if (errorCode(error) !== 'EEXIST') throw error;
    }
    if ((await realpath(directory)) !== directory) {
      throw new InvalidSkillPackage();
    }
    return directory;
  }
  return relative
    .split('/')
    .reduce(
      (next, part) => next.then((parent) => create(parent, part)),
      Promise.resolve(root),
    );
}

export async function readStableFile(file: string, maxBytes: number) {
  if ((await realpath(file)) !== file) throw new InvalidSkillPackage();
  return readBoundedFile(file, maxBytes);
}

export async function readSkillPackage(
  root: string,
  sourceRevision: string,
  unattended = false,
) {
  const files: SkillFile[] = [];
  let remaining = maxPackageBytes;
  let visited = 0;
  async function append(relative: string) {
    const maximum = relative === 'SKILL.md' ? maxSkillMarkdownBytes : remaining;
    const {
      bytes,
      mode,
      sourceRevision: revision,
    } = await readStableFile(
      path.join(root, relative),
      Math.min(maximum, remaining),
    );
    if (relative === 'SKILL.md' && revision !== sourceRevision) {
      throw new InvalidSkillPackage();
    }
    remaining -= bytes.length;
    files.push({ relative, bytes, executable: (mode & 0o111) !== 0 });
  }
  async function collect(relative: string): Promise<void> {
    const { entries, truncated } = await directoryEntries(
      path.join(root, relative),
      [root],
      unattended,
    );
    if (truncated) throw new InvalidSkillPackage();
    async function visit(entry: (typeof entries)[number]) {
      const name = relative ? `${relative}/${entry.name}` : entry.name;
      if (!isPortableAsset(name)) {
        if (unattended && entry.name !== '.DS_Store')
          throw new InvalidSkillPackage();
        return;
      }
      visited++;
      if (
        visited > maxPackageFiles ||
        !isSkillPath(name) ||
        isProtectedAsset(name)
      ) {
        throw new InvalidSkillPackage();
      }
      if (entry.isDirectory()) await collect(name);
      else if (entry.isFile()) await append(name);
      else throw new InvalidSkillPackage();
    }
    await entries.reduce(
      (next, entry) => next.then(() => visit(entry)),
      Promise.resolve(),
    );
  }
  await collect('');
  if (!files.some(({ relative }) => relative === 'SKILL.md'))
    throw new InvalidSkillPackage();
  return files;
}

export async function writeSkillPackage(root: string, files: SkillFile[]) {
  // Publish the definition last so a concurrent inventory scan sees a full skill.
  const definition = files.find(({ relative }) => relative === 'SKILL.md');
  if (!definition) throw new InvalidSkillPackage();
  async function write({ relative, bytes, executable }: SkillFile) {
    const parent = path.posix.dirname(relative);
    const directory = await directoryBelow(root, parent);
    await writeFile(
      path.join(directory, path.posix.basename(relative)),
      bytes,
      {
        flag: 'wx',
        mode: executable ? 0o755 : 0o644,
      },
    );
  }
  const assets = files.filter((file) => file !== definition);
  const written = await mapLimited(assets, 4, (file) =>
    write(file).then(
      () => true,
      () => false,
    ),
  );
  if (written.includes(false)) throw new InvalidSkillPackage();
  await write(definition);
}

export async function createSkillDirectory(
  root: string,
  collection: string,
  name: string,
  files: SkillFile[],
) {
  const parent = await directoryBelow(root, collection);
  const directory = path.join(parent, name);
  try {
    await mkdir(directory);
  } catch (error) {
    if (errorCode(error) === 'EEXIST') return null;
    throw error;
  }
  try {
    await writeSkillPackage(directory, files);
    return directory;
  } catch (error) {
    await rm(directory, { recursive: true, force: true });
    throw error;
  }
}

function lineFeeds(bytes: Buffer) {
  return bytes.includes(0) || !bytes.includes('\r\n')
    ? bytes
    : Buffer.from(bytes.toString('latin1').replaceAll('\r\n', '\n'), 'latin1');
}

export function installedContentHash(files: readonly SkillFile[]) {
  const hash = createHash('sha256');
  const ordered = files
    .filter(({ relative }) => path.posix.basename(relative) !== 'metadata.json')
    .sort((a, b) =>
      Buffer.compare(Buffer.from(a.relative), Buffer.from(b.relative)),
    );
  for (const { relative, bytes } of ordered) {
    const content = lineFeeds(bytes);
    hash.update(`${relative}\0${String(content.length)}\0`).update(content);
  }
  return hash.digest('hex');
}

export function gitBlobHash(bytes: Buffer) {
  // GitHub supplies SHA-1 object IDs for the upstream comparison.
  const header = Buffer.from(`blob ${String(bytes.length)}\0`);
  return hash('sha1', Buffer.concat([header, bytes]));
}

type SkillBlob = Pick<SkillFile, 'relative' | 'executable'> & { sha: string };

export function skillBlobFingerprint(files: readonly SkillBlob[]) {
  const digest = createHash('sha256');
  const ordered = [...files].sort((a, b) =>
    Buffer.compare(Buffer.from(a.relative), Buffer.from(b.relative)),
  );
  for (const { relative, sha, executable } of ordered) {
    const mode = executable && process.platform !== 'win32' ? 'x' : '-';
    digest.update(`${relative}\0${mode}${sha}`);
  }
  return digest.digest('hex');
}

export function skillGitFingerprints(files: readonly SkillFile[]) {
  const exact: SkillBlob[] = [];
  const checkedOut: SkillBlob[] = [];
  let converted = false;
  for (const { relative, executable, bytes } of files) {
    const file = { relative, executable, sha: gitBlobHash(bytes) };
    const normalized = /\.(?:cmd|bat)$/iu.test(relative)
      ? lineFeeds(bytes)
      : bytes;
    exact.push(file);
    if (normalized === bytes) {
      checkedOut.push(file);
      continue;
    }
    converted = true;
    checkedOut.push({ ...file, sha: gitBlobHash(normalized) });
  }
  const fingerprint = skillBlobFingerprint(exact);
  return converted
    ? [fingerprint, skillBlobFingerprint(checkedOut)]
    : [fingerprint];
}

export function skillPackageFingerprint(files: readonly SkillFile[]) {
  const digest = createHash('sha256');
  const ordered = [...files].sort((a, b) =>
    Buffer.compare(Buffer.from(a.relative), Buffer.from(b.relative)),
  );
  for (const { relative, bytes, executable } of ordered) {
    const mode = executable && process.platform !== 'win32' ? 'x' : '-';
    digest
      .update(`${relative}\0${mode}${String(bytes.length)}\0`)
      .update(bytes);
  }
  return digest.digest('hex');
}

export async function currentRevision(file: string) {
  if ((await realpath(file)) !== file) return null;
  const stat = await lstat(file, { bigint: true });
  return stat.isFile() ? fileRevision(stat) : null;
}
