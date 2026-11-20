import { LayoutGrid, Link2 } from 'lucide-react';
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
import { MarketCategoryIcon } from './MarketCategoryLabel';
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
const categoryOptions = marketCategories.map(({ id, label }) => ({
  id,
  label,
  icon: <MarketCategoryIcon category={id} />,
}));

export function MarketplacePage({
  active,
  onLibrary,
}: Readonly<{ active: boolean; onLibrary: () => void }>) {
  const [draft, setDraft] = useState('');
  const [request, setRequest] = useState<MarketBrowse>({
    kind: 'all',
    category: 'all',
    query: '',
    cursor: null,
  });
  const { kind, category, query } = request;
  const [selection, setSelection] = useState<MarketSelection | null>(null);
  const [byLink, setByLink] = useState(false);
  const [installing, setInstalling] = useState(false);
  const inspectorHeading = useRef<HTMLHeadingElement>(null);
  const returnTrigger = useRef<HTMLButtonElement>(null);
  const search = useRef<HTMLInputElement>(null);
  const inspectorOpen = byLink || selection !== null;
  const { result, loadingPage, moreError, more } =
    useMarketplaceBrowse(request);

  useEffect(() => {
    if (inspectorOpen) inspectorHeading.current?.focus();
  }, [inspectorOpen, selection, byLink]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      const query = draft.trim();
      setRequest((current) =>
        current.query === query ? current : { ...current, query },
      );
    }, 300);
    return () => {
      window.clearTimeout(timer);
    };
  }, [draft]);

  function searchCatalogue() {
    setRequest((current) => ({ ...current, query: draft.trim() }));
  }

  function selectKind(value: string) {
    const filter = marketFilters.find(({ id }) => id === value);
    if (filter)
      setRequest((current) => ({
        ...current,
        kind: filter.id,
        query: draft.trim(),
      }));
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
        placeholder="Название пакета"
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
              options={categoryOptions}
              icon={<MarketCategoryIcon category={category} />}
              onSelect={(next) => {
                setRequest((current) => ({
                  ...current,
                  category: next,
                  query: draft.trim(),
                }));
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
                setRequest((current) => ({ ...current }));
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
