import { ExternalLink } from 'lucide-react';
import { useState } from 'react';
import type { MouseEvent } from 'react';
import { openSkillSource } from '../../../shared/api';
import { Button } from '../../../shared/ui/shadcn';
import type {
  SkillInstallation,
  SkillProvenance,
  SkillUpdateState,
} from '../../../../contracts/skill-management';
import styles from './InventoryPage.module.css';
import { formattedDate } from './labels';
import { CheckUpdatesButton } from './SkillControls';

const updateLabels: Record<SkillUpdateState, string> = {
  available: 'Есть обновление',
  current: 'Источник без изменений',
  missing: 'Скилл не найден по этому пути',
  unavailable: 'Не удалось проверить источник',
  'rate-limited': 'Достигнут лимит GitHub',
  limit: 'Пропущено из-за лимита проверки',
};

type Props = Readonly<{
  entryId: string;
  evidence: SkillProvenance;
  update: SkillUpdateState | undefined;
  checkedAt: string | undefined;
  checking: boolean;
  checkFailed: boolean;
  busy: boolean;
  error: string | null;
  onMark: (own: boolean) => void;
  onCheck: () => void;
}>;

function InstallationSource({
  id,
  evidence,
}: Readonly<{ id: string; evidence: SkillInstallation }>) {
  const [opening, setOpening] = useState(false);
  const [failed, setFailed] = useState(false);
  const { webSource, repository, source } = evidence;
  if (!webSource)
    return source === 'local' ? 'Локальная папка' : 'См. журнал установки';

  async function open(event: MouseEvent<HTMLAnchorElement>) {
    event.preventDefault();
    if (opening) return;
    setOpening(true);
    setFailed(false);
    try {
      setFailed(!(await openSkillSource(id)));
    } catch {
      setFailed(true);
    } finally {
      setOpening(false);
    }
  }

  return (
    <>
      <a
        href={webSource}
        target="_blank"
        rel="noopener noreferrer"
        className={styles.installLink}
        aria-disabled={opening}
        onClick={(event) => {
          void open(event);
        }}
        onAuxClick={(event) => {
          if (event.button === 1) void open(event);
        }}
      >
        <span>
          {repository ?? webSource.slice('https://'.length).replace(/\/$/u, '')}
        </span>
        <ExternalLink aria-hidden="true" />
      </a>
      {failed && (
        <p role="alert" className={styles.sourceError}>
          Не удалось открыть источник.
        </p>
      )}
    </>
  );
}

function UpdateState({
  update,
  checkedAt,
  comparable,
}: Readonly<{
  update: SkillUpdateState | undefined;
  checkedAt: string | undefined;
  comparable: boolean;
}>) {
  if (!comparable) return 'В журнале нет сопоставимой версии';
  if (!update) return 'Ещё не проверялся';
  return (
    <>
      <span className={styles.skillStatus} data-status={update}>
        {updateLabels[update]}
      </span>
      {checkedAt && (
        <time className={styles.skillCheckedAt} dateTime={checkedAt}>
          {formattedDate(checkedAt)}
        </time>
      )}
    </>
  );
}

export function SkillDetails({
  entryId,
  evidence,
  update,
  checkedAt,
  checking,
  checkFailed,
  busy,
  error,
  onMark,
  onCheck,
}: Props) {
  if (evidence.origin !== 'installed') {
    const own = evidence.origin === 'own';
    return (
      <section
        className={styles.skillDetails}
        aria-labelledby="skill-tracking-title"
      >
        <h3 id="skill-tracking-title">Происхождение</h3>
        <p>{own ? 'Отмечен как свой' : 'Источник неизвестен'}</p>
        <div>
          <Button
            type="button"
            variant="outline"
            aria-disabled={busy}
            onClick={() => {
              if (!busy) onMark(!own);
            }}
          >
            {own ? 'Снять отметку' : 'Отметить как свой'}
          </Button>
        </div>
        {error && (
          <p className={styles.sourceError} role="alert">
            {error}
          </p>
        )}
      </section>
    );
  }

  return (
    <section
      className={styles.skillDetails}
      aria-labelledby="skill-tracking-title"
    >
      <div className={styles.skillDetailsHeading}>
        <h3 id="skill-tracking-title">Установлен через skills</h3>
        {evidence.revision && (
          <CheckUpdatesButton
            canCheck={!busy}
            checking={checking}
            onCheck={onCheck}
          />
        )}
      </div>
      <dl className={styles.properties}>
        <div>
          <dt>Источник установки</dt>
          <dd>
            <InstallationSource id={entryId} evidence={evidence} />
          </dd>
        </div>
        <div>
          <dt>Обновлён установщиком</dt>
          <dd>
            {evidence.updatedAt ? (
              <time dateTime={evidence.updatedAt}>
                {formattedDate(evidence.updatedAt)}
              </time>
            ) : (
              'Дата не записана'
            )}
          </dd>
        </div>
        <div>
          <dt>Сверка с источником</dt>
          <dd>
            <UpdateState
              update={update}
              checkedAt={checkedAt}
              comparable={evidence.revision !== null}
            />
          </dd>
        </div>
      </dl>
      <div className={styles.source}>
        <h4>Журнал установки</h4>
        <code>{evidence.lockPath}</code>
      </div>
      {checkFailed && (
        <p className={styles.sourceError} role="alert">
          Проверка не завершилась.
        </p>
      )}
    </section>
  );
}
