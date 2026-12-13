import { ArrowDownUp, CircleArrowUp, LayoutGrid, Puzzle } from 'lucide-react';
import type { RefObject } from 'react';
import { useText } from '../../../shared/i18n';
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
import { scopeLabel } from './labels';

function CatalogueTabIcon({ id }: Readonly<{ id: KindFilter }>) {
  if (id === 'all') return <LayoutGrid aria-hidden="true" />;
  if (id === 'updates') return <CircleArrowUp aria-hidden="true" />;
  return <CatalogueKindIcon kind={id} />;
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
  const text = useText();
  const editorOptions = editorScopes.map((id) => ({
    id,
    label: scopeLabel(id, text),
  }));
  const providers = [
    { id: 'all', label: text('Все провайдеры', 'All providers') },
    ...providerOptions,
  ] as const;
  const typeOptions = kindFilters.map(({ id, label }) => ({
    id,
    label: text(label[0], label[1]),
    icon: <CatalogueTabIcon id={id} />,
  }));
  return (
    <CatalogueFilterBar
      label={text('Раздел каталога', 'Catalogue section')}
      options={typeOptions}
    >
      <CatalogueFilterMenu
        name={text('Редактор', 'Editor')}
        selected={scope}
        options={editorOptions}
        icon={<EditorIcon scope={scope} />}
        onSelect={onScopeChange}
        control={editorControl}
        open={editorOpen}
        onOpenChange={onEditorOpenChange}
      />
      <CatalogueFilterMenu
        name={text('Провайдер', 'Provider')}
        selected={provider}
        options={providers}
        icon={<Puzzle aria-hidden="true" />}
        onSelect={onProviderChange}
      />
      <CatalogueFilterMenu
        name={text('Сортировка', 'Sort')}
        selected={sort}
        options={sortOptions.map(({ id, label }) => ({
          id,
          label: text(label[0], label[1]),
        }))}
        icon={<ArrowDownUp aria-hidden="true" />}
        onSelect={onSortChange}
      />
    </CatalogueFilterBar>
  );
}
