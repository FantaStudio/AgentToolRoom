import { ArrowDown, Download, SquareArrowOutUpRight } from 'lucide-react';
import type {
  MarketBrowse,
  MarketBrowseResult,
  MarketItem,
} from '../../../../contracts/marketplace';
import { Button } from '../../../shared/ui/shadcn';
import { marketSourceLabels } from '../model/marketplaceView';
import { MarketKindLabel } from './MarketKindLabel';
import styles from './MarketplacePage.module.css';

function MarketplaceRow({
  item,
  disabled,
  onSelect,
}: Readonly<{
  item: MarketItem;
  disabled: boolean;
  onSelect: (item: MarketItem, trigger: HTMLButtonElement) => void;
}>) {
  const installable = item.setup === 'ready';
  const ActionIcon = installable ? Download : SquareArrowOutUpRight;
  const action = installable ? 'Установить' : 'Подробнее о';
  return (
    <li className={styles.row}>
      <div>
        <div className={styles.itemMeta}>
          <MarketKindLabel kind={item.kind} />
          <span>{marketSourceLabels[item.source]}</span>
        </div>
        <h3>{item.name}</h3>
        <p>{item.description ?? item.origin}</p>
      </div>
      <Button
        variant="outline"
        disabled={disabled}
        aria-label={`${action} ${item.name} из ${item.origin}`}
        onClick={(event) => {
          onSelect(item, event.currentTarget);
        }}
      >
        <ActionIcon aria-hidden="true" />
        {installable ? 'Установить' : 'Подробнее'}
      </Button>
    </li>
  );
}

function emptyMessage(kind: MarketBrowse['kind'], query: string) {
  if (kind === 'skill' && query.length < 2)
    return 'Введите хотя бы два символа, чтобы найти скилл.';
  if (kind === 'mcp' && query && query.length < 3)
    return 'Введите хотя бы три символа, чтобы найти MCP-сервер.';
  return 'Ничего не найдено. Попробуйте другое название или ссылку на GitHub.';
}

type Props = Readonly<{
  result: MarketBrowseResult | null;
  kind: MarketBrowse['kind'];
  query: string;
  loadingPage: boolean;
  moreError: boolean;
  disabled: boolean;
  onMore: () => void;
  onRetry: () => void;
  onSelect: (item: MarketItem, trigger: HTMLButtonElement) => void;
}>;

export function MarketResults({
  result,
  kind,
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
  return (
    <section
      aria-label="Результаты поиска"
      className={styles.results}
      aria-busy={!result}
    >
      {!result && <output className={styles.empty}>Загружаем каталог…</output>}
      {failed && (
        <div className={styles.empty}>
          <p role="alert">
            {result.state === 'rate-limited'
              ? 'Каталог ограничил число запросов. Попробуйте позже.'
              : 'Каталог временно недоступен. Скилл или агент можно добавить по ссылке GitHub.'}
          </p>
          <Button variant="outline" onClick={onRetry}>
            Повторить поиск
          </Button>
        </div>
      )}
      {result?.state === 'partial' && (
        <output className={styles.notice}>
          Часть каталогов недоступна. Показаны полученные результаты.
        </output>
      )}
      {result &&
        !failed &&
        (result.items.length === 0 ? (
          <output className={styles.empty}>{emptyMessage(kind, query)}</output>
        ) : (
          <ul className={styles.rows}>
            {result.items.map((item) => (
              <MarketplaceRow
                key={item.id}
                item={item}
                disabled={disabled}
                onSelect={onSelect}
              />
            ))}
          </ul>
        ))}
      {result?.cursor && (
        <div className={styles.more}>
          {moreError && (
            <p role="alert">
              Следующая страница недоступна. Попробуйте ещё раз.
            </p>
          )}
          <Button variant="outline" onClick={onMore} disabled={loadingPage}>
            <ArrowDown aria-hidden="true" />
            {loadingPage ? 'Загружаем…' : 'Показать ещё'}
          </Button>
        </div>
      )}
    </section>
  );
}
