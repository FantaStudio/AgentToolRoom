import { FileSearch } from 'lucide-react';
import type { CatalogueEntry } from '../../../../contracts/catalogue';
import { Button, Skeleton } from '../../../shared/ui/shadcn';
import { EntryCard } from './EntryCard';
import type { InspectEntry } from './EntryCard';
import styles from './InventoryPage.module.css';
import { catalogueCount } from './labels';

const placeholders = ['one', 'two', 'three', 'four', 'five', 'six'];

type Props = Readonly<{
  entries: readonly CatalogueEntry[];
  loading: boolean;
  refreshing: boolean;
  hasSnapshot: boolean;
  filtered: boolean;
  onInspect: InspectEntry;
  onReset: () => void;
}>;

function EmptyCatalogue({
  filtered,
  onReset,
}: Readonly<{ filtered: boolean; onReset: () => void }>) {
  return (
    <div className={styles.empty}>
      <FileSearch aria-hidden="true" />
      <p>
        {filtered
          ? 'По этим условиям ничего не найдено.'
          : 'В известных источниках ничего не найдено.'}
      </p>
      {filtered ? (
        <Button type="button" variant="outline" onClick={onReset}>
          Сбросить поиск и тип
        </Button>
      ) : (
        <span>Подключите папку, чтобы проверить настройки проекта.</span>
      )}
    </div>
  );
}

export function CatalogueResults({
  entries,
  loading,
  refreshing,
  hasSnapshot,
  filtered,
  onInspect,
  onReset,
}: Props) {
  return (
    <>
      <output className={styles.count}>
        {hasSnapshot && catalogueCount(entries.length)}
        {loading && 'Ищем инструменты…'}
      </output>
      <div className={styles.cards} aria-busy={loading || refreshing}>
        {loading &&
          placeholders.map((id) => (
            <Skeleton
              key={id}
              className={styles.placeholder}
              aria-hidden="true"
            />
          ))}
        {hasSnapshot && entries.length === 0 && (
          <EmptyCatalogue filtered={filtered} onReset={onReset} />
        )}
        {entries.map((entry) => (
          <EntryCard key={entry.id} entry={entry} onInspect={onInspect} />
        ))}
      </div>
    </>
  );
}
