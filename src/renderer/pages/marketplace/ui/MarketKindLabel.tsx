import { Bot, Cable, Package, WandSparkles } from 'lucide-react';
import type { MarketKind } from '../../../../contracts/marketplace';
import styles from './MarketplacePage.module.css';

const treatments = {
  skill: { Icon: WandSparkles, label: 'Скилл' },
  mcp: { Icon: Cable, label: 'MCP' },
  agent: { Icon: Bot, label: 'Агент' },
  plugin: { Icon: Package, label: 'Плагин' },
} as const;

export function MarketKindLabel({ kind }: Readonly<{ kind: MarketKind }>) {
  const { Icon, label } = treatments[kind];
  return (
    <span className={styles.kind} data-kind={kind}>
      <Icon aria-hidden="true" />
      {label}
    </span>
  );
}
