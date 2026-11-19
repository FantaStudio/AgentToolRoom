import {
  Button,
  Skeleton,
  TextInput,
  Title,
  UnstyledButton,
} from '@mantine/core';
import { useEffect, useRef, useState } from 'react';
import { editors } from '../../../../contracts/catalogue';
import type { EditorId, EntryKind } from '../../../../contracts/catalogue';
import { toolroomMark } from '../../../shared/ui/brand';
import { useCatalogue } from '../model/useCatalogue';
import { EntryDetails } from './EntryDetails';
import { EntryKindIcon } from './EntryKindIcon';
import { editorLabels, formattedDate, issueLabels, kindLabels } from './labels';
import styles from './InventoryPage.module.css';

type Filter = EntryKind | 'all';
const filters: { id: Filter; label: string }[] = [
  { id: 'all', label: 'Все' },
  { id: 'skill', label: 'Скиллы' },
  { id: 'mcp', label: 'MCP' },
  { id: 'agent', label: 'Агенты' },
];

const plural = new Intl.PluralRules('ru-RU');
const entryCounts: Record<Intl.LDMLPluralRule, string> = {
  zero: 'инструментов',
  one: 'инструмент',
  two: 'инструмента',
  few: 'инструмента',
  many: 'инструментов',
  other: 'инструмента',
};

export function InventoryPage() {
  const { snapshot, error, action, update } = useCatalogue();
  const [editor, setEditor] = useState<EditorId>('codex');
  const [kind, setKind] = useState<Filter>('all');
  const [query, setQuery] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const search = useRef<HTMLInputElement>(null);

  const normalized = query.toLocaleLowerCase('ru').trim();
  const entries =
    snapshot?.entries.filter(
      (entry) =>
        entry.editors.includes(editor) &&
        (kind === 'all' || kind === entry.kind) &&
        (!normalized ||
          [entry.name, entry.description, entry.sourcePath].some((field) =>
            field?.toLocaleLowerCase('ru').includes(normalized),
          )),
    ) ?? [];
  const selected =
    entries.find((entry) => entry.id === selectedId) ?? entries[0];
  const issues =
    snapshot?.issues.filter((issue) => issue.editors.includes(editor)) ?? [];
  const loading = snapshot === null && error === null;

  useEffect(() => {
    function focusSearch(event: KeyboardEvent) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'f') {
        event.preventDefault();
        search.current?.focus();
      }
    }
    window.addEventListener('keydown', focusSearch);
    return () => {
      window.removeEventListener('keydown', focusSearch);
    };
  }, []);

  return (
    <main className={styles.shell}>
      <header className={styles.toolbar}>
        <div className={styles.brand}>
          <img src={toolroomMark} alt="" width={24} height={24} />
          <span>Agent Toolroom</span>
        </div>
        <TextInput
          ref={search}
          className={styles.search}
          classNames={{ input: styles.searchInput, section: styles.searchIcon }}
          aria-label="Поиск по имени, описанию или пути"
          placeholder="Имя, описание или путь"
          size="sm"
          leftSection={<EntryKindIcon kind={null} />}
          value={query}
          onChange={(event) => {
            setQuery(event.currentTarget.value);
          }}
        />
        <div className={styles.actions}>
          <Button
            size="sm"
            variant="default"
            loading={action === 'refresh'}
            disabled={action !== null}
            onClick={() => {
              void update('refresh');
            }}
          >
            Обновить
          </Button>
          <Button
            size="sm"
            variant="default"
            loading={action === 'attach'}
            disabled={action !== null}
            onClick={() => {
              void update('attach');
            }}
          >
            Подключить папку
          </Button>
        </div>
      </header>

      <nav className={styles.editors} aria-label="Редакторы">
        <p className={styles.navLabel}>Редакторы</p>
        {editors.map((id) => (
          <UnstyledButton
            key={id}
            className={styles.editor}
            aria-current={id === editor}
            onClick={() => {
              setEditor(id);
            }}
          >
            {editorLabels[id]}
          </UnstyledButton>
        ))}
        {!!snapshot?.projects.length && (
          <details className={styles.projects}>
            <summary>Подключённые папки</summary>
            <ul>
              {snapshot.projects.map((project) => (
                <li key={project}>{project}</li>
              ))}
            </ul>
          </details>
        )}
      </nav>

      <section className={styles.catalogue} aria-labelledby="editor-heading">
        <header className={styles.catalogueHead}>
          <Title id="editor-heading" order={1} className={styles.heading}>
            {editorLabels[editor]}
          </Title>
          <fieldset className={styles.filters} aria-label="Тип инструмента">
            {filters.map((filter) => (
              <UnstyledButton
                key={filter.id}
                aria-pressed={kind === filter.id}
                className={styles.filter}
                onClick={() => {
                  setKind(filter.id);
                }}
              >
                {filter.label}
              </UnstyledButton>
            ))}
          </fieldset>
        </header>

        <div className={styles.records} aria-busy={loading}>
          {error && (
            <p role="alert" className={styles.problem}>
              {error}
            </p>
          )}
          {issues.length > 0 && (
            <details className={styles.issues}>
              <summary>Некоторые источники прочитаны не полностью</summary>
              <ul>
                {issues.map((issue) => (
                  <li key={`${issue.sourcePath}-${issue.reason}`}>
                    {issueLabels[issue.reason]} <code>{issue.sourcePath}</code>
                  </li>
                ))}
              </ul>
            </details>
          )}

          {loading && (
            <div className={styles.loading}>
              <Skeleton height={52} />
              <Skeleton height={52} />
              <Skeleton height={52} />
            </div>
          )}
          {snapshot && entries.length === 0 && (
            <p className={styles.empty}>
              {normalized || kind !== 'all'
                ? 'По этим условиям ничего не найдено.'
                : 'В известных источниках редактора ничего не найдено. Подключите папку, чтобы проверить настройки проекта.'}
            </p>
          )}

          {entries.map((entry) => (
            <UnstyledButton
              key={entry.id}
              className={styles.entry}
              aria-pressed={entry.id === selected?.id}
              onClick={() => {
                setSelectedId(entry.id);
              }}
            >
              <span className={styles.glyph}>
                <EntryKindIcon kind={entry.kind} />
              </span>
              <span className={styles.entryLabel}>
                <span className={styles.name}>{entry.name}</span>
                <span className={styles.snippet}>
                  {entry.description ?? 'Описание не указано'}
                </span>
              </span>
              <span className={styles.kind}>{kindLabels[entry.kind]}</span>
            </UnstyledButton>
          ))}
        </div>

        <output className={styles.count}>
          {snapshot && (
            <>
              <span>
                {entries.length} {entryCounts[plural.select(entries.length)]}
              </span>
              <time dateTime={snapshot.scannedAt}>
                Проверено {formattedDate(snapshot.scannedAt)}
              </time>
            </>
          )}
          {loading && 'Ищем инструменты…'}
        </output>
      </section>

      <EntryDetails entry={selected} />
    </main>
  );
}
