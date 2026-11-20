import * as z from 'zod/mini';

export const launchAtLoginSchema = z.enum([
  'enabled',
  'disabled',
  'requires-approval',
  'unavailable',
  'unsupported',
  'development',
]);
export const setLaunchAtLoginArguments = z.tuple([z.boolean()]);
export const launchAtLoginChannels = {
  read: 'toolroom:launch-at-login:read',
  set: 'toolroom:launch-at-login:set',
} as const;

export type LaunchAtLogin = z.infer<typeof launchAtLoginSchema>;
