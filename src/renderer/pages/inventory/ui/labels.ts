import { providers } from '../../../../contracts/catalogue';
import type {
  CatalogueIssue,
  CatalogueOrigin,
  EditorId,
  EntryKind,
} from '../../../../contracts/catalogue';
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
  if (provider === 'copilot') return editorLabels.vscode;
  const name = providers[provider];
  return editor && name !== editorLabels[editor]
    ? `${name} (${editorLabels[editor]})`
    : name;
}

export const scopeLabels: Record<EditorScope, string> = {
  all: 'Все редакторы',
  ...editorLabels,
};

export const kindLabels: Record<EntryKind, string> = {
  skill: 'Скилл',
  mcp: 'MCP',
  agent: 'Агент',
};

export const issueLabels: Record<CatalogueIssue['reason'], string> = {
  unreadable: 'Файл недоступен',
  invalid: 'Формат файла не распознан',
  outside: 'Ссылка за пределами известных источников',
  limit: 'Достигнут предел чтения источника',
};

const dateFormat = new Intl.DateTimeFormat('ru-RU', {
  dateStyle: 'medium',
  timeStyle: 'short',
});

export function formattedDate(value: string) {
  return dateFormat.format(new Date(value));
}

const shortDate = new Intl.DateTimeFormat('ru-RU', {
  day: 'numeric',
  month: 'short',
});
const dateWithYear = new Intl.DateTimeFormat('ru-RU', { dateStyle: 'medium' });

export function compactDate(value: string) {
  const date = new Date(value);
  const format =
    date.getFullYear() === new Date().getFullYear() ? shortDate : dateWithYear;
  return format.format(date);
}

const clockFormat = new Intl.DateTimeFormat('ru-RU', { timeStyle: 'short' });

export function scanTime(value: string) {
  return clockFormat.format(new Date(value));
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

export function catalogueCount(value: number) {
  return `${String(value)} ${entryCounts[plural.select(value)]}`;
}
