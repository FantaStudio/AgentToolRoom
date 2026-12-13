import {
  ArrowDownWideNarrow,
  ChevronDown,
  SlidersHorizontal,
} from 'lucide-react';
import { useState } from 'react';
import type { SubmitEvent } from 'react';
import type { ClawHubBrowse } from '../../../../contracts/marketplace';
import { useLocale, useText } from '../../../shared/i18n';
import { CatalogueFilterMenu } from '../../../shared/ui/catalogue';
import {
  Button,
  Input,
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '../../../shared/ui/shadcn';
import { formatMarketCount } from '../model/marketplacePopularity';
import styles from './MarketplacePage.module.css';

export const defaultClawHubBrowse: ClawHubBrowse = { order: 'recommended' };

const metrics = [
  { id: 'minDownloads', title: ['Скачивания от', 'Downloads from'] },
  { id: 'minStars', title: ['Звёзды от', 'Stars from'] },
] as const;

export function ClawHubRankFeedback({
  filters,
  query,
}: Readonly<{ filters: ClawHubBrowse; query: string }>) {
  const t = useText();
  const locale = useLocale();
  const minima = metrics
    .flatMap(({ id, title: [russian, english] }) => {
      const value = filters[id];
      return value === undefined
        ? []
        : [`${t(russian, english)} ${formatMarketCount(value, locale)}`];
    })
    .join(', ');
  const rankedSearch =
    query.length >= 2 && (minima !== '' || filters.order !== 'recommended');
  if (!rankedSearch && !minima) return null;
  return (
    <output className={styles.sortFeedback}>
      {rankedSearch && (
        <span>
          {t(
            'По результатам поиска ClawHub',
            'Based on ClawHub search results',
          )}
        </span>
      )}
      {minima && <span>{minima}</span>}
    </output>
  );
}

function readMinimum(form: FormData, id: string) {
  const value = form.get(id);
  return typeof value === 'string' && value !== '' ? Number(value) : undefined;
}

export function ClawHubResultsControls({
  filters,
  onChange,
}: Readonly<{
  filters: ClawHubBrowse;
  onChange: (filters: ClawHubBrowse) => void;
}>) {
  const t = useText();
  const [open, setOpen] = useState(false);
  const orders = [
    { id: 'recommended', label: t('Как в каталоге', 'Catalogue order') },
    { id: 'downloads', label: t('По скачиваниям', 'By downloads') },
    { id: 'stars', label: t('По звёздам ClawHub', 'By ClawHub stars') },
  ] as const;

  function apply(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    onChange({
      order: filters.order,
      minDownloads: readMinimum(form, 'minDownloads'),
      minStars: readMinimum(form, 'minStars'),
    });
    setOpen(false);
  }

  return (
    <div className={styles.resultControls}>
      <CatalogueFilterMenu
        name={t('Сортировка ClawHub', 'ClawHub sort order')}
        selected={filters.order}
        options={orders}
        icon={<ArrowDownWideNarrow aria-hidden="true" />}
        onSelect={(order) => {
          onChange({ ...filters, order });
        }}
      />
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <Button
            type="button"
            variant="outline"
            className={styles.minimumTrigger}
          >
            <SlidersHorizontal aria-hidden="true" />
            {t('Пороги', 'Minimums')}
            <ChevronDown aria-hidden="true" />
          </Button>
        </PopoverTrigger>
        <PopoverContent
          align="end"
          aria-label={t('Пороги популярности', 'Popularity minimums')}
          className={styles.minimumPanel}
        >
          <form onSubmit={apply}>
            {metrics.map(({ id, title: [russian, english] }) => (
              <label key={id}>
                <span>{t(russian, english)}</span>
                <Input
                  name={id}
                  type="number"
                  min={0}
                  max={Number.MAX_SAFE_INTEGER}
                  step={1}
                  defaultValue={filters[id]}
                />
              </label>
            ))}
            <div className={styles.panelActions}>
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  onChange({ order: filters.order });
                  setOpen(false);
                }}
              >
                {t('Сбросить', 'Reset')}
              </Button>
              <Button type="submit">{t('Применить', 'Apply')}</Button>
            </div>
          </form>
        </PopoverContent>
      </Popover>
    </div>
  );
}
