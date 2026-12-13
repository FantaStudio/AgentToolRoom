import { RefreshCw } from 'lucide-react';
import { useLocale, useText } from '../../../shared/i18n';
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
  const text = useText();
  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      aria-label={text('Проверить обновления', 'Check for updates')}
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
      {text('Проверить', 'Check')}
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
  const text = useText();
  const quiet = checking && !showOrigins && !checkedAt;
  return (
    <div className={styles.skillControls}>
      {showOrigins && (
        <fieldset className={styles.skillOrigins}>
          <legend className="sr-only">
            {text('Происхождение скиллов', 'Skill provenance')}
          </legend>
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
              {text(label[0], label[1])}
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
          {!quiet && (
            <ScanFeedback
              checking={checking}
              failed={failed}
              incomplete={incomplete}
              checkedAt={checkedAt}
            />
          )}
        </output>
      </div>
    </div>
  );
}

function ScanFeedback({
  checking,
  failed,
  incomplete,
  checkedAt,
}: Pick<Props, 'checking' | 'failed' | 'incomplete' | 'checkedAt'>) {
  const text = useText();
  const locale = useLocale();
  if (checking) return text('Сверка идёт…', 'Checking…');
  if (failed) return text('Сверка не завершилась', 'Check did not complete');
  if (incomplete) return text('Сверка неполная', 'Check incomplete');
  if (!checkedAt) return null;
  return (
    <>
      {text('Сверка в', 'Checked at')}{' '}
      <time dateTime={checkedAt} aria-label={formattedDate(checkedAt, locale)}>
        {scanTime(checkedAt, locale)}
      </time>
    </>
  );
}
