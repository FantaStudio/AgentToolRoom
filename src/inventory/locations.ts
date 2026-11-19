import path from 'node:path';
import type { EditorId } from '../contracts/catalogue';

export type SourceFormat =
  | 'skill'
  | 'toml-agent'
  | 'markdown-agent'
  | 'profile-agent'
  | 'codex-mcp'
  | 'portable-mcp'
  | 'vscode-mcp'
  | 'vscode-profiles';

interface Location {
  relative: string;
  format: SourceFormat;
  editors: readonly EditorId[];
}

export interface Source extends Omit<Location, 'relative'> {
  path: string;
  project: string | null;
}

const shared: readonly Location[] = [
  {
    relative: '.agents/skills',
    format: 'skill',
    editors: ['codex', 'cursor', 'vscode'],
  },
  { relative: '.codex/skills', format: 'skill', editors: ['codex', 'cursor'] },
  { relative: '.cursor/skills', format: 'skill', editors: ['cursor'] },
  {
    relative: '.claude/skills',
    format: 'skill',
    editors: ['cursor', 'vscode'],
  },
  { relative: '.codex/agents', format: 'toml-agent', editors: ['codex'] },
  { relative: '.codex/agents', format: 'markdown-agent', editors: ['cursor'] },
  { relative: '.cursor/agents', format: 'markdown-agent', editors: ['cursor'] },
  {
    relative: '.claude/agents',
    format: 'markdown-agent',
    editors: ['cursor', 'vscode'],
  },
  { relative: '.codex/config.toml', format: 'codex-mcp', editors: ['codex'] },
  { relative: '.cursor/mcp.json', format: 'portable-mcp', editors: ['cursor'] },
];

const user: readonly Location[] = [
  { relative: '.copilot/skills', format: 'skill', editors: ['vscode'] },
  {
    relative: '.copilot/agents',
    format: 'markdown-agent',
    editors: ['vscode'],
  },
  {
    relative: '.copilot/mcp-config.json',
    format: 'portable-mcp',
    editors: ['vscode'],
  },
];

const workspace: readonly Location[] = [
  { relative: '.github/skills', format: 'skill', editors: ['vscode'] },
  { relative: '.github/agents', format: 'markdown-agent', editors: ['vscode'] },
  { relative: '.vscode/mcp.json', format: 'vscode-mcp', editors: ['vscode'] },
  { relative: '.mcp.json', format: 'portable-mcp', editors: ['vscode'] },
];

function vscodeUserDirectories(home: string) {
  switch (process.platform) {
    case 'darwin':
      return ['Code', 'Code - Insiders'].map((name) =>
        path.join(home, 'Library', 'Application Support', name, 'User'),
      );
    case 'linux':
      return ['Code', 'Code - Insiders'].map((name) =>
        path.join(home, '.config', name, 'User'),
      );
    case 'win32':
      return ['Code', 'Code - Insiders'].map((name) =>
        path.join(home, 'AppData', 'Roaming', name, 'User'),
      );
    default:
      return [];
  }
}

export function vscodeProfileSources(directory: string): Source[] {
  return [
    {
      path: path.join(directory, 'mcp.json'),
      format: 'vscode-mcp',
      editors: ['vscode'],
      project: null,
    },
    {
      path: path.join(directory, 'prompts'),
      format: 'profile-agent',
      editors: ['vscode'],
      project: null,
    },
  ];
}

function resolveSources(
  root: string,
  locations: readonly Location[],
  project: string | null,
) {
  return locations.map(({ relative, ...location }) => ({
    ...location,
    project,
    path: path.join(root, relative),
  }));
}

export function getSources(
  home: string,
  projects: readonly string[],
): Source[] {
  return [
    ...resolveSources(home, [...shared, ...user], null),
    ...projects.flatMap((root) =>
      resolveSources(root, [...shared, ...workspace], root),
    ),
    ...vscodeUserDirectories(home).flatMap((directory): Source[] => [
      ...vscodeProfileSources(directory),
      {
        path: path.join(directory, 'profiles'),
        format: 'vscode-profiles',
        editors: ['vscode'],
        project: null,
      },
    ]),
  ];
}

export function isConfigFile(format: SourceFormat) {
  return (
    format === 'codex-mcp' ||
    format === 'portable-mcp' ||
    format === 'vscode-mcp'
  );
}
