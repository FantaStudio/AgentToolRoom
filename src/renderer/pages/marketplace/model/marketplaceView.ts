import { marketplaceFeeds } from '../../../../contracts/marketplace';
import type {
  MarketBrowse,
  MarketBrowseResult,
  MarketInstallResult,
  MarketItem,
  MarketPlanResult,
  MarketResolveResult,
} from '../../../../contracts/marketplace';

export const marketFilters: ReadonlyArray<{
  id: MarketBrowse['kind'];
  label: string;
}> = [
  { id: 'all', label: 'Все' },
  { id: 'skill', label: 'Скиллы' },
  { id: 'mcp', label: 'MCP' },
  { id: 'agent', label: 'Агенты' },
  { id: 'plugin', label: 'Плагины' },
];

export const marketCategories = [
  { id: 'all', label: 'Все категории' },
  { id: 'development', label: 'Программирование' },
  { id: 'data', label: 'Работа с данными' },
  { id: 'design', label: 'Инфографика и дизайн' },
  { id: 'testing', label: 'Тестирование' },
  { id: 'automation', label: 'DevOps и автоматизация' },
  { id: 'documentation', label: 'Документы и тексты' },
  { id: 'ai', label: 'ИИ и агенты' },
  { id: 'productivity', label: 'Продуктивность' },
  { id: 'uncategorized', label: 'Без категории' },
] as const satisfies ReadonlyArray<{
  id: MarketBrowse['category'];
  label: string;
}>;

export function marketCategoryLabel(category: MarketItem['category']) {
  return (
    marketCategories.find(({ id }) => id === category)?.label ?? 'Без категории'
  );
}

const numberFormat = new Intl.NumberFormat('ru-RU');
const plural = new Intl.PluralRules('ru-RU');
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
) {
  const count = items.length;
  const shown = numberFormat.format(count);
  const packages = resultNouns[plural.select(count)];
  if (preview) return `В подборке ${shown} ${packages}`;
  if (cursor && total !== null && count < total) {
    const noun = plural.select(total) === 'one' ? 'пакета' : 'пакетов';
    return `Показано ${shown} из ${numberFormat.format(total)} ${noun}`;
  }
  return `${!cursor && total === count ? 'Найдено' : 'Загружено'} ${shown} ${packages}`;
}

export const marketSourceLabels: Record<MarketItem['source'], string> = {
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

export function sourceOptions(kind: MarketBrowse['kind']) {
  const sources =
    kind === 'all'
      ? [...new Set(Object.values(marketplaceFeeds).flat())]
      : marketplaceFeeds[kind];
  return [
    {
      id: 'all' as const,
      label: sources.includes('toolroom')
        ? 'Основные источники'
        : 'Все источники',
    },
    ...sources.map((id) => ({ id, label: marketSourceLabels[id] })),
  ];
}

export function describeSourceFailures(
  failures: MarketBrowseResult['failures'],
) {
  return failures
    .map(({ source, state }) =>
      state === 'rate-limited'
        ? `${marketSourceLabels[source]} (лимит запросов)`
        : marketSourceLabels[source],
    )
    .join(', ');
}

export const resolutionMessages: Record<
  Exclude<MarketResolveResult['state'], 'ready'>,
  string
> = {
  invalid:
    'Укажите публичный репозиторий GitHub, папку скилла или ссылку на файл агента.',
  unsupported: 'По этой ссылке не найден пакет поддерживаемого формата.',
  unavailable: 'Источник пакета недоступен. Попробуйте ещё раз.',
  'rate-limited': 'Источник ограничил число запросов. Попробуйте позже.',
};

export const installMessages: Record<
  Exclude<
    MarketInstallResult['state'] | MarketPlanResult['state'],
    'installed' | 'ready'
  >,
  string
> = {
  conflict:
    'В этой папке или конфиге уже есть запись с таким именем. Выберите другое место или откройте её в библиотеке.',
  unsupported:
    'Формат пакета или конфигурации не поддерживает установку в это место.',
  'copilot-cli-format':
    'В этом месте уже используются настройки Copilot CLI. Выберите личные настройки или другой провайдер, чтобы сохранить существующие серверы.',
  unavailable:
    'Не удалось получить пакет или проверить папку. Попробуйте ещё раз.',
  'runtime-unavailable':
    'Не удалось подготовить движок Impeccable. Повторите установку.',
  'rate-limited': 'ClawHub ограничил число запросов. Попробуйте позже.',
  stale:
    'Место установки или конфиг изменились. Проверьте предпросмотр ещё раз.',
  busy: 'В библиотеке уже меняются файлы. Попробуйте через несколько секунд.',
  failed: 'Не удалось записать файлы. Проверьте доступ к выбранной папке.',
  partial: 'Установка завершилась частично. Ниже перечислены изменённые файлы.',
};
