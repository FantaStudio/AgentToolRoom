import path from 'node:path';
import type { ProviderId } from '../contracts/catalogue';

export const skillTargets = {
  codex: { home: '.agents/skills', project: '.agents/skills' },
  cursor: { home: '.cursor/skills', project: '.cursor/skills' },
  copilot: { home: '.copilot/skills', project: '.github/skills' },
  claude: { home: '.claude/skills', project: '.claude/skills' },
  kilo: { home: '.kilo/skills', project: '.kilo/skills' },
  roo: { home: '.roo/skills', project: '.roo/skills' },
  cline: { home: '.cline/skills', project: '.cline/skills' },
  opencode: { home: '.config/opencode/skills', project: '.opencode/skills' },
  gemini: { home: '.gemini/skills', project: '.gemini/skills' },
  windsurf: { home: '.codeium/windsurf/skills', project: '.windsurf/skills' },
  zed: { home: '.agents/skills', project: '.agents/skills' },
  zcode: { home: '.zcode/skills', project: '.zcode/skills' },
  continue: { home: '.continue/skills', project: '.continue/skills' },
} satisfies Record<ProviderId, { home: string; project: string }>;

export function customSkillSubdirectory(root: string, provider: ProviderId) {
  const name = path.basename(root);
  if (name === 'skills') return '.';
  if (name === 'skill' && (provider === 'kilo' || provider === 'opencode'))
    return '.';
  return 'skills';
}
