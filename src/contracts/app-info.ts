import * as z from 'zod/mini';

export const appInfoChannel = 'toolroom:get-app-info';
export const appInfoArguments = z.tuple([]);

export const appInfoSchema = z.strictObject({
  version: z.string().check(z.trim(), z.minLength(1), z.maxLength(64)),
});

export type AppInfo = z.infer<typeof appInfoSchema>;

export interface ToolroomApi {
  getAppInfo(): Promise<AppInfo>;
}
