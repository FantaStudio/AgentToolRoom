import {
  ArrowDown,
  ArrowDownWideNarrow,
  Download,
  SquareArrowOutUpRight,
} from 'lucide-react';
import type { MouseEvent } from 'react';
import type {
  ClawHubBrowse,
  MarketBrowse,
  MarketBrowseResult,
  MarketItem,
} from '../../../../contracts/marketplace';
import {
  CatalogueCard,
  CatalogueCount,
  CatalogueEmpty,
  CatalogueFilterMenu,
  CatalogueGallery,
} from '../../../shared/ui/catalogue';
import { Button } from '../../../shared/ui/shadcn';
import {
  marketOrders,
  popularListings,
  supportsPopularity,
} from '../model/marketplacePopularity';
import type { MarketOrder } from '../model/marketplacePopularity';
import {
  describeSourceFailures,
  marketCount,
  marketSourceLabels,
} from '../model/marketplaceView';
import {
  ClawHubResultsControls,
  ClawHubRankFeedback,
  defaultClawHubBrowse,
} from './ClawHubResultsControls';
import { MarketCategoryLabel } from './MarketCategoryLabel';
import { MarketDescription, unavailableDescription } from './MarketDescription';
import { MarketMeasures } from './MarketMeasures';
import styles from './MarketplacePage.module.css';

type SelectItem = (item: MarketItem, trigger: HTMLButtonElement) => void;

function MarketplaceCard({
  item,
  disabled,
  expanded,
  onSelect,
}: Readonly<{
  item: MarketItem;
  disabled: boolean;
  expanded: boolean;
  onSelect: SelectItem;
}>) {
  const installable = item.setup === 'ready';
  const ActionIcon = installable ? Download : SquareArrowOutUpRight;
  const action = installable ? 'Установить' : 'Подробнее о';

  function openDetails(event: MouseEvent<HTMLButtonElement>) {
    onSelect(item, event.currentTarget);
  }

  return (
    <CatalogueCard
      kind={item.kind}
      aside={<MarketCategoryLabel category={item.category} />}
      title={
        <button
          type="button"
          aria-label={`${item.name}, ${item.origin}`}
          aria-expanded={expanded}
          disabled={disabled}
          onClick={openDetails}
        >
          {item.name}
        </button>
      }
      description={
        item.loadDescription && !item.description ? (
          <MarketDescription id={item.id} />
        ) : (
          (item.description ?? unavailableDescription)
        )
      }
      details={
        item.measures?.length ? (
          <MarketMeasures measures={item.measures} />
        ) : undefined
      }
      footer={
        <>
          <div className={styles.publisher}>
            <span>{marketSourceLabels[item.source]}</span>
            <small>{item.origin}</small>
          </div>
          <Button
            variant="outline"
            size="sm"
            disabled={disabled}
            aria-label={`${action} ${item.name} из ${item.origin}`}
            onClick={openDetails}
          >
            <ActionIcon aria-hidden="true" />
            {installable ? 'Установить' : 'Подробнее'}
          </Button>
        </>
      }
    />
  );
}

function queryHint({ kind, query, source }: MarketBrowse) {
  if (
    query.length === 1 &&
    (source === 'skills' || source === 'skillsmp' || source === 'clawhub')
  )
    return 'Введите хотя бы два символа, чтобы найти скилл.';
  if (kind === 'mcp' && query && query.length < 3)
    return 'Введите хотя бы три символа, чтобы найти MCP-сервер.';
  return null;
}

function resultFeedback(
  result: MarketBrowseResult | null,
  request: MarketBrowse,
  hint: string | null,
) {
  if (!result) return null;
  if (result.state === 'rate-limited')
    return { error: true, message: 'Каталог ограничил число запросов.' };
  if (result.state === 'unavailable')
    return { error: true, message: 'Каталог временно недоступен.' };
  if (result.items.length) return null;
  let empty = 'По этим условиям ничего не найдено.';
  if (result.cursor)
    empty =
      request.source === 'clawhub' || request.category === 'all'
        ? 'В просмотренных страницах пока нет совпадений.'
        : 'В загруженных страницах нет пакетов этой категории.';
  return { error: false, message: hint ?? empty };
}

function MarketPagination({
  loading,
  failed,
  onMore,
  onRetry,
}: Readonly<{
  loading: boolean;
  failed: MarketBrowseResult['failures'] | null;
  onMore: () => void;
  onRetry: () => void;
}>) {
  const restart = failed?.length === 0;
  const actionLabel = restart ? 'Обновить результаты' : 'Показать ещё';
  return (
    <div className={styles.more}>
      {failed && (
        <p role="alert">
          {restart
            ? 'Обновите результаты, чтобы продолжить.'
            : `Следующая страница недоступна. ${describeSourceFailures(failed)}`}
        </p>
      )}
      <Button
        variant="outline"
        type="button"
        disabled={loading}
        onClick={restart ? onRetry : onMore}
      >
        <ArrowDown aria-hidden="true" />
        {loading ? 'Загружаем…' : actionLabel}
      </Button>
    </div>
  );
}

