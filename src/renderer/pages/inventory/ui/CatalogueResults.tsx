import type { CatalogueEntry } from '../../../../contracts/catalogue';
import {
  CatalogueCount,
  CatalogueEmpty,
  CatalogueGallery,
} from '../../../shared/ui/catalogue';
import { Button } from '../../../shared/ui/shadcn';
import { skillUpdateFor } from '../model/skillUpdates';
import type { SkillResults } from '../model/skillUpdates';
import { EntryCard } from './EntryCard';
import type { InspectEntry } from './EntryCard';
import { catalogueCount } from './labels';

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
    <CatalogueEmpty
      message={
        message ??
        (filtered
          ? 'По этим условиям ничего не найдено.'
          : 'В известных источниках ничего не найдено.')
      }
    >
      {filtered && (
        <Button type="button" variant="outline" onClick={onReset}>
          Сбросить фильтры
        </Button>
      )}
    </CatalogueEmpty>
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
  const initialPlaceholders = loading ? 6 : 0;
  const pendingMessage = checkingUpdates
    ? 'Проверяем обновления…'
    : 'Ищем инструменты…';
  return (
    <>
      <CatalogueCount>
        {pending
          ? pendingMessage
          : hasSnapshot && catalogueCount(entries.length)}
      </CatalogueCount>
      <CatalogueGallery
        busy={pending || refreshing}
        placeholderCount={checkingUpdates ? 2 : initialPlaceholders}
      >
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
      </CatalogueGallery>
    </>
  );
}
