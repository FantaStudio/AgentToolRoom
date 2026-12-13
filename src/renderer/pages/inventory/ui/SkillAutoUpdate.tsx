import { useEffect, useId, useRef, useState } from 'react';
import type { CatalogueFileRef } from '../../../../contracts/catalogue';
import type {
  SkillAutoRun,
  SkillAutoStatus,
} from '../../../../contracts/skill-auto';
import {
  skillAutoOutcomeLabel,
  SkillAutoProgress,
  useSkillAutoOverview,
} from '../../../features/skill-auto-updates';
import { useLocale, useText } from '../../../shared/i18n';
import type { Text } from '../../../shared/i18n';
import { getSkillAutoUpdate, setSkillAutoUpdate } from '../../../shared/api';
import { Switch } from '../../../shared/ui/shadcn';
import styles from './InventoryPage.module.css';
import { formattedDate } from './labels';

const errors = {
  load: [
    'Не удалось загрузить настройку автообновления.',
    'Could not load the automatic update setting.',
  ],
  save: [
    'Не удалось сохранить настройку автообновления.',
    'Could not save the automatic update setting.',
  ],
} as const;

export function autoUpdateScope(text: Text) {
  return text(
    'Для установок, связанных копий и одноимённых скиллов с теми же файлами.',
    'Applies to installations, linked copies, and skills with the same name and files.',
  );
}

export function SkillAutoOutcome({
  lastRun,
  nextCheckAt,
}: Readonly<{ lastRun: SkillAutoRun | null; nextCheckAt: string | null }>) {
  const text = useText();
  const locale = useLocale();
  if (!lastRun)
    return <span>{text('Ожидает проверки', 'Waiting for a check')}</span>;
  return (
    <>
      <span>{skillAutoOutcomeLabel(lastRun.state, text)}</span>
      <time dateTime={lastRun.at}>{formattedDate(lastRun.at, locale)}</time>
      <span>
        {nextCheckAt ? (
          <>
            {text('Следующая проверка', 'Next check')}{' '}
            <time dateTime={nextCheckAt}>
              {formattedDate(nextCheckAt, locale)}
            </time>
          </>
        ) : (
          text('Следующая проверка в очереди', 'The next check is queued')
        )}
      </span>
    </>
  );
}

export function SkillAutoUpdate({
  reference,
  eligible,
}: Readonly<{ reference: CatalogueFileRef; eligible: boolean }>) {
  const text = useText();
  const activity = useSkillAutoOverview()?.activity;
  const finished =
    activity?.stage.phase === 'finished' ? activity.source : null;
  const descriptionId = useId();
  const [status, setStatus] = useState<SkillAutoStatus>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<keyof typeof errors | null>(null);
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
          setError((previous) => (previous === 'load' ? null : previous));
        }
      } catch {
        if (active && eligible && turn === generation.current) setError('load');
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
    setError(null);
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
      setError('save');
    } finally {
      writing.current = false;
      setSaving(false);
    }
  }

  if (!status)
    return error ? (
      <p className={styles.sourceError} role="alert">
        {text(errors[error][0], errors[error][1])}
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
        <span>{text('Автообновление', 'Automatic updates')}</span>
      </label>
      <p id={descriptionId}>
        {autoUpdateScope(text)}{' '}
        {text(
          'Проверка раз в сутки, пока работает Toolroom.',
          'Toolroom checks once a day while it is running.',
        )}
      </p>
      {enabled && (
        <div className={styles.skillAutoResult} aria-live="polite">
          <span>
            {text(
              `Связанные папки (${String(locations)})`,
              `Linked folders (${String(locations)})`,
            )}
          </span>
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
          {text(errors[error][0], errors[error][1])}
        </p>
      )}
    </section>
  );
}
