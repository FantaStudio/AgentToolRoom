import { mkdir, mkdtemp, rename, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import * as z from 'zod/mini';
import {
  desktopLocaleSchema,
  desktopPreferencesSchema,
} from '../contracts/desktop-preferences';
import type { DesktopLocale } from '../contracts/desktop-preferences';
import { errorCode, readBoundedFile } from '../local-files/metadata';

const sessionsRequired = 3;
const minimumAgeMs = 24 * 60 * 60 * 1000;
const stateSchema = z.strictObject({
  locale: desktopLocaleSchema,
  firstSessionAt: z.nullable(z.int().check(z.nonnegative())),
  sessions: z.int().check(z.minimum(0), z.maximum(sessionsRequired)),
  supportDismissed: z.boolean(),
});

type State = z.infer<typeof stateSchema>;

const initialState: State = {
  locale: 'ru',
  firstSessionAt: null,
  sessions: 0,
  supportDismissed: false,
};

export class DesktopPreferenceStore {
  private queue = Promise.resolve();
  private state: State | undefined;

  constructor(private readonly file: string) {}

  beginSession(now = Date.now()) {
    return this.change((state) => ({
      ...state,
      firstSessionAt: state.firstSessionAt ?? now,
      sessions: Math.min(state.sessions + 1, sessionsRequired),
    }));
  }

  async read(now = Date.now()) {
    await this.queue;
    const state = await this.load();
    return desktopPreferencesSchema.parse({
      locale: state.locale,
      supportVisible:
        !state.supportDismissed &&
        state.sessions >= sessionsRequired &&
        state.firstSessionAt !== null &&
        now - state.firstSessionAt >= minimumAgeMs,
    });
  }

  setLocale(locale: DesktopLocale) {
    return this.change((state) => ({ ...state, locale }));
  }

  dismissSupport() {
    return this.change((state) => ({ ...state, supportDismissed: true }));
  }

  private change(update: (state: State) => State) {
    const write = this.queue.then(async () => {
      const current = await this.load();
      const next = stateSchema.parse(update(current));
      const contents = JSON.stringify(next);
      if (contents === JSON.stringify(current)) return;
      const directory = path.dirname(this.file);
      await mkdir(directory, { recursive: true });
      const temporary = await mkdtemp(
        path.join(directory, '.desktop-preferences-'),
      );
      try {
        const staged = path.join(temporary, 'preferences.json');
        await writeFile(staged, contents, { flag: 'wx', mode: 0o600 });
        await rename(staged, this.file);
        this.state = next;
      } finally {
        await rm(temporary, { recursive: true, force: true }).catch(
          () => undefined,
        );
      }
    });
    this.queue = write.catch(() => undefined);
    return write;
  }

  private async load(): Promise<State> {
    if (this.state) return this.state;
    try {
      const { bytes } = await readBoundedFile(this.file, 4096);
      const value: unknown = JSON.parse(bytes.toString('utf8'));
      this.state = stateSchema.parse(value);
    } catch (error) {
      if (errorCode(error) !== 'ENOENT') throw error;
      this.state = initialState;
    }
    return this.state;
  }
}