type Props = Readonly<{
  result: MarketBrowseResult | null;
  request: MarketBrowse;
  order: MarketOrder;
  onOrder: (order: MarketOrder) => void;
  onClawHub: (filters: ClawHubBrowse) => void;
  loadingPage: boolean;
  moreError: MarketBrowseResult['failures'] | null;
  disabled: boolean;
  selectedId: string | undefined;
  onMore: () => void;
  onRetry: () => void;
  onSelect: SelectItem;
}>;

function MarketResultSummary({
  result,
  request,
  canSort,
  sortFeedback,
  hideCount,
  order,
  onOrder,
  onClawHub,
  onRetry,
}: Pick<
  Props,
  'result' | 'request' | 'order' | 'onOrder' | 'onClawHub' | 'onRetry'
> &
  Readonly<{
    canSort: boolean;
    hideCount: boolean;
    sortFeedback: string | undefined;
  }>) {
  const preview = request.kind === 'all' && request.source === 'all';
  const count = result && !hideCount ? marketCount(result, preview) : null;
  const clawHub =
    request.source === 'clawhub'
      ? (request.clawHub ?? defaultClawHubBrowse)
      : null;

  return (
    <>
      <div className={styles.resultHeader} data-sortable={canSort}>
        <div>
          <CatalogueCount>
            {result ? count : 'Загружаем каталог…'}
          </CatalogueCount>
          {sortFeedback && (
            <output className={styles.sortFeedback}>{sortFeedback}</output>
          )}
          {clawHub && (
            <ClawHubRankFeedback filters={clawHub} query={request.query} />
          )}
        </div>
        {clawHub && (
          <ClawHubResultsControls filters={clawHub} onChange={onClawHub} />
        )}
        {canSort && !clawHub && (
          <CatalogueFilterMenu
            name="Сортировка загруженных"
            selected={order}
            options={marketOrders}
            icon={<ArrowDownWideNarrow aria-hidden="true" />}
            onSelect={onOrder}
          />
        )}
      </div>
      {result?.state === 'partial' && (
        <div className={[styles.notice, styles.partial].join(' ')}>
          <output>
            <span>Часть каталогов недоступна.</span>
            <small>{describeSourceFailures(result.failures)}</small>
          </output>
          <Button variant="outline" type="button" size="sm" onClick={onRetry}>
            Повторить поиск
          </Button>
        </div>
      )}
    </>
  );
}

export function MarketResults({
  result,
  request,
  order,
  onOrder,
  onClawHub,
  loadingPage,
  moreError,
  disabled,
  selectedId,
  onMore,
  onRetry,
  onSelect,
}: Props) {
  const hint = queryHint(request);
  const feedback = resultFeedback(result, request, hint);
  const items = result?.items ?? [];
  const canSort = supportsPopularity(request);
  const popularity =
    canSort &&
    request.source !== 'clawhub' &&
    order === 'popular' &&
    items.length
      ? popularListings(items)
      : null;
  const displayed = popularity?.items ?? items;

  return (
    <section aria-label="Результаты поиска" className={styles.results}>
      <MarketResultSummary
        result={result}
        request={request}
        canSort={canSort}
        sortFeedback={popularity?.feedback}
        hideCount={Boolean(feedback?.error || hint)}
        order={order}
        onOrder={onOrder}
        onClawHub={onClawHub}
        onRetry={onRetry}
      />
      <CatalogueGallery
        busy={!result || loadingPage}
        placeholderCount={result ? 0 : 6}
      >
        {feedback && (
          <CatalogueEmpty error={feedback.error} message={feedback.message}>
            {feedback.error && (
              <>
                {!!result?.failures.length && (
                  <p>{describeSourceFailures(result.failures)}</p>
                )}
                <Button variant="outline" type="button" onClick={onRetry}>
                  Повторить поиск
                </Button>
              </>
            )}
          </CatalogueEmpty>
        )}
        {displayed.map((item) => (
          <MarketplaceCard
            key={item.id}
            item={item}
            disabled={disabled}
            expanded={item.id === selectedId}
            onSelect={onSelect}
          />
        ))}
        {result?.cursor && (
          <MarketPagination
            loading={loadingPage}
            failed={moreError}
            onMore={onMore}
            onRetry={onRetry}
          />
        )}
      </CatalogueGallery>
    </section>
  );
}
