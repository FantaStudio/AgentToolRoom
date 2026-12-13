import { marketplaceFeeds } from '../../../../contracts/marketplace';
import type {
  MarketBrowse,
  MarketBrowseResult,
  MarketInstallResult,
  MarketItem,
  MarketPlanResult,
  MarketResolveResult,
} from '../../../../contracts/marketplace';

import { getText } from '../../../shared/i18n';
import type { Locale, Text } from '../../../shared/i18n';

const filterLabels = [
  { id: 'all', label: ['Все', 'All'] },
  { id: 'skill', label: ['Скиллы', 'Skills'] },
  { id: 'mcp', label: ['MCP', 'MCP'] },
  { id: 'agent', label: ['Агенты', 'Agents'] },
  { id: 'plugin', label: ['Плагины', 'Plugins'] },
] as const satisfies ReadonlyArray<{
  id: MarketBrowse['kind'];
  label: Parameters<Text>;
}>;

const categoryLabels = [
  { id: 'all', label: ['Все категории', 'All categories'] },
  { id: 'development', label: ['Программирование', 'Development'] },
  { id: 'data', label: ['Работа с данными', 'Data'] },
  { id: 'design', label: ['Инфографика и дизайн', 'Graphics and design'] },
  { id: 'testing', label: ['Тестирование', 'Testing'] },
  {
    id: 'automation',
    label: ['DevOps и автоматизация', 'DevOps and automation'],
  },
  {
    id: 'documentation',
    label: ['Документы и тексты', 'Documentation and writing'],
  },
  { id: 'ai', label: ['ИИ и агенты', 'AI and agents'] },
  { id: 'productivity', label: ['Продуктивность', 'Productivity'] },
  { id: 'uncategorized', label: ['Без категории', 'Uncategorized'] },
] as const satisfies ReadonlyArray<{
  id: MarketBrowse['category'];
  label: Parameters<Text>;
}>;

export function marketFilters(t: Text) {
  return filterLabels.map(({ id, label: [russian, english] }) => ({
    id,
    label: t(russian, english),
  }));
}

export function marketCategories(t: Text) {
  return categoryLabels.map(({ id, label: [russian, english] }) => ({
    id,
    label: t(russian, english),
  }));
}

export function marketCategoryLabel(category: MarketItem['category'], t: Text) {
  const match = categoryLabels.find(({ id }) => id === category);
  const [russian, english] = match?.label ?? ['Без категории', 'Uncategorized'];
  return t(russian, english);
}

const numbers = {
  ru: new Intl.NumberFormat('ru'),
  en: new Intl.NumberFormat('en'),
};
const plural = new Intl.PluralRules('ru');
const resultNouns: Record<Intl.LDMLPluralRule, string> = {
  zero: 'пакетов',
  one: 'пакет',
  two: 'пакета',
  few: 'пакета',
  many: 'пакетов',
  other: 'пакета',
};

export function marketCount(
  { items, cursor, total }: MarketBrowseResult,
  preview: boolean,
  locale: Locale,
) {
  const t = getText(locale);
  const count = items.length;
  const shown = numbers[locale].format(count);
  const packages = t(
    resultNouns[plural.select(count)],
    count === 1 ? 'package' : 'packages',
  );
  if (preview)
    return t(
      `В подборке ${shown} ${packages}`,
      `${shown} ${packages} in this selection`,
    );
  if (cursor && total !== null && count < total) {
    const formattedTotal = numbers[locale].format(total);
    const noun = plural.select(total) === 'one' ? 'пакета' : 'пакетов';
    const englishNoun = total === 1 ? 'package' : 'packages';
    return t(
      `Показано ${shown} из ${formattedTotal} ${noun}`,
      `Showing ${shown} of ${formattedTotal} ${englishNoun}`,
    );
  }
  const complete = !cursor && total === count;
  const prefix = complete ? t('Найдено', 'Found') : t('Загружено', 'Loaded');
  return `${prefix} ${shown} ${packages}`;
}

