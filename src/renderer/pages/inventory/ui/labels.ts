import type {
  CatalogueIssue,
  EditorId,
  EntryKind,
} from '../../../../contracts/catalogue';

export const editorLabels: Record<EditorId, string> = {
  codex: 'Codex',
  cursor: 'Cursor',
  vscode: 'VS Code',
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
