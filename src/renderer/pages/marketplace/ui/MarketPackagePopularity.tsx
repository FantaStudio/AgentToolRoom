import { useEffect, useState } from 'react';
import type {
  MarketItem,
  MarketPopularity,
} from '../../../../contracts/marketplace';
import { readMarketplacePopularity } from '../../../shared/api';
import { useLocale, useText } from '../../../shared/i18n';
import {
  formatMarketCount,
  marketMeasureText,
} from '../model/marketplacePopularity';
import { MarketMeasures } from './MarketMeasures';
import styles from './MarketplacePage.module.css';

function WeeklyInstalls({ values }: Readonly<{ values: readonly number[] }>) {
  const locale = useLocale();
  const t = useText();
  const latest = values.at(-1) ?? 0;
  const scale = Math.max(1, ...values);
  const samples = values.map((count, position) => ({
    count,
    weeksAgo: values.length - position - 1,
  }));
  const sequence = values
    .map((count) => formatMarketCount(count, locale))
    .join(', ');

  return (
    <figure className={styles.weeklyInstalls}>
      <figcaption>
        {t('За последнюю неделю', 'In the last week')}{' '}
        <strong>
          {marketMeasureText({ kind: 'installs', value: latest }, true, locale)}
        </strong>
      </figcaption>
      <div
        className={styles.weeklyChart}
        role="img"
        aria-label={t(
          `Установки по неделям от ранней к последней. ${sequence}.`,
          `Weekly installs, earliest to latest. ${sequence}.`,
        )}
      >
        {samples.map(({ count, weeksAgo }) => (
          <span
            key={weeksAgo}
            style={{ blockSize: `${String((count / scale) * 100)}%` }}
          />
        ))}
      </div>
    </figure>
  );
}

export function MarketPackagePopularity({
  item,
  active,
}: Readonly<{
  item: MarketItem;
  active: boolean;
}>) {
  const t = useText();
  const [extra, setExtra] = useState<MarketPopularity | null>(null);
  const { id, source } = item;

  useEffect(() => {
    if (!active || source !== 'skills') return;
    let current = true;
    void readMarketplacePopularity(id)
      .catch(() => null)
      .then((result) => {
        if (current) setExtra(result);
      });
    return () => {
      current = false;
    };
  }, [id, source, active]);

  const measures = [...(item.measures ?? [])];
  if (
    extra?.installs !== undefined &&
    !measures.some(({ kind }) => kind === 'installs')
  )
    measures.push({ kind: 'installs', value: extra.installs });
  if (
    extra?.repositoryStars !== undefined &&
    !measures.some(({ kind }) => kind === 'repository-stars')
  )
    measures.push({ kind: 'repository-stars', value: extra.repositoryStars });

  if (!measures.length && !extra?.weeklyInstalls) return null;
  return (
    <section
      className={styles.packagePopularity}
      aria-label={t('Популярность в каталоге', 'Catalogue popularity')}
    >
      {measures.length > 0 && <MarketMeasures measures={measures} exact />}
      {extra?.weeklyInstalls && (
        <WeeklyInstalls values={extra.weeklyInstalls} />
      )}
    </section>
  );
}
