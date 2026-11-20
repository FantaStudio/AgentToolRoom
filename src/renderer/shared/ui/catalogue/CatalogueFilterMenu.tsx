import { ChevronDown } from 'lucide-react';
import type { ReactNode, RefObject } from 'react';
import {
  Button,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '../shadcn';
import styles from './CatalogueFilters.module.css';

type Choice<Id extends string> = Readonly<{
  id: Id;
  label: string;
  icon?: ReactNode;
}>;

type Props<Id extends string> = Readonly<{
  name: string;
  selected: Id;
  options: readonly Choice<Id>[];
  icon: ReactNode;
  control?: RefObject<HTMLButtonElement | null>;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  onSelect: (value: Id) => void;
}>;

export function CatalogueFilterMenu<Id extends string>({
  name,
  selected,
  options,
  icon,
  control,
  open,
  onOpenChange,
  onSelect,
}: Props<Id>) {
  const selectedLabel =
    options.find(({ id }) => id === selected)?.label ?? name;
  return (
    <DropdownMenu open={open} onOpenChange={onOpenChange}>
      <DropdownMenuTrigger asChild>
        <Button
          type="button"
          variant="outline"
          className={styles.menuButton}
          aria-label={`${name}: ${selectedLabel}`}
          ref={control}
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
          {options.map(({ id, label, icon: optionIcon }) => (
            <DropdownMenuRadioItem key={id} value={id}>
              {optionIcon}
              {label}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
