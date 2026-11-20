import type { MarketBrowse, MarketCategory } from '../contracts/marketplace';

const subjects = {
  design: [
    'infographic',
    'infographics',
    'visualization',
    'data viz',
    'chart',
    'diagram',
    'design',
    'figma',
    'image',
    'branding',
    'graphics',
    'video',
    'illustration',
    'инфографика',
    'дизайн',
  ],
  testing: [
    'test',
    'testing',
    'qa',
    'playwright',
    'unit test',
    'quality',
    'debugging',
    'security audit',
    'accessibility audit',
    'тестирование',
  ],
  data: [
    'data',
    'database',
    'databases',
    'analytics',
    'sql',
    'postgres',
    'postgresql',
    'sqlite',
    'supabase',
    'spreadsheet',
    'excel',
    'csv',
    'etl',
    'dataset',
    'pandas',
    'данные',
    'данных',
  ],
  automation: [
    'devops',
    'ci',
    'cd',
    'deployment',
    'docker',
    'kubernetes',
    'terraform',
    'automation',
    'workflow',
    'build pipeline',
    'автоматизация',
  ],
  documentation: [
    'documentation',
    'docs',
    'markdown',
    'writing',
    'technical writer',
    'pdf',
    'docx',
    'readme',
    'документы',
    'документация',
  ],
  development: [
    'programming',
    'developer',
    'development',
    'coding',
    'code',
    'frontend',
    'backend',
    'typescript',
    'javascript',
    'react',
    'python',
    'rust',
    'sdk',
    'git',
    'github',
    'gitlab',
    'программирование',
    'разработка',
  ],
  ai: [
    'ai',
    'agents',
    'agent',
    'llm',
    'prompt',
    'rag',
    'embedding',
    'ии',
    'агенты',
  ],
  productivity: [
    'productivity',
    'notion',
    'calendar',
    'slack',
    'email',
    'jira',
    'tasks',
    'project management',
    'notes',
    'продуктивность',
  ],
} as const satisfies Record<
  Exclude<MarketCategory, 'uncategorized'>,
  readonly string[]
>;

export function marketCategory(
  name: string,
  description: string | null,
): MarketCategory {
  for (const text of [name, description ?? '']) {
    const normalized = ` ${text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ')} `;
    for (const [category, keywords] of Object.entries(subjects)) {
      if (keywords.some((word) => normalized.includes(` ${word} `))) {
        // Entries come from the closed taxonomy above.
        return category as keyof typeof subjects;
      }
    }
  }
  return 'uncategorized';
}

const discoveryQueries: Record<MarketBrowse['category'], string> = {
  all: 'best practices',
  development: 'development',
  data: 'data',
  design: 'infographic',
  testing: 'testing',
  automation: 'automation',
  documentation: 'documentation',
  ai: 'agents',
  productivity: 'productivity',
  uncategorized: 'best practices',
};

export function skillsDiscoveryQuery(
  query: string,
  category: MarketBrowse['category'],
) {
  return query || discoveryQueries[category];
}
