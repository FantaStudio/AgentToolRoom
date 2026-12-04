import { createRequire } from 'node:module';
import path from 'node:path';
import * as z from 'zod/mini';
import type { AppUpdateSnapshot } from '../contracts/app-update';
import type { AppUpdateDriver, AppUpdateListener } from './app-update-driver';

const bindingSchema = z.object({
  start: z.custom<() => unknown>((value) => typeof value === 'function'),
  setAutomatic: z.custom<(value: boolean) => unknown>(
    (value) => typeof value === 'function',
  ),
  check: z.custom<() => unknown>((value) => typeof value === 'function'),
});

type SparkleBinding = z.infer<typeof bindingSchema>;

function loadPackagedBinding() {
  try {
    const loadNative = createRequire(__filename);
    const binding: unknown = loadNative(
      path.join(process.resourcesPath, 'app-update-sparkle.node'),
    );
    return bindingSchema.safeParse(binding).data ?? null;
  } catch {
    return null;
  }
}

class SparkleAppUpdateDriver implements AppUpdateDriver {
  private active = false;
  private snapshot: AppUpdateSnapshot = {
    platform: 'macos',
    automatic: false,
    status: 'idle',
    version: null,
  };

  constructor(
    private readonly binding: SparkleBinding,
    private readonly publish: AppUpdateListener,
  ) {}

  read() {
    return this.snapshot;
  }

  start() {
    if (this.active) return;
    try {
      const automatic = z.boolean().parse(this.binding.start());
      this.active = true;
      this.update('idle', automatic);
    } catch {
      this.update('error');
    }
  }

  stop() {
    // Sparkle owns the process-lifetime updater and the persisted preference.
    this.active = false;
  }

  setAutomatic(value: boolean) {
    return this.run(() => {
      const automatic = z.boolean().parse(this.binding.setAutomatic(value));
      this.update('idle', automatic);
    });
  }

  check() {
    return this.run(() => {
      this.update(z.boolean().parse(this.binding.check()) ? 'idle' : 'busy');
    });
  }

  download() {
    return Promise.reject(
      new Error('Use the native macOS update dialog to download an update'),
    );
  }

  install() {
    return Promise.reject(
      new Error('Use the native macOS update dialog to install an update'),
    );
  }

  private run(action: () => void) {
    try {
      if (!this.active) throw new Error('The Sparkle updater is not available');
      action();
      return Promise.resolve();
    } catch {
      this.update('error');
      return Promise.reject(
        new Error('The macOS updater could not complete this action'),
      );
    }
  }

  private update(
    status: AppUpdateSnapshot['status'],
    automatic = this.snapshot.automatic,
  ) {
    this.snapshot = { ...this.snapshot, status, automatic };
    this.publish(this.snapshot);
  }
}

export function createMacAppUpdateDriver(
  onChange: AppUpdateListener,
): AppUpdateDriver | null {
  const binding = loadPackagedBinding();
  return binding ? new SparkleAppUpdateDriver(binding, onChange) : null;
}
