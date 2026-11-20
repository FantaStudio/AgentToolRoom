import { Download, PackageCheck, Star } from 'lucide-react';
import type { MarketMeasure } from '../../../../contracts/marketplace';
import { marketMeasureText } from '../model/marketplacePopularity';
import styles from './MarketplacePage.module.css';

const icons = {
  installs: PackageCheck,
  downloads: Download,
  stars: Star,
  'repository-stars': Star,
};

export function MarketMeasures({
  measures,
}: Readonly<{ measures: readonly MarketMeasure[] }>) {
  return (
    <ul className={styles.measures} aria-label="Популярность">
      {measures.map((measure) => {
        const Icon = icons[measure.kind];
        return (
          <li key={measure.kind} data-measure={measure.kind}>
            <Icon aria-hidden="true" />
            <span aria-hidden="true">{marketMeasureText(measure)}</span>
            <span className="sr-only">{marketMeasureText(measure, true)}</span>
          </li>
        );
      })}
    </ul>
  );
}
