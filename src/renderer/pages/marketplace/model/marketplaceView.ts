import type {
  MarketBrowse,
  MarketInstallResult,
  MarketItem,
  MarketPlanResult,
  MarketResolveResult,
} from '../../../../contracts/marketplace';

export const marketFilters: ReadonlyArray<{
  value: MarketBrowse['kind'];
  label: string;
}> = [
  { value: 'all', label: 'Все' },
  { value: 'skill', label: 'Скиллы' },
  { value: 'mcp', label: 'MCP' },
  { value: 'agent', label: 'Агенты' },
  { value: 'plugin', label: 'Плагины' },
];

export const marketSourceLabels: Record<MarketItem['source'], string> = {
  skills: 'skills.sh',
  registry: 'Official MCP Registry',
  copilot: 'Awesome Copilot',
  codex: 'Codex Official',
  github: 'GitHub',
};

export const resolutionMessages: Record<
  Exclude<MarketResolveResult['state'], 'ready'>,
  string
> = {
  invalid:
    'Укажите публичный репозиторий GitHub, папку скилла или ссылку на файл агента.',
  unsupported: 'По этой ссылке не найден пакет поддерживаемого формата.',
  unavailable: 'Источник пакета недоступен. Попробуйте ещё раз.',
  'rate-limited': 'GitHub ограничил число запросов. Попробуйте позже.',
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
  stale:
    'Место установки или конфиг изменились. Проверьте предпросмотр ещё раз.',
  busy: 'В библиотеке уже меняются файлы. Попробуйте через несколько секунд.',
  failed: 'Не удалось записать файлы. Проверьте доступ к выбранной папке.',
  partial: 'Установка завершилась частично. Ниже перечислены изменённые файлы.',
};
