import { FileSearch } from 'lucide-react';
import type { CatalogueEntry } from '../../../../contracts/catalogue';
import { Button, Skeleton } from '../../../shared/ui/shadcn';
import { skillUpdateFor } from '../model/skillUpdates';
import type { SkillResults } from '../model/skillUpdates';
import { EntryCard } from './EntryCard';
import type { InspectEntry } from './EntryCard';
import styles from './InventoryPage.module.css';
import { catalogueCount } from './labels';

const placeholders = ['one', 'two', 'three', 'four', 'five', 'six'];

type Props = Readonly<{
  entries: readonly CatalogueEntry[];
  loading: boolean;
  checkingUpdates: boolean;
  refreshing: boolean;
  hasSnapshot: boolean;
  filtered: boolean;
  emptyMessage: string | undefined;
  updates: SkillResults;
  onInspect: InspectEntry;
  onReset: () => void;
}>;

function EmptyCatalogue({
  filtered,
  message,
  onReset,
}: Readonly<{
  filtered: boolean;
  message: string | undefined;
  onReset: () => void;
}>) {
  return (
    <div className={styles.empty}>
      <FileSearch aria-hidden="true" />
      <p>
        {message ??
          (filtered
            ? 'По этим условиям ничего не найдено.'
            : 'В известных источниках ничего не найдено.')}
      </p>
      {filtered && (
        <Button type="button" variant="outline" onClick={onReset}>
          Сбросить фильтры
        </Button>
      )}
    </div>
  );
}

export function CatalogueResults({
  entries,
  loading,
  checkingUpdates,
  refreshing,
  hasSnapshot,
  filtered,
  emptyMessage,
  updates,
  onInspect,
  onReset,
}: Props) {
  const pending = loading || checkingUpdates;
  const pendingMessage = checkingUpdates
    ? 'Проверяем обновления…'
    : 'Ищем инструменты…';
  return (
    <>
      <output className={styles.count}>
        {pending
          ? pendingMessage
          : hasSnapshot && catalogueCount(entries.length)}
      </output>
      <div className={styles.cards} aria-busy={pending || refreshing}>
        {pending &&
          (checkingUpdates ? placeholders.slice(0, 2) : placeholders).map(
            (id) => (
              <Skeleton
                key={id}
                className={styles.placeholder}
                aria-hidden="true"
              />
            ),
          )}
        {!pending && hasSnapshot && entries.length === 0 && (
          <EmptyCatalogue
            filtered={filtered}
            message={emptyMessage}
            onReset={onReset}
          />
        )}
        {entries.map((entry) => (
          <EntryCard
            key={entry.id}
            entry={entry}
            update={skillUpdateFor(entry, updates)}
            onInspect={onInspect}
          />
        ))}
      </div>
    </>
  );
}