const marketSourceLabels: Record<MarketItem['source'], string> = {
  toolroom: 'Каталог Toolroom',
  skills: 'skills.sh',
  registry: 'Official MCP Registry',
  copilot: 'Awesome GitHub Copilot',
  codex: 'Codex Official',
  'claude-official': 'Claude Code',
  'claude-community': 'Claude Community',
  'claude-work': 'Claude Knowledge Work',
  'anthropic-skills': 'Anthropic Skills',
  cursor: 'Cursor Plugins',
  gemini: 'Gemini CLI',
  voltagent: 'VoltAgent',
  skillsmp: 'SkillsMP',
  clawhub: 'ClawHub',
  'github-mcp': 'GitHub MCP Registry',
  github: 'GitHub',
};

export function marketSourceLabel(source: MarketItem['source'], t: Text) {
  return source === 'toolroom'
    ? t(marketSourceLabels[source], 'Toolroom catalogue')
    : marketSourceLabels[source];
}

export function sourceOptions(kind: MarketBrowse['kind'], t: Text) {
  const sources =
    kind === 'all'
      ? [...new Set(Object.values(marketplaceFeeds).flat())]
      : marketplaceFeeds[kind];
  return [
    {
      id: 'all' as const,
      label: sources.includes('toolroom')
        ? t('Основные источники', 'Main sources')
        : t('Все источники', 'All sources'),
    },
    ...sources.map((id) => ({ id, label: marketSourceLabel(id, t) })),
  ];
}

export function describeSourceFailures(
  failures: MarketBrowseResult['failures'],
  t: Text,
) {
  return failures
    .map(({ source, state }) => {
      const label = marketSourceLabel(source, t);
      return state === 'rate-limited'
        ? `${label} (${t('лимит запросов', 'rate limited')})`
        : label;
    })
    .join(', ');
}

export const resolutionMessages = {
  invalid: [
    'Укажите публичный репозиторий GitHub, папку скилла или ссылку на файл агента.',
    'Enter a public GitHub repository, skill folder, or agent file URL.',
  ],
  unsupported: [
    'По этой ссылке не найден пакет поддерживаемого формата.',
    'No package in a supported format was found at this URL.',
  ],
  unavailable: [
    'Источник пакета недоступен. Попробуйте ещё раз.',
    'The package source is unavailable. Try again.',
  ],
  'rate-limited': [
    'Источник ограничил число запросов. Попробуйте позже.',
    'The source has rate limited requests. Try again later.',
  ],
} as const satisfies Record<
  Exclude<MarketResolveResult['state'], 'ready'>,
  Parameters<Text>
>;

export const installMessages = {
  conflict: [
    'В этой папке или конфиге уже есть запись с таким именем. Выберите другое место или откройте её в библиотеке.',
    'This folder or configuration already contains an entry with this name. Choose another destination or open the entry in the library.',
  ],
  unsupported: [
    'Формат пакета или конфигурации не поддерживает установку в это место.',
    'This package or configuration format cannot be installed at this destination.',
  ],
  'copilot-cli-format': [
    'В этом месте уже используются настройки Copilot CLI. Выберите личные настройки или другой провайдер, чтобы сохранить существующие серверы.',
    'This destination already uses Copilot CLI settings. Choose personal settings or a different provider to preserve the existing servers.',
  ],
  unavailable: [
    'Не удалось получить пакет или проверить папку. Попробуйте ещё раз.',
    'Could not fetch the package or check the folder. Try again.',
  ],
  'runtime-unavailable': [
    'Не удалось подготовить движок Impeccable. Повторите установку.',
    'Could not prepare the Impeccable engine. Try the installation again.',
  ],
  'rate-limited': [
    'ClawHub ограничил число запросов. Попробуйте позже.',
    'ClawHub has rate limited requests. Try again later.',
  ],
  stale: [
    'Место установки или конфиг изменились. Проверьте предпросмотр ещё раз.',
    'The destination or configuration changed. Review the installation preview again.',
  ],
  busy: [
    'В библиотеке уже меняются файлы. Попробуйте через несколько секунд.',
    'Library files are being updated. Try again in a few seconds.',
  ],
  failed: [
    'Не удалось записать файлы. Проверьте доступ к выбранной папке.',
    'Could not write files. Check access to the selected folder.',
  ],
  partial: [
    'Установка завершилась частично. Ниже перечислены изменённые файлы.',
    'Installation was only partially completed. Changed files are listed below.',
  ],
} as const satisfies Record<
  Exclude<
    MarketInstallResult['state'] | MarketPlanResult['state'],
    'installed' | 'ready'
  >,
  Parameters<Text>
>;
