import { ArrowDownUp, ChevronDown, LayoutGrid } from 'lucide-react';
import type { ReactNode } from 'react';
import {
  Button,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  TabsList,
  TabsTrigger,
} from '../../../shared/ui/shadcn';
import { editorScopes, kindFilters, sortOptions } from '../model/catalogueView';
import type { CatalogueSort, EditorScope } from '../model/catalogueView';
import { EditorIcon, EntryKindIcon } from './EntryKindIcon';
import styles from './InventoryPage.module.css';
import { scopeLabels } from './labels';

type Choice<Id extends string> = Readonly<{ id: Id; label: string }>;

type MenuProps<Id extends string> = Readonly<{
  name: string;
  selected: Id;
  options: readonly Choice<Id>[];
  icon: ReactNode;
  onSelect: (value: Id) => void;
}>;

function ChoiceMenu<Id extends string>({
  name,
  selected,
  options,
  icon,
  onSelect,
}: MenuProps<Id>) {
  const selectedLabel =
    options.find(({ id }) => id === selected)?.label ?? name;

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          type="button"
          variant="outline"
          className={styles.menuButton}
          aria-label={`${name}: ${selectedLabel}`}
        >
          {icon}
          <span>{selectedLabel}</span>
          <ChevronDown aria-hidden="true" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className={styles.menuPanel}>
        <DropdownMenuLabel>{name}</DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuRadioGroup
          value={selected}
          onValueChange={(value) => {
            const choice = options.find(({ id }) => id === value);
            if (choice) onSelect(choice.id);
          }}
        >
          {options.map(({ id, label }) => (
            <DropdownMenuRadioItem key={id} value={id}>
              {label}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

const editorOptions = editorScopes.map((id) => ({
  id,
  label: scopeLabels[id],
}));

type Props = Readonly<{
  scope: EditorScope;
  sort: CatalogueSort;
  onScopeChange: (scope: EditorScope) => void;
  onSortChange: (sort: CatalogueSort) => void;
}>;

export function CatalogueFilters({
  scope,
  sort,
  onScopeChange,
  onSortChange,
}: Props) {
  return (
    <div className={styles.filters}>
      <TabsList className={styles.kindTabs} aria-label="Тип инструмента">
        {kindFilters.map(({ id, label }) => (
          <TabsTrigger key={id} value={id}>
            {id === 'all' ? (
              <LayoutGrid aria-hidden="true" />
            ) : (
              <EntryKindIcon kind={id} />
            )}
            {label}
          </TabsTrigger>
        ))}
      </TabsList>
      <div className={styles.selectorGroup}>
        <ChoiceMenu
          name="Редактор"
          selected={scope}
          options={editorOptions}
          icon={<EditorIcon scope={scope} />}
          onSelect={onScopeChange}
        />
        <ChoiceMenu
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
