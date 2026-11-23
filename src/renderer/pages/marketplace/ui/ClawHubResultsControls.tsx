import {
  ArrowDownWideNarrow,
  ChevronDown,
  SlidersHorizontal,
} from 'lucide-react';
import { useState } from 'react';
import type { SubmitEvent } from 'react';
import type { ClawHubBrowse } from '../../../../contracts/marketplace';
import { CatalogueFilterMenu } from '../../../shared/ui/catalogue';
import {
  Button,
  Input,
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '../../../shared/ui/shadcn';
import styles from './MarketplacePage.module.css';

export const defaultClawHubBrowse: ClawHubBrowse = { order: 'recommended' };

const orders = [
  { id: 'recommended', label: 'Как в каталоге' },
  { id: 'downloads', label: 'По скачиваниям' },
  { id: 'stars', label: 'По звёздам ClawHub' },
] as const;
const metrics = [
  { id: 'minDownloads', title: 'Скачивания от' },
  { id: 'minStars', title: 'Звёзды от' },
] as const;
const format = new Intl.NumberFormat('ru-RU');

export function ClawHubRankFeedback({
  filters,
  query,
}: Readonly<{ filters: ClawHubBrowse; query: string }>) {
  const minima = metrics
    .flatMap(({ id, title }) => {
      const value = filters[id];
      return value === undefined ? [] : [`${title} ${format.format(value)}`];
    })
    .join(', ');
  const rankedSearch =
    query.length >= 2 && (minima !== '' || filters.order !== 'recommended');
  if (!rankedSearch && !minima) return null;
  return (
    <output className={styles.sortFeedback}>
      {rankedSearch && <span>По результатам поиска ClawHub</span>}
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
  const [open, setOpen] = useState(false);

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
        name="Сортировка ClawHub"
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
            Пороги
            <ChevronDown aria-hidden="true" />
          </Button>
        </PopoverTrigger>
        <PopoverContent
          align="end"
          aria-label="Пороги популярности"
          className={styles.minimumPanel}
        >
          <form onSubmit={apply}>
            {metrics.map(({ id, title }) => (
              <label key={id}>
                <span>{title}</span>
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
                Сбросить
              </Button>
              <Button type="submit">Применить</Button>
            </div>
          </form>
        </PopoverContent>
      </Popover>
    </div>
  );
}
