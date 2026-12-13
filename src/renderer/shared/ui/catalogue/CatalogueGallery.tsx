import { Bot, FileCode, FileSearch, Package, Plug } from 'lucide-react';
import type { ReactNode } from 'react';
import type { EntryKind } from '../../../../contracts/catalogue';
import { getText, useText } from '../../i18n';
import type { Text } from '../../i18n';
import { Badge, Card, CardContent, Skeleton } from '../shadcn';
import styles from './CatalogueGallery.module.css';

type Kind = EntryKind | 'plugin';
const treatments = {
  skill: { Icon: FileCode, label: ['Скилл', 'Skill'] },
  mcp: { Icon: Plug, label: ['MCP', 'MCP'] },
  agent: { Icon: Bot, label: ['Агент', 'Agent'] },
  plugin: { Icon: Package, label: ['Плагин', 'Plugin'] },
} as const;
const placeholders = ['one', 'two', 'three', 'four', 'five', 'six'];

export function catalogueKindLabel(kind: Kind, text: Text = getText('ru')) {
  return text(treatments[kind].label[0], treatments[kind].label[1]);
}

export function CatalogueKindIcon({ kind }: Readonly<{ kind: Kind }>) {
  const { Icon } = treatments[kind];
  return <Icon aria-hidden="true" />;
}

export function CatalogueKindBadge({ kind }: Readonly<{ kind: Kind }>) {
  const text = useText();
  return (
    <Badge variant="secondary" className={styles.kindLabel} data-kind={kind}>
      <CatalogueKindIcon kind={kind} />
      {catalogueKindLabel(kind, text)}
    </Badge>
  );
}

export function CatalogueCard({
  kind,
  aside,
  title,
  description,
  details,
  footer,
}: Readonly<{
  kind: Kind;
  aside: ReactNode;
  title: ReactNode;
  description: ReactNode;
  details?: ReactNode;
  footer: ReactNode;
}>) {
  return (
    <Card className={styles.card} data-kind={kind}>
      <CardContent className={styles.cardContent}>
        <div className={styles.cardTop}>
          <CatalogueKindBadge kind={kind} />
          {aside}
        </div>
        <h2 className={styles.cardTitle}>{title}</h2>
        <p className={styles.cardDescription}>{description}</p>
        {details}
      </CardContent>
      <div className={styles.cardFoot}>{footer}</div>
    </Card>
  );
}

export function CatalogueGallery({
  busy,
  placeholderCount = 0,
  children,
}: Readonly<{
  busy: boolean;
  placeholderCount?: number;
  children: ReactNode;
}>) {
  return (
    <div className={styles.cards} aria-busy={busy}>
      {placeholders.slice(0, placeholderCount).map((id) => (
        <Skeleton key={id} className={styles.placeholder} aria-hidden="true" />
      ))}
      {children}
    </div>
  );
}

export function CatalogueCount({
  children,
}: Readonly<{ children: ReactNode }>) {
  return <output className={styles.count}>{children}</output>;
}

export function CatalogueEmpty({
  message,
  children,
  error = false,
}: Readonly<{ message: string; children?: ReactNode; error?: boolean }>) {
  return (
    <div className={styles.empty}>
      <FileSearch aria-hidden="true" />
      <p role={error ? 'alert' : undefined}>{message}</p>
      {children}
    </div>
  );
}
