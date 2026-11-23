import {
  latestSkillCatalogue,
  readSkillCatalogueCache,
  skillCatalogueSources,
  writeSkillCatalogueCache,
} from './marketplace-catalogue-cache';
import {
  CatalogueRefreshError,
  rebuildSkillCatalogue,
} from './marketplace-catalogue-refresh';

const retryInterval = 60 * 60 * 1000;
const refreshInterval = 24 * retryInterval;
const startupDelay = 2000;
const maxTimerDelay = 2_147_483_647;

export class SkillCatalogueUpdater {
  private timer: NodeJS.Timeout | undefined;
  private active: AbortController | undefined;
  private pending: Promise<void> | undefined;
  private stopped = false;

  constructor(private readonly file: string) {}

  start() {
    if (!this.timer && !this.pending) this.schedule(Date.now() + startupDelay);
  }

  stop() {
    this.stopped = true;
    clearTimeout(this.timer);
    this.active?.abort();
    return this.pending;
  }

  private schedule(nextCheck: number) {
    if (this.stopped) return;
    const delay = Math.min(maxTimerDelay, Math.max(0, nextCheck - Date.now()));
    this.timer = setTimeout(() => {
      this.timer = undefined;
      const refresh = new AbortController();
      this.active = refresh;
      this.pending = this.check(refresh)
        .catch(() => Date.now() + retryInterval)
        .then((due) => {
          this.schedule(due);
        })
        .finally(() => {
          this.active = undefined;
          this.pending = undefined;
        });
    }, delay);
    this.timer.unref();
  }

  private async check(refresh: AbortController) {
    const cached = await readSkillCatalogueCache(this.file);
    refresh.signal.throwIfAborted();
    const now = Date.now();
    if (cached && cached.nextCheck > now) return cached.nextCheck;

    const snapshot = cached?.snapshot ?? null;
    const reserved = now + retryInterval;
    // Remember a failed or interrupted attempt before making upstream requests.
    await writeSkillCatalogueCache(this.file, {
      snapshot,
      nextCheck: reserved,
    });
    refresh.signal.throwIfAborted();
    try {
      const updated = await rebuildSkillCatalogue(
        skillCatalogueSources,
        latestSkillCatalogue(snapshot),
        refresh,
      );
      refresh.signal.throwIfAborted();
      const nextCheck = Date.now() + refreshInterval;
      await writeSkillCatalogueCache(this.file, {
        snapshot: updated.snapshot,
        nextCheck,
      });
      return nextCheck;
    } catch (error) {
      const delay =
        error instanceof CatalogueRefreshError ? error.retryAfterMs : undefined;
      if (this.stopped && (delay ?? 0) <= retryInterval) return reserved;
      const nextCheck = Date.now() + Math.max(retryInterval, delay ?? 0);
      await writeSkillCatalogueCache(this.file, { snapshot, nextCheck });
      return nextCheck;
    }
  }
}
