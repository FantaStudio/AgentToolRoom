import { Search } from 'lucide-react';
import { useEffect } from 'react';
import type { ReactNode, RefObject } from 'react';
import { Input } from '../shadcn';
import styles from './CatalogueToolbar.module.css';

type Props = Readonly<{
  active: boolean;
  value: string;
  search: RefObject<HTMLInputElement | null>;
  label: string;
  placeholder: string;
  maxLength?: number;
  onChange: (value: string) => void;
  onSubmit?: () => void;
  actions: ReactNode;
}>;

export function CatalogueToolbar({
  active,
  value,
  search,
  label,
  placeholder,
  maxLength,
  onChange,
  onSubmit,
  actions,
}: Props) {
  useEffect(() => {
    if (!active) return;
    function focusSearch(event: KeyboardEvent) {
      if (
        (event.metaKey || event.ctrlKey) &&
        event.key.toLowerCase() === 'f' &&
        !document.querySelector('[role="dialog"][data-state="open"]')
      ) {
        event.preventDefault();
        search.current?.focus();
      }
    }
    window.addEventListener('keydown', focusSearch);
    return () => {
      window.removeEventListener('keydown', focusSearch);
    };
  }, [active, search]);

  return (
    <header className={styles.toolbar}>
      <form
        className={styles.search}
        role="search"
        onSubmit={(event) => {
          event.preventDefault();
          onSubmit?.();
        }}
      >
        <Search aria-hidden="true" />
        <Input
          ref={search}
          value={value}
          onChange={(event) => {
            onChange(event.currentTarget.value);
          }}
          aria-label={label}
          placeholder={placeholder}
          maxLength={maxLength}
        />
        <kbd aria-hidden="true">⌘F</kbd>
      </form>
      <div className={styles.actions}>{actions}</div>
    </header>
  );
}
