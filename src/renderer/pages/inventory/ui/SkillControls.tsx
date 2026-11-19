import { Layers3, RefreshCw } from 'lucide-react';
import { Button } from '../../../shared/ui/shadcn';
import { skillFilters } from '../model/skillUpdates';
import type { SkillFilter } from '../model/skillUpdates';
import { CatalogueMenu } from './CatalogueMenu';
import styles from './InventoryPage.module.css';
import { formattedDate, scanTime } from './labels';

type Props = Readonly<{
  selected: SkillFilter;
  canCheck: boolean;
  checkedAt: string | undefined;
  checking: boolean;
  failed: boolean;
  onSelect: (filter: SkillFilter) => void;
  onCheck: () => void;
}>;

export function SkillControls({
  selected,
  canCheck,
  checkedAt,
  checking,
  failed,
  onSelect,
  onCheck,
}: Props) {
  return (
    <div className={styles.skillControls}>
      <CatalogueMenu
        name="Происхождение и обновления"
        selected={selected}
        options={skillFilters}
        icon={<Layers3 aria-hidden="true" />}
        onSelect={onSelect}
      />
      <div className={styles.skillCheck}>
        <output>
          {failed && 'Проверка не завершилась'}
          {!failed && checkedAt && (
            <>
              Сверка в{' '}
              <time dateTime={checkedAt} aria-label={formattedDate(checkedAt)}>
                {scanTime(checkedAt)}
              </time>
            </>
          )}
        </output>
        <Button
          type="button"
          variant="outline"
          aria-disabled={!canCheck || checking}
          aria-busy={checking}
          onClick={() => {
            if (canCheck && !checking) onCheck();
          }}
        >
          <RefreshCw
            aria-hidden="true"
            className={checking ? styles.spinning : undefined}
          />{' '}
          Проверить обновления
        </Button>
      </div>
    </div>
  );
}
