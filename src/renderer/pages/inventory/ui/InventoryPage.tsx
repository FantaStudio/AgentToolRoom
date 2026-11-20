import { useEffect, useRef, useState } from 'react';
import { Tabs, TabsContent } from '../../../shared/ui/shadcn';
import { kindFilters, visibleEntries } from '../model/catalogueView';
import type {
  CatalogueSort,
  EditorScope,
  KindFilter,
  ProviderScope,
} from '../model/catalogueView';
import { skillUpdateFor, useSkillUpdates } from '../model/skillUpdates';
import type { SkillFilter } from '../model/skillUpdates';
import { useCatalogue } from '../model/useCatalogue';
import { useCatalogueGuide } from '../model/useCatalogueGuide';
import { CatalogueFilters } from './CatalogueFilters';
import { CatalogueResults } from './CatalogueResults';
import { CatalogueToolbar } from './CatalogueToolbar';
import { EntryDetails } from './EntryDetails';
import { FirstRunGuide } from './FirstRunGuide';
import styles from './InventoryPage.module.css';
import { LibraryHeading } from './LibraryHeading';
import { SkillControls } from './SkillControls';
import { SourcesSheet } from './SourcesSheet';

type Inspection = Readonly<{ id: string; open: boolean }>;

export function InventoryPage() {
  const {
    snapshot,
    error,
    action,
    sourceError,
    skillError,
    refresh,
    attach,
    chooseSource,
    removeSource,
    markSkill,
    removeSkills,
  } = useCatalogue();
  const guide = useCatalogueGuide();
  const skillUpdates = useSkillUpdates();
  const [scope, setScope] = useState<EditorScope>('all');
  const [provider, setProvider] = useState<ProviderScope>('all');
  const [kind, setKind] = useState<KindFilter>('all');
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState<CatalogueSort>('name');
  const [inspection, setInspection] = useState<Inspection | null>(null);
  const [sourcesOpen, setSourcesOpen] = useState(false);
  const [editorOpen, setEditorOpen] = useState(false);
  const [skills, setSkills] = useState<SkillFilter>('all');
  const search = useRef<HTMLInputElement>(null);
  const content = useRef<HTMLElement>(null);
  const lastTrigger = useRef<HTMLButtonElement>(null);
  const editorControl = useRef<HTMLButtonElement>(null);
  const sourceControl = useRef<HTMLButtonElement>(null);

  const entries = visibleEntries(snapshot?.entries ?? [], {
    scope,
    provider,
    kind,
    query,
    sort,
    skills,
    updates: skillUpdates.updates,
  });
  const inspected = snapshot?.entries.find(
    (entry) => entry.id === inspection?.id,
  );
  const inspectorOpen = inspection?.open ?? false;
  const loading = snapshot === null && error === null;
  const refreshing = action === 'refresh';
  const canCheckSkills =
    snapshot?.entries.some(
      ({ skill }) => skill?.origin === 'installed' && skill.revision !== null,
    ) ?? false;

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

  function changeQuery(value: string) {
    setQuery(value);
    content.current?.scrollTo({ top: 0 });
  }

  function resetResults() {
    changeQuery('');
    setKind('all');
    setProvider('all');
    setScope('all');
    setSkills('all');
    search.current?.focus();
  }

  function checkSkills() {
    void skillUpdates.check();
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
          void refresh();
        }}
        onAttach={() => {
          void attach();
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
          sourceControl={sourceControl}
          onSources={() => {
            setSourcesOpen(true);
          }}
          guide={
            <FirstRunGuide
              open={guide.open}
              attachBusy={action !== null}
              onOpenChange={guide.changeOpen}
              onChooseProject={() => {
                void attach();
              }}
              onChooseEditor={() => {
                editorControl.current?.focus();
                setEditorOpen(true);
              }}
            />
          }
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
            editorOpen={editorOpen}
            onEditorOpenChange={setEditorOpen}
            onScopeChange={setScope}
            onProviderChange={setProvider}
            onSortChange={setSort}
          />
          {kindFilters.map(({ id }) => (
            <TabsContent key={id} value={id} className={styles.results}>
              {id === 'skill' && id === kind && (
                <SkillControls
                  selected={skills}
                  canCheck={canCheckSkills}
                  checkedAt={skillUpdates.checkedAt}
                  checking={skillUpdates.checking}
                  failed={skillUpdates.failed}
                  onSelect={setSkills}
                  onCheck={checkSkills}
                />
              )}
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
                  updates={skillUpdates.updates}
                />
              )}
            </TabsContent>
          ))}
        </Tabs>
      </main>
      <EntryDetails
        entry={inspected}
        catalogue={snapshot?.entries ?? []}
        open={inspectorOpen}
        onClose={() => {
          setInspection((current) => current && { ...current, open: false });
        }}
        restoreFocus={restoreFocus}
        skillUpdate={
          inspected
            ? skillUpdateFor(inspected, skillUpdates.updates)
            : undefined
        }
        skillCheckedAt={skillUpdates.checkedAt}
        skillChecking={skillUpdates.checking}
        checkFailed={skillUpdates.failed}
        skillBusy={action !== null}
        skillError={skillError}
        onMarkSkill={(id, own) => {
          void markSkill(id, own);
        }}
        onCheckSkills={checkSkills}
        onTrashSkills={removeSkills}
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
