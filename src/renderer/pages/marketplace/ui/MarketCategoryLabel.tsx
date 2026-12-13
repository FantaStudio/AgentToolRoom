import {
  BrainCircuit,
  CodeXml,
  Database,
  FileText,
  ListChecks,
  ListTodo,
  Palette,
  Tag,
  Tags,
  Workflow,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import type {
  MarketBrowse,
  MarketCategory,
} from '../../../../contracts/marketplace';
import { useText } from '../../../shared/i18n';
import { marketCategoryLabel } from '../model/marketplaceView';
import styles from './MarketplacePage.module.css';

const categoryIcons = {
  all: Tags,
  development: CodeXml,
  data: Database,
  design: Palette,
  testing: ListChecks,
  automation: Workflow,
  documentation: FileText,
  ai: BrainCircuit,
  productivity: ListTodo,
  uncategorized: Tag,
} satisfies Record<MarketBrowse['category'], LucideIcon>;

export function MarketCategoryIcon({
  category,
}: Readonly<{ category: MarketBrowse['category'] }>) {
  const Icon = categoryIcons[category];
  return (
    <Icon
      className={styles.categoryTone}
      data-category={category}
      aria-hidden="true"
    />
  );
}

export function MarketCategoryLabel({
  category,
}: Readonly<{ category: MarketCategory }>) {
  const t = useText();
  return (
    <span
      className={[styles.category, styles.categoryTone].join(' ')}
      data-category={category}
    >
      <MarketCategoryIcon category={category} />
      {marketCategoryLabel(category, t)}
    </span>
  );
}
