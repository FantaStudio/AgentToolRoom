import type { EditorId, ProviderId } from '../contracts/catalogue';

export type SourceFormat =
  | 'skill'
  | 'toml-agent'
  | 'markdown-agent'
  | 'profile-agent'
  | 'codex-mcp'
  | 'portable-mcp'
  | 'vscode-mcp'
  | 'vscode-profiles'
  | 'kilo-config'
  | 'opencode-config'
  | 'disabled-mcp'
  | 'custom-modes'
  | 'zed-config'
  | 'zcode-config'
  | 'continue-config'
  | 'continue-directory';

export type Rule = readonly [relativePath: string, format: SourceFormat];

interface Provider {
  editor: EditorId | null;
  home: readonly Rule[];
  project: readonly Rule[];
  extra: readonly Rule[];
  extension?: {
    id: string;
    storage: readonly Rule[];
    compatible?: readonly Rule[];
  };
}

const sharedSkills: Rule = ['.agents/skills', 'skill'];

function below(directory: string, rules: readonly Rule[]): Rule[] {
  return rules.map(([file, format]) => [`${directory}/${file}`, format]);
}

const codexConfig: readonly Rule[] = [
  ['skills', 'skill'],
  ['agents', 'toml-agent'],
  ['config.toml', 'codex-mcp'],
];

const cursorConfig: readonly Rule[] = [
  ['skills', 'skill'],
  ['agents', 'markdown-agent'],
  ['mcp.json', 'portable-mcp'],
];

const cursorRules: readonly Rule[] = [
  sharedSkills,
  ['.codex/skills', 'skill'],
  ['.claude/skills', 'skill'],
  ['.codex/agents', 'markdown-agent'],
  ['.claude/agents', 'markdown-agent'],
  ...below('.cursor', cursorConfig),
];

const copilotCompatible: readonly Rule[] = [
  sharedSkills,
  ['.claude/skills', 'skill'],
  ['.claude/agents', 'markdown-agent'],
];

const copilotConfig: readonly Rule[] = [
  ['skills', 'skill'],
  ['agents', 'markdown-agent'],
  ['mcp-config.json', 'portable-mcp'],
];

const claudeConfig: readonly Rule[] = [
  ['skills', 'skill'],
  ['agents', 'markdown-agent'],
];

const geminiConfig: readonly Rule[] = [
  ...claudeConfig,
  ['settings.json', 'portable-mcp'],
];

const kiloSettings: readonly Rule[] = [
  ['kilo.json', 'kilo-config'],
  ['kilo.jsonc', 'kilo-config'],
];

const kiloConfig: readonly Rule[] = [
  ...kiloSettings,
  ['config.json', 'kilo-config'],
  ['opencode.json', 'kilo-config'],
  ['opencode.jsonc', 'kilo-config'],
  ['agents', 'markdown-agent'],
  ['agent', 'markdown-agent'],
  ['skills', 'skill'],
  ['skill', 'skill'],
];

const openCodeSettings: readonly Rule[] = [
  ['opencode.json', 'opencode-config'],
  ['opencode.jsonc', 'opencode-config'],
];

const openCodeConfig: readonly Rule[] = [
  ...openCodeSettings,
  ['agents', 'markdown-agent'],
  ['agent', 'markdown-agent'],
  ['skills', 'skill'],
  ['skill', 'skill'],
];

const rooConfig: readonly Rule[] = [
  ['skills', 'skill'],
  ['mcp.json', 'disabled-mcp'],
];

const rooSettings: readonly Rule[] = [
  ['mcp_settings.json', 'disabled-mcp'],
  ['custom_modes.yaml', 'custom-modes'],
  ['custom_modes.json', 'custom-modes'],
];

const clineSettings: Rule = ['cline_mcp_settings.json', 'disabled-mcp'];

const windsurfConfig: readonly Rule[] = [
  ['skills', 'skill'],
  ['mcp_config.json', 'portable-mcp'],
];

const continueConfig: readonly Rule[] = [
  ['config.yaml', 'continue-config'],
  ['mcpServers', 'continue-directory'],
];

