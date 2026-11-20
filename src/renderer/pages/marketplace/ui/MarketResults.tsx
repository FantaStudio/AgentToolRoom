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

function resultFeedback(
  result: MarketBrowseResult | null,
  category: MarketBrowse['category'],
  hint: string | null,
) {
  if (!result) return null;
  if (result.state === 'rate-limited')
    return { error: true, message: 'Каталог ограничил число запросов.' };
  if (result.state === 'unavailable')
    return { error: true, message: 'Каталог временно недоступен.' };
  if (result.items.length) return null;
  const empty =
    result.cursor && category !== 'all'
      ? 'В загруженных страницах нет пакетов этой категории.'
      : 'По этим условиям ничего не найдено.';
  return { error: false, message: hint ?? empty };
}

function MarketPagination({
  loading,
  failed,
  onMore,
}: Readonly<{
  loading: boolean;
  failed: boolean;
  onMore: () => void;
}>) {
  return (
    <div className={styles.more}>
      {failed && (
        <p role="alert">Следующая страница недоступна. Попробуйте ещё раз.</p>
      )}
      <Button
        variant="outline"
        type="button"
        disabled={loading}
        onClick={onMore}
      >
        <ArrowDown aria-hidden="true" />
        {loading ? 'Загружаем…' : 'Показать ещё'}
      </Button>
    </div>
  );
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
  const hint = queryHint(kind, query);
  const feedback = resultFeedback(result, category, hint);
  const count =
    result && !feedback?.error && !hint ? marketCount(result) : null;

  return (
    <section aria-label="Результаты поиска" className={styles.results}>
      <CatalogueCount>{result ? count : 'Загружаем каталог…'}</CatalogueCount>
      {result?.state === 'partial' && (
        <div className={[styles.notice, styles.partial].join(' ')}>
          <output>Часть каталогов недоступна.</output>
          <Button variant="outline" type="button" size="sm" onClick={onRetry}>
            Повторить поиск
          </Button>
        </div>
      )}
      <CatalogueGallery
        busy={!result || loadingPage}
        placeholderCount={result ? 0 : 6}
      >
        {feedback && (
          <CatalogueEmpty error={feedback.error} message={feedback.message}>
            {feedback.error && (
              <Button variant="outline" type="button" onClick={onRetry}>
                Повторить поиск
              </Button>
            )}
          </CatalogueEmpty>
        )}
        {result?.items.map((item) => (
          <MarketplaceCard
            key={item.id}
            item={item}
            disabled={disabled}
            onSelect={onSelect}
          />
        ))}
        {result?.cursor && (
          <MarketPagination
            loading={loadingPage}
            failed={moreError}
            onMore={onMore}
          />
        )}
      </CatalogueGallery>
    </section>
  );
}
