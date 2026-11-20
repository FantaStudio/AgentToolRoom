import { ArrowDownUp, CircleArrowUp, LayoutGrid, Puzzle } from 'lucide-react';
import type { RefObject } from 'react';
import {
  CatalogueFilterBar,
  CatalogueFilterMenu,
  CatalogueKindIcon,
} from '../../../shared/ui/catalogue';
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
import { EditorIcon } from './EditorIcon';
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
  return <CatalogueKindIcon kind={id} />;
}

const typeOptions = kindFilters.map(({ id, label }) => ({
  id,
  label,
  icon: <CatalogueTabIcon id={id} />,
}));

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
    <CatalogueFilterBar label="Раздел каталога" options={typeOptions}>
      <CatalogueFilterMenu
        name="Редактор"
        selected={scope}
        options={editorOptions}
        icon={<EditorIcon scope={scope} />}
        onSelect={onScopeChange}
        control={editorControl}
        open={editorOpen}
        onOpenChange={onEditorOpenChange}
      />
      <CatalogueFilterMenu
        name="Провайдер"
        selected={provider}
        options={providers}
        icon={<Puzzle aria-hidden="true" />}
        onSelect={onProviderChange}
      />
      <CatalogueFilterMenu
        name="Сортировка"
        selected={sort}
        options={sortOptions}
        icon={<ArrowDownUp aria-hidden="true" />}
        onSelect={onSortChange}
      />
    </CatalogueFilterBar>
  );
}
