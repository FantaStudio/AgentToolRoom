import { LayoutGrid, Link2, Tags } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type {
  MarketBrowse,
  MarketItem,
} from '../../../../contracts/marketplace';
import {
  CatalogueFilterBar,
  CatalogueFilterMenu,
  CatalogueKindIcon,
  CatalogueToolbar,
} from '../../../shared/ui/catalogue';
import { Button, Tabs, TabsContent } from '../../../shared/ui/shadcn';
import { marketCategories, marketFilters } from '../model/marketplaceView';
import { useMarketplaceBrowse } from '../model/useMarketplaceBrowse';
import { MarketInspector } from './MarketInspector';
import type { MarketSelection } from './MarketInspector';
import { MarketResults } from './MarketResults';
import styles from './MarketplacePage.module.css';

const typeOptions = marketFilters.map(({ id, label }) => ({
  id,
  label,
  icon:
    id === 'all' ? (
      <LayoutGrid aria-hidden="true" />
    ) : (
      <CatalogueKindIcon kind={id} />
    ),
}));

export function MarketplacePage({
  active,
  onLibrary,
}: Readonly<{ active: boolean; onLibrary: () => void }>) {
  const [kind, setKind] = useState<MarketBrowse['kind']>('all');
  const [category, setCategory] = useState<MarketBrowse['category']>('all');
  const [draft, setDraft] = useState('');
  const [query, setQuery] = useState('');
  const [attempt, setAttempt] = useState(0);
  const [selection, setSelection] = useState<MarketSelection | null>(null);
  const [byLink, setByLink] = useState(false);
  const [installing, setInstalling] = useState(false);
  const inspectorHeading = useRef<HTMLHeadingElement>(null);
  const returnTrigger = useRef<HTMLButtonElement>(null);
  const search = useRef<HTMLInputElement>(null);
  const inspectorOpen = byLink || selection !== null;
  const { result, loadingPage, moreError, more } = useMarketplaceBrowse(
    kind,
    category,
    query,
    attempt,
  );

  useEffect(() => {
    if (inspectorOpen) inspectorHeading.current?.focus();
  }, [inspectorOpen, selection, byLink]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setQuery(draft.trim());
    }, 300);
    return () => {
      window.clearTimeout(timer);
    };
  }, [draft]);

  function searchCatalogue() {
    const next = draft.trim();
    if (next === query) setAttempt((value) => value + 1);
    setQuery(next);
  }

  function selectKind(value: string) {
    const filter = marketFilters.find(({ id }) => id === value);
    if (filter) setKind(filter.id);
    setQuery(draft.trim());
  }

  function selectItem(item: MarketItem, trigger: HTMLButtonElement) {
    returnTrigger.current = trigger;
    setByLink(false);
    setSelection({ reference: { type: 'id', id: item.id } });
  }

  function closeInspector() {
    setByLink(false);
    setSelection(null);
    if (returnTrigger.current?.isConnected) returnTrigger.current.focus();
    else search.current?.focus();
  }

  return (
    <div className={styles.page}>
      <CatalogueToolbar
        active={active}
        value={draft}
        search={search}
        label="Поиск в маркетплейсе"
        placeholder="Имя, назначение или репозиторий"
        onChange={setDraft}
        onSubmit={searchCatalogue}
        maxLength={128}
        actions={
          <Button
            type="button"
            size="lg"
            disabled={installing}
            onClick={(event) => {
              returnTrigger.current = event.currentTarget;
              setSelection(null);
              setByLink(true);
            }}
          >
            <Link2 aria-hidden="true" />
            Добавить по ссылке
          </Button>
        }
      />
      <main className={styles.body} aria-labelledby="marketplace-title">
        <h1 id="marketplace-title" className="sr-only">
          Маркетплейс
        </h1>
        <Tabs value={kind} onValueChange={selectKind}>
          <CatalogueFilterBar label="Тип пакета" options={typeOptions}>
            <CatalogueFilterMenu
              name="Категория"
              selected={category}
              options={marketCategories}
              icon={<Tags aria-hidden="true" />}
              onSelect={(next) => {
                setCategory(next);
                setQuery(draft.trim());
              }}
            />
          </CatalogueFilterBar>
          <TabsContent
            className={styles.layout}
            value={kind}
            data-inspecting={inspectorOpen}
          >
            <MarketResults
              result={result}
              kind={kind}
              query={query}
              category={category}
              loadingPage={loadingPage}
              moreError={moreError}
              disabled={installing}
              onMore={() => {
                void more();
              }}
              onRetry={() => {
                setAttempt((value) => value + 1);
              }}
              onSelect={selectItem}
            />
            {inspectorOpen && (
              <MarketInspector
                active={active}
                selection={selection}
                byLink={byLink}
                working={installing}
                heading={inspectorHeading}
                onClose={closeInspector}
                onResolve={setSelection}
                onWorking={setInstalling}
                onLibrary={onLibrary}
              />
            )}
          </TabsContent>
        </Tabs>
      </main>
    </div>
  );
}
