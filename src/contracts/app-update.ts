import * as z from 'zod/mini';

export const appUpdateChannels = {
  read: 'toolroom:app-update:read',
  setAutomatic: 'toolroom:app-update:set-automatic',
  check: 'toolroom:app-update:check',
  download: 'toolroom:app-update:download',
  install: 'toolroom:app-update:install',
  openRelease: 'toolroom:app-update:open-release',
  changed: 'toolroom:app-update:changed',
} as const;

export const appUpdateArguments = z.tuple([]);
export const appUpdateAutomaticArguments = z.tuple([z.boolean()]);
export const appUpdateSnapshotSchema = z.strictObject({
  platform: z.enum(['macos', 'windows', 'unsupported']),
  automatic: z.boolean(),
  status: z.enum([
    'idle',
    'checking',
    'current',
    'available',
    'manual',
    'downloading',
    'ready',
    'error',
  ]),
  version: z.nullable(
    z.string().check(z.trim(), z.minLength(1), z.maxLength(64)),
  ),
});

export type AppUpdateSnapshot = z.infer<typeof appUpdateSnapshotSchema>;
