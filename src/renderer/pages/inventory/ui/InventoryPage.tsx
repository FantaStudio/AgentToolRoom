import { useEffect, useRef, useState } from 'react';
import { Tabs, TabsContent } from '../../../shared/ui/shadcn';
import { kindFilters, visibleEntries } from '../model/catalogueView';
import type {
  CatalogueSort,
  EditorScope,
  KindFilter,
  ProviderScope,
} from '../model/catalogueView';
import { useCatalogue } from '../model/useCatalogue';
import { useCatalogueGuide } from '../model/useCatalogueGuide';
import { CatalogueFilters } from './CatalogueFilters';
import { CatalogueResults } from './CatalogueResults';
import { CatalogueToolbar } from './CatalogueToolbar';
import { EntryDetails } from './EntryDetails';
import { FirstRunGuide, guideDescription } from './FirstRunGuide';
import styles from './InventoryPage.module.css';
import { LibraryHeading } from './LibraryHeading';
import { SourcesSheet } from './SourcesSheet';

type Inspection = Readonly<{ id: string; open: boolean }>;

export function InventoryPage() {
  const {
    snapshot,
    error,
    action,
    sourceError,
    refresh,
    attach,
    chooseSource,
    removeSource,
  } = useCatalogue();
  const guide = useCatalogueGuide();
  const [scope, setScope] = useState<EditorScope>('all');
  const [provider, setProvider] = useState<ProviderScope>('all');
  const [kind, setKind] = useState<KindFilter>('all');
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState<CatalogueSort>('name');
  const [inspection, setInspection] = useState<Inspection | null>(null);
  const [sourcesOpen, setSourcesOpen] = useState(false);
  const search = useRef<HTMLInputElement>(null);
  const content = useRef<HTMLElement>(null);
  const lastTrigger = useRef<HTMLButtonElement>(null);
  const attachControl = useRef<HTMLButtonElement>(null);
  const editorControl = useRef<HTMLButtonElement>(null);
  const sourceControl = useRef<HTMLButtonElement>(null);

  const entries = visibleEntries(snapshot?.entries ?? [], {
    scope,
    provider,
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
        !sourcesOpen &&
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
  }, [inspectorOpen, sourcesOpen]);

  useEffect(() => {
    if (guide.step === 'editor') editorControl.current?.focus();
  }, [guide.step]);

  function changeQuery(value: string) {
    setQuery(value);
    content.current?.scrollTo({ top: 0 });
  }

  function resetResults() {
    changeQuery('');
    setKind('all');
    setProvider('all');
    setScope('all');
    search.current?.focus();
  }

  function dismissGuide() {
    const control = guide.step === 'editor' ? editorControl : attachControl;
    control.current?.focus({ preventScroll: true });
    guide.dismiss();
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
        attachControl={attachControl}
        attachGuide={guide.step === 'project' ? guideDescription : undefined}
        onRefresh={() => {
          void refresh();
        }}
        onAttach={() => {
          void attach().then((attached) => {
            if (attached) guide.advance();
          });
        }}
      />
      {guide.step && (
        <FirstRunGuide
          step={guide.step}
          onNext={guide.advance}
          onDismiss={dismissGuide}
        />
      )}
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
          sourceControl={sourceControl}
          onSources={() => {
            setSourcesOpen(true);
          }}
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
            provider={provider}
            sort={sort}
            editorControl={editorControl}
            editorGuide={guide.step === 'editor' ? guideDescription : undefined}
            onScopeChange={(next) => {
              setScope(next);
              if (guide.step === 'editor') guide.dismiss();
            }}
            onProviderChange={setProvider}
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
                  filtered={
                    scope !== 'all' ||
                    provider !== 'all' ||
                    kind !== 'all' ||
                    query.trim() !== ''
                  }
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
      <SourcesSheet
        open={sourcesOpen}
        busy={action !== null}
        error={sourceError}
        sources={snapshot?.customSources ?? []}
        onClose={() => {
          setSourcesOpen(false);
        }}
        restoreFocus={() => {
          sourceControl.current?.focus({ preventScroll: true });
        }}
        onChoose={chooseSource}
        onRemove={removeSource}
      />
    </div>
  );
}
