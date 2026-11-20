import type { Dirent } from 'node:fs';
import { access } from 'node:fs/promises';
import path from 'node:path';
import { providerIds } from '../contracts/catalogue';
import type {
  CatalogueOrigin,
  CustomSource,
  EditorId,
  ProviderId,
} from '../contracts/catalogue';
import {
  customSkillSubdirectory,
  skillTargets,
} from '../local-files/skill-targets';
import { providerRegistry } from './providers';
import type { Rule, SourceFormat } from './providers';

export interface Source {
  path: string;
  format: SourceFormat;
  origins: CatalogueOrigin[];
  project: string | null;
  optional: boolean;
}

const hosts = [
  { editor: 'cursor', product: 'Cursor', extensions: '.cursor/extensions' },
  { editor: 'vscode', product: 'Code', extensions: '.vscode/extensions' },
  {
    editor: 'vscode',
    product: 'Code - Insiders',
    extensions: '.vscode-insiders/extensions',
  },
  {
    editor: 'windsurf',
    product: 'Windsurf',
    extensions: '.windsurf/extensions',
  },
] as const satisfies readonly {
  editor: EditorId;
  product: string;
  extensions: string;
}[];

function userDirectory(home: string, product: string) {
  const directories: Partial<Record<NodeJS.Platform, string>> = {
    darwin: 'Library/Application Support',
    linux: '.config',
    win32: 'AppData/Roaming',
  };
  const base = directories[process.platform];
  return base ? path.join(home, base, product, 'User') : null;
}

function resolveRules(
  root: string,
  rules: readonly Rule[],
  origin: CatalogueOrigin,
  project: string | null = null,
  optional = true,
): Source[] {
  return rules.map(([relative, format]) => ({
    path: path.join(root, relative),
    format,
    origins: [origin],
    project,
    optional,
  }));
}

const copilotOrigin: CatalogueOrigin = {
  provider: 'copilot',
  editor: 'vscode',
};

export function vscodeProfileSources(directory: string): Source[] {
  return resolveRules(
    directory,
    [
      ['mcp.json', 'vscode-mcp'],
      ['prompts', 'profile-agent'],
    ],
    copilotOrigin,
    null,
    false,
  );
}

function vscodeSources(home: string) {
  return hosts.flatMap(({ editor, product }) => {
    const directory = userDirectory(home, product);
    if (editor !== 'vscode' || !directory) return [];
    return [
      ...vscodeProfileSources(directory),
      ...resolveRules(
        directory,
        [['profiles', 'vscode-profiles']],
        copilotOrigin,
        null,
        false,
      ),
    ];
  });
}

async function extensionHosts(
  home: string,
  list: (directory: string, editor: EditorId) => Promise<Dirent[]>,
) {
  return Promise.all(
    hosts.map(async (host) => ({
      ...host,
      user: userDirectory(home, host.product),
      entries: await list(path.join(home, host.extensions), host.editor),
    })),
  );
}

const fileFormats: ReadonlySet<SourceFormat> = new Set([
  'codex-mcp',
  'portable-mcp',
  'vscode-mcp',
  'opencode-config',
  'kilo-config',
  'disabled-mcp',
  'custom-modes',
  'zed-config',
  'zcode-config',
  'continue-config',
]);

export function isDefinitionFile(format: SourceFormat) {
  return fileFormats.has(format);
}

export function customFileFormat(provider: ProviderId, file: string) {
  const registration = providerRegistry[provider];
  const basename = path.basename(file);
  const rule = [
    ...registration.extra,
    ...registration.project,
    ...registration.home,
  ].find(
    ([relative, format]) =>
      path.basename(relative) === basename && isDefinitionFile(format),
  );
  return rule?.[1];
}

function customRules(source: CustomSource) {
  const registration = providerRegistry[source.provider];
  const origin = { provider: source.provider, editor: registration.editor };
  if (source.kind === 'directory') {
    const rules: Rule[] = [
      ...registration.extra,
      ...registration.project,
      [customSkillSubdirectory(source.path, source.provider), 'skill'],
    ];
    const selectedName = path.basename(source.path);
    const direct = rules.find(
      ([relative, format]) =>
        path.basename(relative) === selectedName && !isDefinitionFile(format),
    );
    if (direct) rules.push(['.', direct[1]]);
    return resolveRules(source.path, rules, origin);
  }
  const format = customFileFormat(source.provider, source.path);
  return format
    ? [
        {
          path: source.path,
          format,
          origins: [origin],
          project: null,
          optional: false,
        },
      ]
    : [];
}

export function distinctOrigins(origins: readonly CatalogueOrigin[]) {
  return [
    ...new Map(
      origins.map((origin) => [JSON.stringify(origin), origin]),
    ).values(),
  ];
}

function mergeRules(sources: readonly Source[]) {
  const merged = new Map<string, Source>();
  for (const source of sources) {
    const key = JSON.stringify([source.path, source.format, source.project]);
    const existing = merged.get(key);
    if (!existing) merged.set(key, source);
    else {
      existing.origins = distinctOrigins([
        ...existing.origins,
        ...source.origins,
      ]);
      existing.optional &&= source.optional;
    }
  }
  return [...merged.values()];
}

export async function getSources(
  home: string,
  projects: readonly string[],
  custom: readonly CustomSource[],
  list: (directory: string, editor: EditorId) => Promise<Dirent[]>,
) {
  const [installs, hasZed] = await Promise.all([
    extensionHosts(home, list),
    Promise.any(
      ['.config/zed', 'AppData/Roaming/Zed'].map((directory) =>
        access(path.join(home, directory)),
      ),
    ).then(
      () => true,
      () => false,
    ),
  ]);
  const automatic = providerIds.flatMap((provider) => {
    const registration = providerRegistry[provider];
    const { editor, extension } = registration;
    const inEditors = extension
      ? installs.filter(({ entries }) =>
          entries.some(
            (entry) =>
              entry.isDirectory() && entry.name.startsWith(`${extension.id}-`),
          ),
        )
      : [];
    const editors = inEditors.length
      ? [...new Set(inEditors.map((host) => host.editor))]
      : [editor];
    const compatible = inEditors.length ? (extension?.compatible ?? []) : [];
    const targetPaths = skillTargets[provider];
    const homeSkill: Rule[] =
      provider !== 'zed' || hasZed ? [[targetPaths.home, 'skill']] : [];
    const projectSkill: Rule[] =
      provider !== 'zed' || hasZed ? [[targetPaths.project, 'skill']] : [];
    const optional =
      provider !== 'codex' && provider !== 'cursor' && provider !== 'copilot';
    const personalAndProject = editors.flatMap((target) => {
      const origin = { provider, editor: target };
      return [
        ...resolveRules(
          home,
          [...registration.home, ...compatible, ...homeSkill],
          origin,
          null,
          optional,
        ),
        ...projects.flatMap((root) =>
          resolveRules(
            root,
            [...registration.project, ...compatible, ...projectSkill],
            origin,
            root,
            optional,
          ),
        ),
      ];
    });
    if (!extension) return personalAndProject;
    return [
      ...personalAndProject,
      ...inEditors.flatMap((install) =>
        install.user
          ? resolveRules(
              path.join(install.user, 'globalStorage', extension.id),
              extension.storage,
              { provider, editor: install.editor },
            )
          : [],
      ),
    ];
  });
  return mergeRules([
    ...automatic,
    ...vscodeSources(home),
    ...custom.flatMap(customRules),
  ]);
}
