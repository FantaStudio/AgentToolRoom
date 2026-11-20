import { mkdir, realpath, stat } from 'node:fs/promises';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import {
  customSourceSchema,
  marketplaceReceiptSchema,
} from '../contracts/catalogue';
import type { CatalogueMutation } from '../contracts/catalogue';
import { skillIdSchema } from '../contracts/skill-management';
import { customFileFormat } from './locations';

const maxProjects = 25;
const maxSources = 25;

export class ProjectLimitError extends Error {}
export class SourceLimitError extends Error {}
export class InvalidSourceError extends Error {}

async function validateMutation(mutation: CatalogueMutation | null) {
  if (
    !mutation ||
    mutation.type === 'remove-source' ||
    mutation.type === 'mark-skill' ||
    mutation.type === 'record-marketplace-install'
  )
    return mutation;
  if (!path.isAbsolute(mutation.path)) throw new InvalidSourceError();
  const canonical = await realpath(mutation.path);
  const info = await stat(canonical);
  if (mutation.type === 'add-source' && mutation.kind === 'file') {
    if (!info.isFile() || !customFileFormat(mutation.provider, canonical)) {
      throw new InvalidSourceError();
    }
  } else if (!info.isDirectory()) {
    throw new InvalidSourceError();
  }
  return { ...mutation, path: canonical };
}

function addProject(db: DatabaseSync, root: string) {
  const known = db
    .prepare('SELECT path FROM projects WHERE path = ?')
    .get(root);
  if (known) return;
  const record = db.prepare('SELECT COUNT(*) AS total FROM projects').get();
  if (typeof record?.total !== 'number')
    throw new Error('Invalid project registry');
  if (record.total >= maxProjects) throw new ProjectLimitError();
  db.prepare('INSERT INTO projects(path) VALUES (?)').run(root);
}

function addSource(
  db: DatabaseSync,
  source: Extract<CatalogueMutation, { type: 'add-source' }>,
) {
  const { provider, kind, path: file } = source;
  const known = db
    .prepare(
      'SELECT id FROM custom_sources WHERE provider = ? AND kind = ? AND path = ?',
    )
    .get(provider, kind, file);
  if (known) return;
  const record = db
    .prepare('SELECT COUNT(*) AS total FROM custom_sources')
    .get();
  if (typeof record?.total !== 'number')
    throw new Error('Invalid source registry');
  if (record.total >= maxSources) throw new SourceLimitError();
  db.prepare(
    'INSERT INTO custom_sources(provider, kind, path) VALUES (?, ?, ?)',
  ).run(provider, kind, file);
}

function applyMutation(db: DatabaseSync, mutation: CatalogueMutation) {
  db.exec('BEGIN IMMEDIATE');
  try {
    switch (mutation.type) {
      case 'attach-project':
        addProject(db, mutation.path);
        break;
      case 'add-source':
        addSource(db, mutation);
        break;
      case 'remove-source':
        db.prepare('DELETE FROM custom_sources WHERE id = ?').run(mutation.id);
        break;
      case 'mark-skill':
        if (mutation.own)
          db.prepare('INSERT OR IGNORE INTO own_skills(id) VALUES (?)').run(
            mutation.id,
          );
        else db.prepare('DELETE FROM own_skills WHERE id = ?').run(mutation.id);
        break;
      case 'record-marketplace-install':
        db.prepare(
          'INSERT OR REPLACE INTO marketplace_installs(id, received) VALUES (?, ?)',
        ).run(mutation.receipt.id, JSON.stringify(mutation.receipt));
        db.exec(`DELETE FROM marketplace_installs WHERE rowid IN (
          SELECT rowid FROM marketplace_installs ORDER BY rowid DESC LIMIT -1 OFFSET 2000
        )`);
        break;
    }
    db.exec('COMMIT');
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
}

export async function catalogueRoots(
  database: string,
  change: CatalogueMutation | null,
) {
  const mutation = await validateMutation(change);
  await mkdir(path.dirname(database), { recursive: true });
  const db = new DatabaseSync(database, { timeout: 2500 });
  try {
    db.exec(`
      CREATE TABLE IF NOT EXISTS projects (
        path TEXT PRIMARY KEY NOT NULL CHECK (length(path) BETWEEN 1 AND 4096)
      ) STRICT;
      CREATE TABLE IF NOT EXISTS own_skills (
        id TEXT PRIMARY KEY NOT NULL CHECK (length(id) = 64)
      ) STRICT;
      CREATE TABLE IF NOT EXISTS marketplace_installs (
        id TEXT PRIMARY KEY NOT NULL CHECK (length(id) = 64),
        received TEXT NOT NULL
      ) STRICT;
      CREATE TABLE IF NOT EXISTS custom_sources (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        provider TEXT NOT NULL,
        kind TEXT NOT NULL CHECK (kind IN ('directory', 'file')),
        path TEXT NOT NULL CHECK (length(path) BETWEEN 1 AND 4096),
        UNIQUE(provider, kind, path)
      ) STRICT;
    `);
    if (mutation) applyMutation(db, mutation);
    const projects = db
      .prepare('SELECT path FROM projects ORDER BY path LIMIT ?')
      .all(maxProjects)
      .flatMap(({ path: value }) =>
        typeof value === 'string' && path.isAbsolute(value) ? [value] : [],
      );
    const sources = db
      .prepare(
        'SELECT id, provider, kind, path FROM custom_sources ORDER BY id LIMIT ?',
      )
      .all(maxSources)
      .flatMap((row) => {
        const source = customSourceSchema.safeParse(row);
        return source.success && path.isAbsolute(source.data.path)
          ? [source.data]
          : [];
      });
    const marks = new Set(
      db
        .prepare('SELECT id FROM own_skills')
        .all()
        .flatMap(({ id }) => {
          const parsed = skillIdSchema.safeParse(id);
          return parsed.success ? [parsed.data] : [];
        }),
    );
    const receipts = db
      .prepare('SELECT received FROM marketplace_installs LIMIT 2000')
      .all()
      .flatMap(({ received }) => {
        if (typeof received !== 'string' || received.length > 8192) return [];
        try {
          const parsed = marketplaceReceiptSchema.safeParse(
            JSON.parse(received),
          );
          return parsed.success ? [[parsed.data.id, parsed.data] as const] : [];
        } catch {
          return [];
        }
      });
    return { projects, sources, marks, receipts: new Map(receipts) };
  } finally {
    db.close();
  }
}
