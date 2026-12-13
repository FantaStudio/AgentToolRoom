import { Star, UserPlus } from 'lucide-react';
import { useId, useState } from 'react';
import type { ProjectSupportTarget } from '../../contracts/desktop-preferences';
import { openProjectSupport } from '../shared/api';
import { useText } from '../shared/i18n';
import { Button } from '../shared/ui/shadcn';
import styles from './ProjectSupport.module.css';

export function ProjectSupport({
  dismiss,
}: Readonly<{ dismiss?: () => Promise<void> }>) {
  const text = useText();
  const title = useId();
  const [failed, setFailed] = useState<'open' | 'dismiss' | null>(null);
  const [working, setWorking] = useState(false);

  async function open(target: ProjectSupportTarget) {
    setFailed(null);
    if (!(await openProjectSupport(target).catch(() => false)))
      setFailed('open');
  }

  async function hide() {
    if (!dismiss || working) return;
    setWorking(true);
    setFailed(null);
    try {
      await dismiss();
    } catch {
      setFailed('dismiss');
      setWorking(false);
    }
  }

  return (
    <section
      className={styles.panel}
      data-invitation={Boolean(dismiss)}
      aria-labelledby={title}
    >
      <div>
        <h3 id={title}>
          {dismiss
            ? text('Toolroom помогает в работе?', 'Finding Toolroom useful?')
            : text('Поддержать проект', 'Support the project')}
        </h3>
        {dismiss && (
          <p>
            {text(
              'Поддержите открытый проект на GitHub.',
              'Support the open-source project on GitHub.',
            )}
          </p>
        )}
      </div>
      <div className={styles.actions}>
        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={() => {
            void open('repository');
          }}
        >
          <Star aria-hidden="true" />{' '}
          {text('Поставить звезду на GitHub', 'Star on GitHub')}
        </Button>
        <Button
          type="button"
          size="sm"
          variant="ghost"
          onClick={() => {
            void open('author');
          }}
        >
          <UserPlus aria-hidden="true" />{' '}
          {text('Подписаться на автора', 'Follow the author')}
        </Button>
        {dismiss && (
          <Button
            type="button"
            size="sm"
            variant="ghost"
            disabled={working}
            onClick={() => {
              void hide();
            }}
          >
            {text('Скрыть просьбу', 'Dismiss invitation')}
          </Button>
        )}
      </div>
      {failed && (
        <p className={styles.error} role="alert">
          {failed === 'open'
            ? text('Не удалось открыть GitHub.', 'Could not open GitHub.')
            : text(
                'Не удалось скрыть просьбу.',
                'Could not dismiss the invitation.',
              )}
        </p>
      )}
    </section>
  );
}
