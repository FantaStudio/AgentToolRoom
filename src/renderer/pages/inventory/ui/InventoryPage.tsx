import { useEffect, useRef, useState } from 'react';
import { Tabs, TabsContent } from '../../../shared/ui/shadcn';
import { kindFilters, visibleEntries } from '../model/catalogueView';
import type {
  CatalogueSort,
  EditorScope,
  KindFilter,
} from '../model/catalogueView';
import { useCatalogue } from '../model/useCatalogue';
import { CatalogueFilters } from './CatalogueFilters';
import { CatalogueResults } from './CatalogueResults';
import { CatalogueToolbar } from './CatalogueToolbar';
import { EntryDetails } from './EntryDetails';
import styles from './InventoryPage.module.css';
import { LibraryHeading } from './LibraryHeading';

type Inspection = Readonly<{ id: string; open: boolean }>;

export function InventoryPage() {
  const { snapshot, error, action, update } = useCatalogue();
  const [scope, setScope] = useState<EditorScope>('codex');
  const [kind, setKind] = useState<KindFilter>('all');
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState<CatalogueSort>('name');
  const [inspection, setInspection] = useState<Inspection | null>(null);
  const search = useRef<HTMLInputElement>(null);
  const content = useRef<HTMLElement>(null);
  const lastTrigger = useRef<HTMLButtonElement>(null);

  const entries = visibleEntries(snapshot?.entries ?? [], {
    scope,
    kind,
    query,
    sort,
  });
  const inspected = snapshot?.entries.find(
    (entry) => entry.id === inspection?.id,
  );
  const inspectorOpen = inspection?.open ?? false;
  const loading = snapshot === null && error === null;
  const refreshing = action === 'refresh';

  useEffect(() => {
    function focusSearch(event: KeyboardEvent) {
      if (
        !inspectorOpen &&
        (event.metaKey || event.ctrlKey) &&
        event.key.toLowerCase() === 'f'
      ) {
        event.preventDefault();
        search.current?.focus();
      }
    }
    window.addEventListener('keydown', focusSearch);
    return () => {
      window.removeEventListener('keydown', focusSearch);
    };
  }, [inspectorOpen]);

  function changeQuery(value: string) {
    setQuery(value);
    content.current?.scrollTo({ top: 0 });
  }

  function resetResults() {
    changeQuery('');
    setKind('all');
    search.current?.focus();
  }

  function inspect(id: string, trigger: HTMLButtonElement) {
    lastTrigger.current = trigger;
    setInspection({ id, open: true });
  }

  function restoreFocus() {
    if (lastTrigger.current?.isConnected) {
      lastTrigger.current.focus({ preventScroll: true });
    } else {
      search.current?.focus();
    }
  }

  return (
    <div className={styles.shell}>
      <CatalogueToolbar
        query={query}
        search={search}
        onQueryChange={changeQuery}
        action={action}
        onRefresh={() => {
          void update('refresh');
        }}
        onAttach={() => {
          void update('attach');
        }}
      />
      <main
        className={styles.body}
        ref={content}
        aria-labelledby="catalogue-title"
      >
        <LibraryHeading
          snapshot={snapshot}
          scope={scope}
          refreshing={refreshing}
          error={error}
        />
        <Tabs
          value={kind}
          onValueChange={(value) => {
            const filter = kindFilters.find(({ id }) => value === id);
            if (filter) setKind(filter.id);
          }}
          className={styles.tabs}
        >
          <CatalogueFilters
            scope={scope}
            sort={sort}
            onScopeChange={setScope}
            onSortChange={setSort}
          />
          {kindFilters.map(({ id }) => (
            <TabsContent key={id} value={id} className={styles.results}>
              {id === kind && (
                <CatalogueResults
                  entries={entries}
                  loading={loading}
                  refreshing={refreshing}
                  hasSnapshot={snapshot !== null}
                  filtered={kind !== 'all' || query.trim() !== ''}
                  onInspect={inspect}
                  onReset={resetResults}
                />
              )}
            </TabsContent>
          ))}
        </Tabs>
      </main>
      <EntryDetails
        entry={inspected}
        open={inspectorOpen}
        onClose={() => {
          setInspection((current) => current && { ...current, open: false });
        }}
        restoreFocus={restoreFocus}
      />
    </div>
  );
}
