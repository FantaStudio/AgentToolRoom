import { providers } from '../../../../contracts/catalogue';
import type {
  CatalogueIssue,
  CatalogueOrigin,
  EditorId,
} from '../../../../contracts/catalogue';
import type { SkillActionState } from '../../../../contracts/skill-actions';
import type { Locale, Text } from '../../../shared/i18n';
import type { EditorScope } from '../model/catalogueView';

export const editorLabels: Record<EditorId, string> = {
  codex: 'Codex',
  cursor: 'Cursor',
  vscode: 'VS Code',
  windsurf: 'Windsurf',
  zed: 'Zed',
  zcode: 'ZCode',
};

export function originLabel({ provider, editor }: CatalogueOrigin) {
  const name = providers[provider];
  if (provider === 'copilot') return name;
  return editor && name !== editorLabels[editor]
    ? `${name} (${editorLabels[editor]})`
    : name;
}

export function scopeLabel(scope: EditorScope, text: Text) {
  return scope === 'all'
    ? text('Все редакторы', 'All editors')
    : editorLabels[scope];
}

export const issueLabels = {
  unreadable: ['Файл недоступен', 'File unavailable'],
  invalid: ['Формат файла не распознан', 'File format not recognized'],
  outside: [
    'Ссылка за пределами известных источников',
    'Link points outside known sources',
  ],
  limit: ['Достигнут предел чтения источника', 'Source reading limit reached'],
} as const satisfies Record<
  CatalogueIssue['reason'],
  readonly [string, string]
>;

export const skillActionLabels = {
  copied: ['Скилл скопирован.', 'Skill copied.'],
  updated: ['', ''],
  cancelled: ['', ''],
  exists: [
    'В этой папке уже есть скилл с таким именем.',
    'A skill with this name already exists in this folder.',
  ],
  reserved: [
    'Имя уже занято в журнале установки этой папки. Выберите другую папку.',
    'The installation log already contains this name. Choose another folder.',
  ],
  'not-collection': [
    'Эта папка уже содержит отдельный скилл. Выберите другую папку.',
    'This folder already contains a standalone skill. Choose another folder.',
  ],
  stale: [
    'Скилл или папка изменились. Обновите каталог и повторите.',
    'The skill or folder changed. Refresh the catalogue and try again.',
  ],
  busy: [
    'Дождитесь завершения операции со скиллом.',
    'Wait for the skill operation to finish.',
  ],
  'changed-source': [
    'Запись в журнале установки изменилась. Обновите каталог.',
    'The installation log entry changed. Refresh the catalogue.',
  ],
  unsupported: [
    'Пакет содержит неподдерживаемые, служебные файлы или ссылки.',
    'The package contains unsupported files, service files, or links.',
  ],
  unavailable: [
    'Не удалось получить новую версию из источника.',
    'Could not retrieve the new version from its source.',
  ],
  'runtime-unavailable': [
    'Не удалось подготовить движок Impeccable. Повторите обновление.',
    'Could not prepare the Impeccable engine. Try the update again.',
  ],
  'rate-limited': [
    'GitHub ограничил запросы. Повторите позже.',
    'GitHub limited requests. Try again later.',
  ],
  current: ['', ''],
  failed: [
    'Не удалось завершить операцию.',
    'Could not complete the operation.',
  ],
} as const satisfies Record<SkillActionState, readonly [string, string]>;

function dateFormats(locale: Locale) {
  return {
    full: new Intl.DateTimeFormat(locale, {
      dateStyle: 'medium',
      timeStyle: 'short',
    }),
    short: new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short' }),
    year: new Intl.DateTimeFormat(locale, { dateStyle: 'medium' }),
    clock: new Intl.DateTimeFormat(locale, { timeStyle: 'short' }),
    number: new Intl.NumberFormat(locale),
  };
}

const formats = { ru: dateFormats('ru'), en: dateFormats('en') };

export function formattedDate(value: string, locale: Locale) {
  return formats[locale].full.format(new Date(value));
}

export function compactDate(value: string, locale: Locale) {
  const date = new Date(value);
  const { short, year } = formats[locale];
  const format = date.getFullYear() === new Date().getFullYear() ? short : year;
  return format.format(date);
}

export function scanTime(value: string, locale: Locale) {
  return formats[locale].clock.format(new Date(value));
}

const plural = new Intl.PluralRules('ru-RU');
const entryCounts: Record<Intl.LDMLPluralRule, string> = {
  zero: 'инструментов',
  one: 'инструмент',
  two: 'инструмента',
  few: 'инструмента',
  many: 'инструментов',
  other: 'инструмента',
};

export function catalogueCount(value: number, locale: Locale) {
  const count = formats[locale].number.format(value);
  if (locale === 'en') return `${count} ${value === 1 ? 'tool' : 'tools'}`;
  return `${count} ${entryCounts[plural.select(value)]}`;
}
