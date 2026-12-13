import { Database, LayoutGrid } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type {
  MarketBrowse,
  MarketItem,
} from '../../../../contracts/marketplace';
import { useText } from '../../../shared/i18n';
import {
  CatalogueFilterBar,
  CatalogueFilterMenu,
  CatalogueKindIcon,
  CatalogueToolbar,
} from '../../../shared/ui/catalogue';
import { Tabs, TabsContent } from '../../../shared/ui/shadcn';
import type { MarketOrder } from '../model/marketplacePopularity';
import {
  marketCategories,
  marketFilters,
  sourceOptions,
} from '../model/marketplaceView';
import { useMarketplaceBrowse } from '../model/useMarketplaceBrowse';
import { MarketCategoryIcon } from './MarketCategoryLabel';
import { MarketImportDialog } from './MarketImportDialog';
import { MarketInspector } from './MarketInspector';
import { MarketResults } from './MarketResults';
import styles from './MarketplacePage.module.css';

export function MarketplacePage({
  active,
  onLibrary,
}: Readonly<{ active: boolean; onLibrary: () => void }>) {
  const t = useText();
  const filters = marketFilters(t);
  const typeOptions = filters.map(({ id, label }) => ({
    id,
    label,
    icon:
      id === 'all' ? (
        <LayoutGrid aria-hidden="true" />
      ) : (
        <CatalogueKindIcon kind={id} />
      ),
  }));
  const categoryOptions = marketCategories(t).map(({ id, label }) => ({
    id,
    label,
    icon: <MarketCategoryIcon category={id} />,
  }));
  const [draft, setDraft] = useState('');
  const [order, setOrder] = useState<MarketOrder>('source');
  const [request, setRequest] = useState<MarketBrowse>({
    kind: 'all',
    category: 'all',
    source: 'all',
    query: '',
    cursor: null,
  });
  const { kind, category, source } = request;
  const [selection, setSelection] = useState<MarketItem | null>(null);
  const [installing, setInstalling] = useState(false);
  const inspectorHeading = useRef<HTMLHeadingElement>(null);
  const returnTrigger = useRef<HTMLButtonElement>(null);
  const search = useRef<HTMLInputElement>(null);
  const { result, loadingPage, moreError, more } =
    useMarketplaceBrowse(request);

  useEffect(() => {
    if (selection) inspectorHeading.current?.focus();
  }, [selection]);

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
    const filter = filters.find(({ id }) => id === value);
    if (!filter) return;
    const options = sourceOptions(filter.id, t);
    setRequest((current) => ({
      ...current,
      kind: filter.id,
      source: options.some(({ id }) => id === current.source)
        ? current.source
        : 'all',
      query: draft.trim(),
    }));
  }

  function selectItem(item: MarketItem, trigger: HTMLButtonElement) {
    returnTrigger.current = trigger;
    if (selection === item) {
      inspectorHeading.current?.focus();
      return;
    }
    setSelection(item);
  }

  function closeInspector() {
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
        label={t('Поиск в маркетплейсе', 'Search marketplace')}
        placeholder={t('Название пакета', 'Package name')}
        onChange={setDraft}
        onSubmit={searchCatalogue}
        maxLength={128}
        actions={
          <MarketImportDialog disabled={installing} onLibrary={onLibrary} />
        }
      />
      <main className={styles.body} aria-labelledby="marketplace-title">
        <h1 id="marketplace-title" className="sr-only">
          {t('Маркетплейс', 'Marketplace')}
        </h1>
        <Tabs value={kind} onValueChange={selectKind}>
          <CatalogueFilterBar
            label={t('Тип пакета', 'Package type')}
            options={typeOptions}
          >
            <CatalogueFilterMenu
              name={t('Категория', 'Category')}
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
            <CatalogueFilterMenu
              name={t('Источник', 'Source')}
              selected={source}
              options={sourceOptions(kind, t)}
              icon={<Database aria-hidden="true" />}
              onSelect={(next) => {
                setRequest((current) => ({
                  ...current,
                  source: next,
                  query: draft.trim(),
                }));
              }}
            />
          </CatalogueFilterBar>
          <TabsContent
            className={styles.layout}
            value={kind}
            data-inspecting={selection !== null}
          >
            <MarketResults
              result={result}
              request={request}
              order={order}
              onOrder={setOrder}
              onClawHub={(clawHub) => {
                setRequest((current) => ({
                  ...current,
                  clawHub,
                  query: draft.trim(),
                }));
              }}
              loadingPage={loadingPage}
              moreError={moreError}
              disabled={installing}
              selectedId={selection?.id}
              onMore={() => {
                void more();
              }}
              onRetry={() => {
                setRequest((current) => ({ ...current }));
              }}
              onSelect={selectItem}
            />
            {selection && (
              <MarketInspector
                active={active}
                selection={selection}
                working={installing}
                heading={inspectorHeading}
                onClose={closeInspector}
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
