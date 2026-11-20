import { RefreshCw } from 'lucide-react';
import { Button } from '../../../shared/ui/shadcn';
import { skillFilters } from '../model/skillUpdates';
import type { SkillFilter } from '../model/skillUpdates';
import styles from './InventoryPage.module.css';
import { formattedDate, scanTime } from './labels';

type CheckProps = Readonly<{
  canCheck: boolean;
  checking: boolean;
  onCheck: () => void;
}>;

type Props = CheckProps &
  Readonly<{
    selected: SkillFilter;
    showOrigins: boolean;
    checkedAt: string | undefined;
    failed: boolean;
    incomplete: boolean;
    onSelect: (filter: SkillFilter) => void;
  }>;

export function CheckUpdatesButton({
  canCheck,
  checking,
  onCheck,
}: CheckProps) {
  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      aria-label="Проверить обновления"
      aria-disabled={!canCheck || checking}
      aria-busy={checking}
      onClick={() => {
        if (canCheck && !checking) onCheck();
      }}
    >
      <RefreshCw
        aria-hidden="true"
        className={checking ? styles.spinning : undefined}
      />
      Проверить
    </Button>
  );
}

export function SkillControls({
  selected,
  showOrigins,
  canCheck,
  checkedAt,
  checking,
  failed,
  incomplete,
  onSelect,
  onCheck,
}: Props) {
  const quiet = checking && !showOrigins && !checkedAt;
  return (
    <div className={styles.skillControls}>
      {showOrigins && (
        <fieldset className={styles.skillOrigins}>
          <legend className="sr-only">Происхождение скиллов</legend>
          {skillFilters.map(({ id, label }) => (
            <Button
              key={id}
              type="button"
              size="sm"
              variant="ghost"
              aria-pressed={selected === id}
              onClick={() => {
                onSelect(id);
              }}
            >
              {label}
            </Button>
          ))}
        </fieldset>
      )}
      <div className={styles.skillCheck}>
        <CheckUpdatesButton
          canCheck={canCheck}
          checking={checking}
          onCheck={onCheck}
        />
        <output>
          {!quiet && scanFeedback({ checking, failed, incomplete, checkedAt })}
        </output>
      </div>
    </div>
  );
}

function scanFeedback({
  checking,
  failed,
  incomplete,
  checkedAt,
}: Pick<Props, 'checking' | 'failed' | 'incomplete' | 'checkedAt'>) {
  if (checking) return 'Сверка идёт…';
  if (failed) return 'Сверка не завершилась';
  if (incomplete) return 'Сверка неполная';
  if (!checkedAt) return null;
  return (
    <>
      Сверка в{' '}
      <time dateTime={checkedAt} aria-label={formattedDate(checkedAt)}>
        {scanTime(checkedAt)}
      </time>
    </>
  );
}
