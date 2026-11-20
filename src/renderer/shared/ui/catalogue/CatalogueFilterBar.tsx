import type { ReactNode } from 'react';
import { TabsList, TabsTrigger } from '../shadcn';
import styles from './CatalogueFilters.module.css';

export function CatalogueFilterBar({
  label,
  options,
  children,
}: Readonly<{
  label: string;
  options: readonly { id: string; label: string; icon: ReactNode }[];
  children: ReactNode;
}>) {
  return (
    <div className={styles.filters}>
      <TabsList className={styles.kindTabs} aria-label={label}>
        {options.map(({ id, label: text, icon }) => (
          <TabsTrigger key={id} value={id}>
            {icon}
            {text}
          </TabsTrigger>
        ))}
      </TabsList>
      <div className={styles.selectorGroup}>{children}</div>
    </div>
  );
}
