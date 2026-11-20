import { mkdir, mkdtemp, rename, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import * as z from 'zod/mini';
import { pathSchema } from '../contracts/catalogue';
import {
  skillAutoRunSchema,
  skillAutoSourceFields,
} from '../contracts/skill-auto';
import {
  skillIdSchema,
  skillRevisionSchema,
} from '../contracts/skill-management';
import { errorCode, readBoundedFile } from '../local-files/metadata';

const stateSchema = z.strictObject({
  subscriptions: z.record(
    skillIdSchema,
    z.strictObject({
      ...skillAutoSourceFields,
      nextCheck: z.int().check(z.nonnegative()),
      lastRun: z.nullable(skillAutoRunSchema),
    }),
  ),
  folders: z.record(
    pathSchema,
    z.strictObject({
      kind: z.enum(['installer', 'copy']),
      name: z.string().check(z.minLength(1), z.maxLength(256)),
      revision: skillRevisionSchema,
      fingerprint: skillIdSchema,
    }),
  ),
});

const maxStateBytes = 4 * 1024 * 1024;
export type SkillAutoState = z.infer<typeof stateSchema>;
export type TrackedSkillFolder = SkillAutoState['folders'][string];

export class SkillAutoStore {
  private state: SkillAutoState | undefined;
  private queue = Promise.resolve();

  constructor(private readonly file: string) {}

  read() {
    return this.queue.then(() => this.readState());
  }

  change(change: (state: SkillAutoState) => void) {
    const write = this.queue.then(async () => {
      const next = structuredClone(await this.readState());
      change(next);
      await this.save(next);
      this.state = next;
    });
    this.queue = write.catch(() => undefined);
    return write;
  }

  private async readState() {
    if (this.state) return this.state;
    try {
      const { bytes } = await readBoundedFile(this.file, maxStateBytes);
      const data: unknown = JSON.parse(bytes.toString('utf8'));
      this.state = stateSchema.parse(data);
    } catch (error) {
      if (errorCode(error) !== 'ENOENT') throw error;
      this.state = { subscriptions: {}, folders: {} };
    }
    return this.state;
  }

  private async save(state: SkillAutoState) {
    const content = JSON.stringify(stateSchema.parse(state));
    if (Buffer.byteLength(content) > maxStateBytes)
      throw new Error('SKILL_AUTO_STORE_LIMIT');
    const directory = path.dirname(this.file);
    await mkdir(directory, { recursive: true });
    const temporary = await mkdtemp(path.join(directory, '.skill-auto-'));
    try {
      const staged = path.join(temporary, 'settings.json');
      await writeFile(staged, content, { flag: 'wx', mode: 0o600 });
      await rename(staged, this.file);
    } finally {
      await rm(temporary, { recursive: true, force: true }).catch(
        () => undefined,
      );
    }
  }
}
