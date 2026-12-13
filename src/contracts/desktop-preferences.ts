import * as z from 'zod/mini';

export const desktopPreferencesChannels = {
  read: 'toolroom:desktop-preferences:read',
  setLocale: 'toolroom:desktop-preferences:set-locale',
  dismissSupport: 'toolroom:desktop-preferences:dismiss-support',
  openSupport: 'toolroom:desktop-preferences:open-support',
} as const;

export const desktopLocaleSchema = z.enum(['ru', 'en']);
const projectSupportTargetSchema = z.enum(['repository', 'author']);

export const desktopPreferencesSchema = z.strictObject({
  locale: desktopLocaleSchema,
  supportVisible: z.boolean(),
});

export const desktopLocaleArguments = z.tuple([desktopLocaleSchema]);
export const projectSupportArguments = z.tuple([projectSupportTargetSchema]);
export const projectSupportResultSchema = z.boolean();

export type DesktopLocale = z.infer<typeof desktopLocaleSchema>;
export type DesktopPreferences = z.infer<typeof desktopPreferencesSchema>;
export type ProjectSupportTarget = z.infer<typeof projectSupportTargetSchema>;
