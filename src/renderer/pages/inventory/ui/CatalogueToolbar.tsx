import { FolderPlus, RefreshCw, Search } from 'lucide-react';
import type { RefObject } from 'react';
import { toolroomMark } from '../../../shared/ui/brand';
import {
  Button,
  Input,
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '../../../shared/ui/shadcn';
import type { CatalogueAction } from '../model/useCatalogue';
import styles from './InventoryPage.module.css';

type Props = Readonly<{
  query: string;
  search: RefObject<HTMLInputElement | null>;
  onQueryChange: (value: string) => void;
  action: CatalogueAction | null;
  attachControl: RefObject<HTMLButtonElement | null>;
  attachGuide: string | undefined;
  onRefresh: () => void;
  onAttach: () => void;
}>;

export function CatalogueToolbar({
  query,
  search,
  onQueryChange,
  action,
  attachControl,
  attachGuide,
  onRefresh,
  onAttach,
}: Props) {
  const refreshing = action === 'refresh';
  const attaching = action === 'attach';
  const refreshLabel = refreshing ? 'Обновляется' : 'Обновить';

  return (
    <header className={styles.toolbar}>
      <div className={styles.brand}>
        <img src={toolroomMark} alt="" width={27} height={27} />
        <span>Agent Toolroom</span>
      </div>
      <label className={styles.search}>
        <Search aria-hidden="true" />
        <Input
          ref={search}
          value={query}
          onChange={(event) => {
            onQueryChange(event.currentTarget.value);
          }}
          aria-label="Поиск по имени, описанию или пути"
          placeholder="Имя, назначение или путь"
        />
        <kbd aria-hidden="true">⌘F</kbd>
      </label>
      <div className={styles.actions}>
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              type="button"
              size="icon-lg"
              variant="outline"
              className={styles.refresh}
              aria-label={refreshLabel}
              aria-disabled={action !== null}
              onClick={() => {
                if (action === null) onRefresh();
              }}
            >
              <RefreshCw
                aria-hidden="true"
                className={refreshing ? styles.spinning : undefined}
              />
            </Button>
          </TooltipTrigger>
          <TooltipContent sideOffset={7}>{refreshLabel}</TooltipContent>
        </Tooltip>
        <Button
          type="button"
          size="lg"
          className={styles.attach}
          ref={attachControl}
          data-guide-target={attachGuide ? '' : undefined}
          aria-describedby={attachGuide}
          aria-disabled={action !== null}
          aria-busy={attaching}
          onClick={() => {
            if (action === null) onAttach();
          }}
        >
          {attaching ? (
            <RefreshCw aria-hidden="true" className={styles.spinning} />
          ) : (
            <FolderPlus aria-hidden="true" />
          )}
          Подключить папку
        </Button>
      </div>
    </header>
  );
}
