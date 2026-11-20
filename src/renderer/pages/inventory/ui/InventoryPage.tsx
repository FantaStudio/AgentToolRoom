import { Clock3 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Button, Tabs, TabsContent } from '../../../shared/ui/shadcn';
import type { CatalogueFileRef } from '../../../../contracts/catalogue';
import {
  hasCatalogueFilters,
  kindFilters,
  visibleEntries,
} from '../model/catalogueView';
import type {
  CatalogueSort,
  EditorScope,
  KindFilter,
  ProviderScope,
} from '../model/catalogueView';
import {
  skillCheckCoverage,
  skillUpdateFor,
  useSkillUpdates,
} from '../model/skillUpdates';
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
import { SkillAutoManager } from './SkillAutoManager';
import { SkillControls } from './SkillControls';
import { SkillOperations } from './SkillOperations';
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
    copySkill,
    updateSkill,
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
  const [autoUpdatesOpen, setAutoUpdatesOpen] = useState(false);
  const [editorOpen, setEditorOpen] = useState(false);
  const [skills, setSkills] = useState<SkillFilter>('all');
  const search = useRef<HTMLInputElement>(null);
  const content = useRef<HTMLElement>(null);
  const lastTrigger = useRef<HTMLButtonElement>(null);
  const editorControl = useRef<HTMLButtonElement>(null);
  const sourceControl = useRef<HTMLButtonElement>(null);
  const autoUpdatesControl = useRef<HTMLButtonElement>(null);

  const catalogue = snapshot?.entries ?? [];
  const view = {
    scope,
    provider,
    kind,
    query,
    sort,
    skills,
    updates: skillUpdates.updates,
  };
  const entries = visibleEntries(catalogue, view);
  const inspected = catalogue.find((entry) => entry.id === inspection?.id);
  const inspectedUpdate = inspected
    ? skillUpdateFor(inspected, skillUpdates.updates)
    : undefined;
  const inspectorOpen = inspection?.open ?? false;
  const loading = snapshot === null && error === null;
  const refreshing = action === 'refresh';
  const { canCheck: canCheckSkills, incomplete: incompleteSkillCheck } =
    skillCheckCoverage(catalogue, skillUpdates.checkedAt, skillUpdates.updates);
  const filtered = hasCatalogueFilters(view);
  const updateEmpty =
    kind === 'updates' && !filtered
      ? updateEmptyMessage(
          canCheckSkills,
          !!skillUpdates.checkedAt,
          skillUpdates.failed || incompleteSkillCheck,
        )
      : undefined;

  useEffect(() => {
    function focusSearch(event: KeyboardEvent) {
      if (
        !inspectorOpen &&
        !sourcesOpen &&
        !autoUpdatesOpen &&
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
  }, [inspectorOpen, sourcesOpen, autoUpdatesOpen]);

  function changeQuery(value: string) {
    setQuery(value);
    content.current?.scrollTo({ top: 0 });
  }

  function resetResults() {
    changeQuery('');
    if (kind === 'mcp' || kind === 'agent') setKind('all');
    setProvider('all');
    setScope('all');
    setSkills('all');
    search.current?.focus();
  }

  function checkSkills() {
    if (!action) void skillUpdates.check();
  }

  async function updateInspectedSkill(reference: CatalogueFileRef) {
    const result = await updateSkill(reference);
    if (result.state === 'updated' || result.state === 'current') {
      const entries = result.snapshot?.entries ?? catalogue;
      const selected = entries.find(({ id }) => id === reference.id);
      if (selected && (result.snapshot || result.state === 'current'))
        skillUpdates.acceptCurrent(selected);
    }
    return result;
  }

  function selectKind(value: string) {
    const filter = kindFilters.find(({ id }) => id === value);
    if (!filter) return;
    setKind(filter.id);
    if (
      filter.id === 'updates' &&
      !skillUpdates.checkedAt &&
      !skillUpdates.failed
    )
      checkSkills();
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
          autoUpdates={
            <Button
              type="button"
              variant="ghost"
              size="xs"
              className={styles.sourcesButton}
              ref={autoUpdatesControl}
              aria-haspopup="dialog"
              onClick={() => {
                setAutoUpdatesOpen(true);
              }}
            >
              <Clock3 aria-hidden="true" /> Автообновления
            </Button>
          }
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
        <Tabs value={kind} onValueChange={selectKind} className={styles.tabs}>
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
              {(id === 'skill' || id === 'updates') && id === kind && (
                <SkillControls
                  selected={skills}
                  showOrigins={id === 'skill'}
                  canCheck={canCheckSkills && !action}
                  checkedAt={
                    canCheckSkills ? skillUpdates.checkedAt : undefined
                  }
                  checking={skillUpdates.checking}
                  failed={skillUpdates.failed}
                  incomplete={incompleteSkillCheck}
                  onSelect={setSkills}
                  onCheck={checkSkills}
                />
              )}
              {id === kind && (
                <CatalogueResults
                  entries={entries}
                  loading={loading}
                  checkingUpdates={
                    kind === 'updates' &&
                    skillUpdates.checking &&
                    !skillUpdates.checkedAt
                  }
                  refreshing={refreshing}
                  hasSnapshot={snapshot !== null}
                  filtered={filtered}
                  emptyMessage={updateEmpty}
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
        catalogue={catalogue}
        open={inspectorOpen}
        onClose={() => {
          setInspection((current) => current && { ...current, open: false });
        }}
        restoreFocus={restoreFocus}
        skillUpdate={inspectedUpdate}
        skillCheckedAt={skillUpdates.checkedAt}
        skillChecking={skillUpdates.checking}
        checkFailed={skillUpdates.failed}
        skillBusy={action !== null}
        skillError={skillError}
        skillOperations={
          inspected?.kind === 'skill' && snapshot ? (
            <SkillOperations
              key={inspected.id}
              entry={inspected}
              available={inspectedUpdate}
              projects={snapshot.projects}
              sources={snapshot.customSources}
              busy={action !== null}
              checking={skillUpdates.checking}
              copy={copySkill}
              update={updateInspectedSkill}
            />
          ) : null
        }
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
      <SkillAutoManager
        open={autoUpdatesOpen}
        onClose={() => {
          setAutoUpdatesOpen(false);
        }}
        restoreFocus={() => {
          autoUpdatesControl.current?.focus({ preventScroll: true });
        }}
      />
    </div>
  );
}

function updateEmptyMessage(
  canCheck: boolean,
  wasChecked: boolean,
  incomplete: boolean,
) {
  if (!canCheck) return 'Нет скиллов с версией для сверки.';
  if (incomplete) return 'Обновления пока не подтверждены.';
  if (!wasChecked) return 'Запустите проверку обновлений.';
  return 'Обновлений не найдено.';
}