const zcodeSettings: Rule = ['config.json', 'zcode-config'];

export const providerRegistry: Record<ProviderId, Provider> = {
  codex: {
    editor: 'codex',
    home: [sharedSkills, ...below('.codex', codexConfig)],
    project: [sharedSkills, ...below('.codex', codexConfig)],
    extra: codexConfig,
  },
  cursor: {
    editor: 'cursor',
    home: cursorRules,
    project: cursorRules,
    extra: cursorConfig,
  },
  copilot: {
    editor: 'vscode',
    home: [...copilotCompatible, ...below('.copilot', copilotConfig)],
    project: [
      ...copilotCompatible,
      ['.github/skills', 'skill'],
      ['.github/agents', 'markdown-agent'],
      ['.vscode/mcp.json', 'vscode-mcp'],
      ['.mcp.json', 'portable-mcp'],
    ],
    extra: [
      ...copilotConfig,
      ['mcp.json', 'vscode-mcp'],
      ['prompts', 'profile-agent'],
    ],
  },
  claude: {
    editor: null,
    home: [...below('.claude', claudeConfig), ['.claude.json', 'portable-mcp']],
    project: [...below('.claude', claudeConfig), ['.mcp.json', 'portable-mcp']],
    extra: claudeConfig,
  },
  kilo: {
    editor: null,
    extension: {
      id: 'kilocode.kilo-code',
      storage: [['skills', 'skill']],
      compatible: [sharedSkills],
    },
    home: [
      ...below('.config/kilo', kiloConfig),
      ['.kilo/skills', 'skill'],
      ['.kilocode/skills', 'skill'],
    ],
    project: [
      ...kiloSettings,
      ...below('.kilo', kiloConfig),
      ['.kilocode/skills', 'skill'],
    ],
    extra: kiloConfig,
  },
  roo: {
    editor: null,
    extension: {
      id: 'rooveterinaryinc.roo-cline',
      storage: below('settings', rooSettings),
    },
    home: [['.roo/skills', 'skill']],
    project: [...below('.roo', rooConfig), ['.roomodes', 'custom-modes']],
    extra: [...rooConfig, ...rooSettings, ...below('settings', rooSettings)],
  },
  cline: {
    editor: null,
    extension: {
      id: 'saoudrizwan.claude-dev',
      storage: below('settings', [clineSettings]),
    },
    home: [
      ['.cline/skills', 'skill'],
      ...below('.cline/data/settings', [clineSettings]),
    ],
    project: [['.cline/skills', 'skill']],
    extra: [
      ['skills', 'skill'],
      clineSettings,
      ...below('settings', [clineSettings]),
    ],
  },
  opencode: {
    editor: null,
    home: below('.config/opencode', openCodeConfig),
    project: [...openCodeSettings, ...below('.opencode', openCodeConfig)],
    extra: openCodeConfig,
  },
  gemini: {
    editor: null,
    home: below('.gemini', geminiConfig),
    project: below('.gemini', geminiConfig),
    extra: geminiConfig,
  },
  windsurf: {
    editor: 'windsurf',
    home: below('.codeium/windsurf', windsurfConfig),
    project: [['.windsurf/skills', 'skill']],
    extra: windsurfConfig,
  },
  zed: {
    editor: 'zed',
    home: [
      ['.config/zed/settings.json', 'zed-config'],
      ['AppData/Roaming/Zed/settings.json', 'zed-config'],
    ],
    project: [['.zed/settings.json', 'zed-config']],
    extra: [['settings.json', 'zed-config']],
  },
  continue: {
    editor: null,
    extension: { id: 'continue.continue', storage: [] },
    home: below('.continue', continueConfig),
    project: below('.continue', continueConfig),
    extra: continueConfig,
  },
  zcode: {
    editor: 'zcode',
    home: [
      ...below('.zcode', claudeConfig),
      ...below('.zcode/cli', [zcodeSettings]),
    ],
    project: [...below('.zcode', [zcodeSettings, ['skills', 'skill']])],
    extra: [...claudeConfig, zcodeSettings, ...below('cli', [zcodeSettings])],
  },
};
