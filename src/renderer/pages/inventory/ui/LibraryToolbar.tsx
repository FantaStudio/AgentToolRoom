import { FolderPlus, RefreshCw } from 'lucide-react';
import type { RefObject } from 'react';
import { useText } from '../../../shared/i18n';
import { CatalogueToolbar } from '../../../shared/ui/catalogue';
import {
  Button,
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '../../../shared/ui/shadcn';
import type { CatalogueAction } from '../model/useCatalogue';
import styles from './InventoryPage.module.css';

type Props = Readonly<{
  active: boolean;
  query: string;
  search: RefObject<HTMLInputElement | null>;
  onQueryChange: (value: string) => void;
  action: CatalogueAction | null;
  onRefresh: () => void;
  onAttach: () => void;
}>;

export function LibraryToolbar({
  active,
  query,
  search,
  onQueryChange,
  action,
  onRefresh,
  onAttach,
}: Props) {
  const text = useText();
  const refreshing = action === 'refresh';
  const attaching = action === 'attach';
  const refreshLabel = refreshing
    ? text('Обновляется', 'Refreshing')
    : text('Обновить', 'Refresh');

  return (
    <CatalogueToolbar
      active={active}
      value={query}
      search={search}
      label={text(
        'Поиск по имени, описанию или пути',
        'Search by name, description, or path',
      )}
      placeholder={text('Имя, назначение или путь', 'Name, purpose, or path')}
      onChange={onQueryChange}
      actions={
        <>
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                type="button"
                size="icon-lg"
                variant="outline"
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
            {text('Подключить папку', 'Attach folder')}
          </Button>
        </>
      }
    />
  );
}
