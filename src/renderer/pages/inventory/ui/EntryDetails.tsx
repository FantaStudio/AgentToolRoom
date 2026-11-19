import { Title } from '@mantine/core';
import type { CatalogueEntry } from '../../../../contracts/catalogue';
import { editorLabels, formattedDate, kindLabels } from './labels';
import styles from './InventoryPage.module.css';

function mcpEnabledLabel(enabled: boolean | null) {
  if (enabled === null) return 'В конфиге не указано';
  return enabled ? 'Включён в конфиге' : 'Отключён в конфиге';
}

function mcpFormatLabel(entry: CatalogueEntry) {
  switch (entry.mcpFormat) {
    case 'mcp_servers':
      return 'Codex TOML';
    case 'servers':
      return 'VS Code (servers)';
    case 'mcpServers':
      if (entry.editors.length > 1) return 'MCP JSON (mcpServers)';
      return entry.editors[0] === 'vscode'
        ? 'Copilot (mcpServers)'
        : 'Cursor (mcpServers)';
    default:
      return 'Не указан';
  }
}

export function EntryDetails({
  entry,
}: Readonly<{ entry: CatalogueEntry | undefined }>) {
  return (
    <aside className={styles.inspector} aria-label="Детали инструмента">
      {entry && (
        <>
          <span className={styles.kind}>{kindLabels[entry.kind]}</span>
          <Title order={2} className={styles.entryTitle}>
            {entry.name}
          </Title>
          <p className={styles.purpose}>
            {entry.description ?? 'Описание не указано в источнике.'}
          </p>

          <dl className={styles.details}>
            <div>
              <dt>Файл-источник</dt>
              <dd>
                <code className={styles.source}>{entry.sourcePath}</code>
              </dd>
            </div>
            <div>
              <dt>Найден в</dt>
              <dd className={styles.seenIn}>
                {entry.editors.map((editor) => (
                  <span key={editor}>{editorLabels[editor]}</span>
                ))}
              </dd>
            </div>
            <div className={styles.properties}>
              <div>
                <dt>Область</dt>
                <dd>
                  {entry.project
                    ? `Проект ${entry.project}`
                    : 'Пользовательская'}
                </dd>
              </div>
              <div>
                <dt>
                  {entry.kind === 'mcp' ? 'Конфиг изменён' : 'Файл изменён'}
                </dt>
                <dd>
                  <time dateTime={entry.modifiedAt}>
                    {formattedDate(entry.modifiedAt)}
                  </time>
                </dd>
              </div>
              {entry.kind === 'mcp' && (
                <>
                  <div>
                    <dt>Включение</dt>
                    <dd>{mcpEnabledLabel(entry.enabled)}</dd>
                  </div>
                  <div>
                    <dt>Доступность</dt>
                    <dd>Не проверялась</dd>
                  </div>
                  <div>
                    <dt>Формат записи</dt>
                    <dd>{mcpFormatLabel(entry)}</dd>
                  </div>
                </>
              )}
            </div>
          </dl>
        </>
      )}
    </aside>
  );
}
