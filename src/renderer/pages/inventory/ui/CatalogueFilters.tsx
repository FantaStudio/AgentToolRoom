import { ArrowDownUp, CircleArrowUp, LayoutGrid, Puzzle } from 'lucide-react';
import type { RefObject } from 'react';
import { TabsList, TabsTrigger } from '../../../shared/ui/shadcn';
import {
  editorScopes,
  kindFilters,
  providerOptions,
  sortOptions,
} from '../model/catalogueView';
import type {
  CatalogueSort,
  EditorScope,
  KindFilter,
  ProviderScope,
} from '../model/catalogueView';
import { CatalogueMenu } from './CatalogueMenu';
import { EditorIcon, EntryKindIcon } from './EntryKindIcon';
import styles from './InventoryPage.module.css';
import { scopeLabels } from './labels';

const editorOptions = editorScopes.map((id) => ({
  id,
  label: scopeLabels[id],
}));

const providers = [
  { id: 'all', label: 'Все провайдеры' },
  ...providerOptions,
] as const;

function CatalogueTabIcon({ id }: Readonly<{ id: KindFilter }>) {
  if (id === 'all') return <LayoutGrid aria-hidden="true" />;
  if (id === 'updates') return <CircleArrowUp aria-hidden="true" />;
  return <EntryKindIcon kind={id} />;
}

type Props = Readonly<{
  scope: EditorScope;
  provider: ProviderScope;
  sort: CatalogueSort;
  editorControl: RefObject<HTMLButtonElement | null>;
  editorOpen: boolean;
  onEditorOpenChange: (open: boolean) => void;
  onScopeChange: (scope: EditorScope) => void;
  onProviderChange: (provider: ProviderScope) => void;
  onSortChange: (sort: CatalogueSort) => void;
}>;

export function CatalogueFilters({
  scope,
  provider,
  sort,
  editorControl,
  editorOpen,
  onEditorOpenChange,
  onScopeChange,
  onProviderChange,
  onSortChange,
}: Props) {
  return (
    <div className={styles.filters}>
      <TabsList className={styles.kindTabs} aria-label="Раздел каталога">
        {kindFilters.map(({ id, label }) => (
          <TabsTrigger key={id} value={id}>
            <CatalogueTabIcon id={id} />
            {label}
          </TabsTrigger>
        ))}
      </TabsList>
      <div className={styles.selectorGroup}>
        <CatalogueMenu
          name="Редактор"
          selected={scope}
          options={editorOptions}
          icon={<EditorIcon scope={scope} />}
          onSelect={onScopeChange}
          control={editorControl}
          open={editorOpen}
          onOpenChange={onEditorOpenChange}
        />
        <CatalogueMenu
          name="Провайдер"
          selected={provider}
          options={providers}
          icon={<Puzzle aria-hidden="true" />}
          onSelect={onProviderChange}
        />
        <CatalogueMenu
          name="Сортировка"
          selected={sort}
          options={sortOptions}
          icon={<ArrowDownUp aria-hidden="true" />}
          onSelect={onSortChange}
        />
      </div>
    </div>
  );
}
