import { useEffect, useId, useRef, useState } from 'react';
import type { CatalogueFileRef } from '../../../../contracts/catalogue';
import type {
  SkillAutoRun,
  SkillAutoStatus,
} from '../../../../contracts/skill-auto';
import {
  SkillAutoProgress,
  skillAutoOutcomeLabels,
  useSkillAutoOverview,
} from '../../../features/skill-auto-updates';
import { getSkillAutoUpdate, setSkillAutoUpdate } from '../../../shared/api';
import { Switch } from '../../../shared/ui/shadcn';
import styles from './InventoryPage.module.css';
import { formattedDate } from './labels';

const loadError = 'Не удалось загрузить настройку автообновления.';
export const autoUpdateScope =
  'Для установок, связанных копий и одноимённых скиллов с теми же файлами.';

export function SkillAutoOutcome({
  lastRun,
  nextCheckAt,
}: Readonly<{ lastRun: SkillAutoRun | null; nextCheckAt: string | null }>) {
  if (!lastRun) return <span>Ожидает проверки</span>;
  return (
    <>
      <span>{skillAutoOutcomeLabels[lastRun.state]}</span>
      <time dateTime={lastRun.at}>{formattedDate(lastRun.at)}</time>
      <span>
        {nextCheckAt ? (
          <>
            Следующая проверка{' '}
            <time dateTime={nextCheckAt}>{formattedDate(nextCheckAt)}</time>
          </>
        ) : (
          'Следующая проверка в очереди'
        )}
      </span>
    </>
  );
}

export function SkillAutoUpdate({
  reference,
  eligible,
}: Readonly<{ reference: CatalogueFileRef; eligible: boolean }>) {
  const activity = useSkillAutoOverview()?.activity;
  const finished =
    activity?.stage.phase === 'finished' ? activity.source : null;
  const descriptionId = useId();
  const [status, setStatus] = useState<SkillAutoStatus>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const writing = useRef(false);
  const generation = useRef(0);

  const { id } = reference;
  useEffect(() => {
    let active = true;
    async function poll() {
      if (writing.current) return;
      const turn = ++generation.current;
      try {
        const result = await getSkillAutoUpdate(id);
        if (active && turn === generation.current) {
          setStatus(result);
          setError((previous) => (previous === loadError ? '' : previous));
        }
      } catch {
        if (active && eligible && turn === generation.current)
          setError(loadError);
      }
    }
    void poll();
    const timer = window.setInterval(() => {
      void poll();
    }, 5000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [id, eligible, finished]);

  async function toggle(enabled: boolean) {
    if (!status || writing.current) return;
    writing.current = true;
    generation.current++;
    setError('');
    setSaving(true);
    try {
      setStatus(
        await setSkillAutoUpdate(
          enabled
            ? { type: 'enable', source: status.source, reference }
            : { type: 'disable', source: status.source, id },
        ),
      );
    } catch {
      setError('Не удалось сохранить настройку автообновления.');
    } finally {
      writing.current = false;
      setSaving(false);
    }
  }

  if (!status)
    return error ? (
      <p className={styles.sourceError} role="alert">
        {error}
      </p>
    ) : null;
  const { enabled, locations, lastRun } = status;

  return (
    <section className={styles.skillAutoUpdate}>
      <label className={styles.skillAutoLabel}>
        <Switch
          checked={enabled}
          aria-disabled={saving}
          aria-busy={saving}
          aria-describedby={descriptionId}
          onCheckedChange={(next) => {
            void toggle(next);
          }}
        />
        <span>Автообновление</span>
      </label>
      <p id={descriptionId}>
        {autoUpdateScope} Проверка раз в сутки, пока работает Toolroom.
      </p>
      {enabled && (
        <div className={styles.skillAutoResult} aria-live="polite">
          <span>Связанные папки ({locations})</span>
          <SkillAutoOutcome
            lastRun={lastRun}
            nextCheckAt={status.nextCheckAt}
          />
        </div>
      )}
      <SkillAutoProgress
        activity={
          activity?.source === status.source &&
          activity.stage.phase !== 'finished'
            ? activity
            : null
        }
      />
      {error && (
        <p className={styles.sourceError} role="alert">
          {error}
        </p>
      )}
    </section>
  );
}
