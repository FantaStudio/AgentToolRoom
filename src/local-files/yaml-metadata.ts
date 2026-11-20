import { parse as parseYaml } from 'yaml';

export function object(value: unknown): Record<string, unknown> | undefined {
  if (typeof value !== 'object' || value === null || Array.isArray(value))
    return undefined;
  return Object.fromEntries(Object.entries(value));
}

export function yamlObject(text: string) {
  const parsed: unknown = parseYaml(text, {
    maxAliasCount: 0,
    schema: 'core',
    logLevel: 'silent',
  });
  return object(parsed);
}

export function frontMatter(text: string) {
  const match =
    /^(?:\uFEFF)?---[ \t]*\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)/u.exec(text);
  if (!match?.[1]) return undefined;
  return yamlObject(match[1]);
}
