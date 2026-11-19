import { mkdir, realpath, stat } from 'node:fs/promises';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

const maxProjects = 25;

export class ProjectLimitError extends Error {}

export async function projectRoots(
  database: string,
  project: string | null,
): Promise<string[]> {
  const root = project ? await realpath(project) : null;
  if (root && !(await stat(root)).isDirectory())
    throw new Error('Project is not a directory');

  await mkdir(path.dirname(database), { recursive: true });
  const db = new DatabaseSync(database, { timeout: 2500 });
  try {
    db.exec(`
      CREATE TABLE IF NOT EXISTS projects (
        path TEXT PRIMARY KEY NOT NULL CHECK (length(path) BETWEEN 1 AND 4096)
      ) STRICT
    `);
    if (root) {
      db.exec('BEGIN IMMEDIATE');
      try {
        const record = db
          .prepare('SELECT COUNT(*) AS total FROM projects')
          .get();
        const known = db
          .prepare('SELECT path FROM projects WHERE path = ?')
          .get(root);
        if (typeof record?.total !== 'number')
          throw new Error('Invalid project registry');
        if (!known && record.total >= maxProjects)
          throw new ProjectLimitError();
        db.prepare('INSERT OR IGNORE INTO projects(path) VALUES (?)').run(root);
        db.exec('COMMIT');
      } catch (error) {
        db.exec('ROLLBACK');
        throw error;
      }
    }
    return db
      .prepare('SELECT path FROM projects ORDER BY path LIMIT ?')
      .all(maxProjects)
      .flatMap(({ path: value }) =>
        typeof value === 'string' && path.isAbsolute(value) ? [value] : [],
      );
  } finally {
    db.close();
  }
}
