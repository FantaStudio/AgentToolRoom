import path from 'node:path';
import { utilityProcess } from 'electron';
import { scanResponseSchema } from '../contracts/catalogue';
import type {
  CatalogueMutation,
  CatalogueSnapshot,
  ScanRequest,
} from '../contracts/catalogue';

const cacheLifetime = 25_000;
const scanTimeout = 18_000;

const scanErrorCodes = {
  scan: 'CATALOGUE_SCAN_FAILED',
  'project-limit': 'CATALOGUE_PROJECT_LIMIT',
  'source-limit': 'CATALOGUE_SOURCE_LIMIT',
  'invalid-source': 'CATALOGUE_INVALID_SOURCE',
} as const;

function runScan(request: ScanRequest): Promise<CatalogueSnapshot> {
  return new Promise((resolve, reject) => {
    const child = utilityProcess.fork(
      path.join(__dirname, 'inventory.js'),
      [],
      {
        stdio: 'ignore',
        env: {},
        serviceName: 'Agent Toolroom inventory',
      },
    );
    const timer = setTimeout(() => {
      child.kill();
      reject(new Error('CATALOGUE_SCAN_TIMEOUT'));
    }, scanTimeout);

    child.once('message', (message: unknown) => {
      clearTimeout(timer);
      const result = scanResponseSchema.safeParse(message);
      if (!result.success) reject(new Error('CATALOGUE_SCAN_FAILED'));
      else if (result.data.ok) resolve(result.data.snapshot);
      else reject(new Error(scanErrorCodes[result.data.reason]));
      child.kill();
    });
    child.once('exit', () => {
      clearTimeout(timer);
      reject(new Error('CATALOGUE_SCAN_EXIT'));
    });

    try {
      child.postMessage(request);
    } catch {
      clearTimeout(timer);
      child.kill();
      reject(new Error('CATALOGUE_SCAN_FAILED'));
    }
  });
}

export class CatalogueService {
  private cached:
    { snapshot: CatalogueSnapshot; availableUntil: number } | undefined;
  private pending: Promise<CatalogueSnapshot> | undefined;

  constructor(
    private readonly home: string,
    private readonly database: string,
  ) {}

  read(force = false) {
    if (this.pending) return this.pending;
    if (!force && this.cached && this.cached.availableUntil > Date.now()) {
      return Promise.resolve(this.cached.snapshot);
    }
    return this.startScan(null);
  }

  mutate(change: CatalogueMutation) {
    if (!this.pending) return this.startScan(change);
    const next = this.pending
      .catch(() => undefined)
      .then(() => this.request(change));
    return this.track(next);
  }

  rescanAfterFileChange() {
    const next = Promise.resolve(this.pending)
      .catch(() => undefined)
      .then(() => {
        this.cached = undefined;
        return this.request(null);
      });
    return this.track(next);
  }

  markSkill(id: string, own: boolean) {
    return this.track(
      this.read().then((snapshot) => {
        const entry = snapshot.entries.find((entry) => entry.id === id);
        if (
          !entry?.skill ||
          entry.skill.origin === 'installed' ||
          entry.installation
        )
          throw new Error('CATALOGUE_SKILL_UNAVAILABLE');
        return this.request({ type: 'mark-skill', id, own });
      }),
    );
  }

  private request(mutation: CatalogueMutation | null) {
    return runScan({ home: this.home, database: this.database, mutation });
  }

  private startScan(mutation: CatalogueMutation | null) {
    return this.track(this.request(mutation));
  }

  private track(scan: Promise<CatalogueSnapshot>) {
    const pending = scan
      .then((snapshot) => {
        this.cached = { snapshot, availableUntil: Date.now() + cacheLifetime };
        return snapshot;
      })
      .finally(() => {
        if (this.pending === pending) this.pending = undefined;
      });
    this.pending = pending;
    return pending;
  }
}
