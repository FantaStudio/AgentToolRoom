import path from 'node:path';
import { utilityProcess } from 'electron';
import { scanResponseSchema } from '../contracts/catalogue';
import type { CatalogueSnapshot, ScanRequest } from '../contracts/catalogue';

const cacheLifetime = 25_000;
const scanTimeout = 18_000;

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
      else
        reject(
          new Error(
            result.data.reason === 'project-limit'
              ? 'CATALOGUE_PROJECT_LIMIT'
              : 'CATALOGUE_SCAN_FAILED',
          ),
        );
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

  attach(project: string) {
    if (!this.pending) return this.startScan(project);
    const next = this.pending
      .catch(() => undefined)
      .then(() => this.request(project));
    return this.track(next);
  }

  private request(project: string | null) {
    return runScan({ home: this.home, database: this.database, project });
  }

  private startScan(project: string | null) {
    return this.track(this.request(project));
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
