import { Link2, Search } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { SubmitEvent } from 'react';
import type {
  MarketBrowse,
  MarketItem,
} from '../../../../contracts/marketplace';
import { Button, Input } from '../../../shared/ui/shadcn';
import { marketFilters } from '../model/marketplaceView';
import { useMarketplaceBrowse } from '../model/useMarketplaceBrowse';
import { MarketInspector } from './MarketInspector';
import type { MarketSelection } from './MarketInspector';
import { MarketResults } from './MarketResults';
import styles from './MarketplacePage.module.css';

export function MarketplacePage({
  active,
  onLibrary,
}: Readonly<{ active: boolean; onLibrary: () => void }>) {
  const [kind, setKind] = useState<MarketBrowse['kind']>('all');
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
    query,
    attempt,
  );

  useEffect(() => {
    if (inspectorOpen) inspectorHeading.current?.focus();
  }, [inspectorOpen, selection, byLink]);

  function searchCatalogue(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    setQuery(draft.trim());
    setAttempt((value) => value + 1);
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
    <main className={styles.page} aria-labelledby="marketplace-title">
      <div className={styles.heading}>
        <h1 id="marketplace-title">Маркетплейс</h1>
        <Button
          variant="outline"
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
      </div>
      <form className={styles.search} onSubmit={searchCatalogue}>
        <Input
          ref={search}
          type="search"
          aria-label="Поиск в маркетплейсе"
          placeholder="Название скилла, MCP-сервера или агента"
          maxLength={128}
          value={draft}
          onChange={(event) => {
            setDraft(event.currentTarget.value);
          }}
        />
        <Button type="submit">
          <Search aria-hidden="true" />
          Найти
        </Button>
      </form>
      <fieldset className={styles.filters}>
        <legend className="sr-only">Тип пакета</legend>
        {marketFilters.map(({ value, label }) => (
          <Button
            key={value}
            variant="outline"
            aria-pressed={kind === value}
            onClick={() => {
              setKind(value);
              setQuery(draft.trim());
            }}
          >
            {label}
          </Button>
        ))}
      </fieldset>
      <div className={styles.layout} data-inspecting={inspectorOpen}>
        <MarketResults
          result={result}
          kind={kind}
          query={query}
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
      </div>
    </main>
  );
}
