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
import { useSkillAutoOverview } from '../model/overview';
import styles from './SkillAutoProgress.module.css';

export const skillAutoOutcomeLabels: Record<SkillAutoRun['state'], string> = {
  current: 'Новых версий нет',
  updated: 'Автообновление выполнено',
  skipped: 'Папки пропущены. Проверьте локальные файлы',
  partial: 'Обновлены доступные папки. Некоторые пропущены',
  unavailable: 'Не удалось получить обновление. Попробуем позже',
  'runtime-unavailable':
    'Не удалось подготовить движок Impeccable. Попробуем позже',
};

const phases = {
  checking: { label: 'Проверяем версию', Icon: Search },
  downloading: { label: 'Загружаем файлы', Icon: CloudDownload },
  'preparing-engine': { label: 'Готовим движок', Icon: Wrench },
  applying: { label: 'Обновляем папки', Icon: HardDriveDownload },
};

function presentation(stage: SkillAutoActivity['stage']) {
  if (stage.phase !== 'finished')
    return { ...phases[stage.phase], tone: 'active' };
  const { outcome } = stage;
  if (outcome === 'cancelled') {
    return {
      label: 'Автообновление отменено',
      Icon: CirclePause,
      tone: 'neutral',
    };
  }
  const success = outcome === 'updated' || outcome === 'current';
  return {
    label: skillAutoOutcomeLabels[outcome],
    Icon: success ? CircleCheck : CircleAlert,
    tone: success ? 'success' : 'warning',
  };
}

export function SkillAutoProgress({
  activity,
}: Readonly<{ activity: SkillAutoActivity | null }>) {
  const stage = activity?.stage;
  const view = stage ? presentation(stage) : null;
  const measured = stage && 'total' in stage ? stage : null;
  const measurement = stage?.phase === 'downloading' ? 'Файлы' : 'Папки';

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
                ? `${measurement}, ${String(measured.completed)} из ${String(measured.total)}`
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
