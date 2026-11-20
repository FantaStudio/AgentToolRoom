import { ArrowDown, Download, SquareArrowOutUpRight } from 'lucide-react';
import type {
  MarketBrowse,
  MarketBrowseResult,
  MarketItem,
} from '../../../../contracts/marketplace';
import {
  CatalogueCard,
  CatalogueCount,
  CatalogueEmpty,
  CatalogueGallery,
} from '../../../shared/ui/catalogue';
import { Button } from '../../../shared/ui/shadcn';
import { marketCategoryLabel, marketCount } from '../model/marketplaceView';
import styles from './MarketplacePage.module.css';

type SelectItem = (item: MarketItem, trigger: HTMLButtonElement) => void;

function MarketplaceCard({
  item,
  disabled,
  onSelect,
}: Readonly<{
  item: MarketItem;
  disabled: boolean;
  onSelect: SelectItem;
}>) {
  const installable = item.setup === 'ready';
  const ActionIcon = installable ? Download : SquareArrowOutUpRight;
  const action = installable ? 'Установить' : 'Подробнее о';
  return (
    <CatalogueCard
      kind={item.kind}
      aside={
        <span className={styles.category}>
          {marketCategoryLabel(item.category)}
        </span>
      }
      title={item.name}
      description={item.description ?? 'Описание не указано'}
      footer={
        <>
          <span className={styles.publisher}>{item.origin}</span>
          <Button
            variant="outline"
            size="sm"
            disabled={disabled}
            aria-label={`${action} ${item.name} из ${item.origin}`}
            onClick={(event) => {
              onSelect(item, event.currentTarget);
            }}
          >
            <ActionIcon aria-hidden="true" />
            {installable ? 'Установить' : 'Подробнее'}
          </Button>
        </>
      }
    />
  );
}

function queryHint(kind: MarketBrowse['kind'], query: string) {
  if (kind === 'skill' && query.length === 1)
    return 'Введите хотя бы два символа, чтобы найти скилл.';
  if (kind === 'mcp' && query && query.length < 3)
    return 'Введите хотя бы три символа, чтобы найти MCP-сервер.';
  return null;
}

type Props = Readonly<{
  result: MarketBrowseResult | null;
  kind: MarketBrowse['kind'];
  category: MarketBrowse['category'];
  query: string;
  loadingPage: boolean;
  moreError: boolean;
  disabled: boolean;
  onMore: () => void;
  onRetry: () => void;
  onSelect: SelectItem;
}>;

export function MarketResults({
  result,
  kind,
  category,
  query,
  loadingPage,
  moreError,
  disabled,
  onMore,
  onRetry,
  onSelect,
}: Props) {
  const failed =
    result?.state === 'unavailable' || result?.state === 'rate-limited';
  const hint = queryHint(kind, query);
  const count = result && !failed && !hint ? marketCount(result) : undefined;
  const empty = result?.items.length === 0 && !failed;
  const nextPage = !!result?.cursor;
  const emptyMessage =
    nextPage && category !== 'all'
      ? 'В загруженных страницах нет пакетов этой категории.'
      : 'По этим условиям ничего не найдено.';
  const pagination = nextPage && (
    <div className={styles.more}>
      {moreError && (
        <p role="alert">Следующая страница недоступна. Попробуйте ещё раз.</p>
      )}
      <Button
        variant="outline"
        type="button"
        onClick={onMore}
        disabled={loadingPage}
      >
        <ArrowDown aria-hidden="true" />
        {loadingPage ? 'Загружаем…' : 'Показать ещё'}
      </Button>
    </div>
  );

  return (
    <section aria-label="Результаты поиска" className={styles.results}>
      <CatalogueCount>{result ? count : 'Загружаем каталог…'}</CatalogueCount>
      {result?.state === 'partial' && (
        <p className={styles.notice} role="status">
          Часть каталогов недоступна.
        </p>
      )}
      <CatalogueGallery
        busy={!result || loadingPage}
        placeholderCount={result ? 0 : 6}
      >
        {failed && (
          <CatalogueEmpty
            error
            message={
              result.state === 'rate-limited'
                ? 'Каталог ограничил число запросов.'
                : 'Каталог временно недоступен.'
            }
          >
            <Button variant="outline" type="button" onClick={onRetry}>
              Повторить поиск
            </Button>
          </CatalogueEmpty>
        )}
        {empty && <CatalogueEmpty message={hint ?? emptyMessage} />}
        {result?.items.map((item) => (
          <MarketplaceCard
            key={item.id}
            item={item}
            disabled={disabled}
            onSelect={onSelect}
          />
        ))}
        {pagination}
      </CatalogueGallery>
    </section>
  );
}
