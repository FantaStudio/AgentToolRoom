import {
  CircleAlert,
  CircleCheck,
  CirclePause,
  CloudDownload,
  HardDriveDownload,
  Search,
  Wrench,
} from 'lucide-react';
import type {
  SkillAutoActivity,
  SkillAutoRun,
} from '../../../../contracts/skill-auto';
import { useText } from '../../../shared/i18n';
import type { Text } from '../../../shared/i18n';
import { useSkillAutoOverview } from '../model/overview';
import styles from './SkillAutoProgress.module.css';

const skillAutoOutcomeLabels: Record<
  SkillAutoRun['state'],
  readonly [string, string]
> = {
  current: ['Новых версий нет', 'No new versions'],
  updated: ['Автообновление выполнено', 'Automatic update complete'],
  skipped: [
    'Папки пропущены. Проверьте локальные файлы',
    'Folders skipped. Check your local files',
  ],
  partial: [
    'Обновлены доступные папки. Некоторые пропущены',
    'Available folders updated. Some were skipped',
  ],
  unavailable: [
    'Не удалось получить обновление. Попробуем позже',
    'Could not get the update. Will retry later',
  ],
  'runtime-unavailable': [
    'Не удалось подготовить движок Impeccable. Попробуем позже',
    'Could not prepare the Impeccable engine. Will retry later',
  ],
};

export function skillAutoOutcomeLabel(
  outcome: SkillAutoRun['state'],
  text: Text,
) {
  return text(...skillAutoOutcomeLabels[outcome]);
}

const phases = {
  checking: {
    label: ['Проверяем версию', 'Checking the version'],
    Icon: Search,
  },
  downloading: {
    label: ['Загружаем файлы', 'Downloading files'],
    Icon: CloudDownload,
  },
  'preparing-engine': {
    label: ['Готовим движок', 'Preparing the engine'],
    Icon: Wrench,
  },
  applying: {
    label: ['Обновляем папки', 'Updating folders'],
    Icon: HardDriveDownload,
  },
} as const;

function presentation(stage: SkillAutoActivity['stage'], text: Text) {
  if (stage.phase !== 'finished') {
    const {
      label: [russian, english],
      Icon,
    } = phases[stage.phase];
    return { label: text(russian, english), Icon, tone: 'active' };
  }
  const { outcome } = stage;
  if (outcome === 'cancelled') {
    return {
      label: text('Автообновление отменено', 'Automatic update cancelled'),
      Icon: CirclePause,
      tone: 'neutral',
    };
  }
  const success = outcome === 'updated' || outcome === 'current';
  return {
    label: skillAutoOutcomeLabel(outcome, text),
    Icon: success ? CircleCheck : CircleAlert,
    tone: success ? 'success' : 'warning',
  };
}

export function SkillAutoProgress({
  activity,
}: Readonly<{ activity: SkillAutoActivity | null }>) {
  const text = useText();
  const stage = activity?.stage;
  const view = stage ? presentation(stage, text) : null;
  const measured = stage && 'total' in stage ? stage : null;
  const measurement =
    stage?.phase === 'downloading'
      ? text('Файлы', 'Files')
      : text('Папки', 'Folders');

  return (
    <div className={styles.progress} data-visible={!!view}>
      {view && (
        <span className={styles.icon} data-tone={view.tone}>
          <view.Icon aria-hidden="true" />
        </span>
      )}
      <output className={styles.message}>
        {view && (
          <>
            <strong>{activity?.name}</strong>
            <span>{view.label}</span>
          </>
        )}
      </output>
      {stage && stage.phase !== 'finished' && (
        <div className={styles.meter}>
          {measured && (
            <span aria-hidden="true">
              {measured.completed} / {measured.total}
            </span>
          )}
          <progress
            aria-label={view?.label}
            aria-valuetext={
              measured
                ? text(
                    `${measurement}, ${String(measured.completed)} из ${String(measured.total)}`,
                    `${measurement}, ${String(measured.completed)} of ${String(measured.total)}`,
                  )
                : undefined
            }
            value={measured?.completed}
            max={measured?.total}
          />
        </div>
      )}
    </div>
  );
}

export function SkillAutoFooter() {
  const activity = useSkillAutoOverview()?.activity ?? null;
  return (
    <footer className={styles.footer} data-visible={!!activity}>
      <SkillAutoProgress activity={activity} />
    </footer>
  );
}
