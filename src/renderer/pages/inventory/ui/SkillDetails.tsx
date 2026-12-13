import { ExternalLink } from 'lucide-react';
import { useState } from 'react';
import type { MouseEvent } from 'react';
import { useLocale, useText } from '../../../shared/i18n';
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

const updateLabels = {
  available: ['Есть обновление', 'Update available'],
  current: ['Источник без изменений', 'Source unchanged'],
  missing: ['Скилл не найден по этому пути', 'Skill not found at this path'],
  unavailable: ['Не удалось проверить источник', 'Could not check the source'],
  'rate-limited': ['Достигнут лимит GitHub', 'GitHub rate limit reached'],
  limit: ['Пропущено из-за лимита проверки', 'Skipped due to the check limit'],
} as const satisfies Record<SkillUpdateState, readonly [string, string]>;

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
  const text = useText();
  const [opening, setOpening] = useState(false);
  const [failed, setFailed] = useState(false);
  const { webSource, repository, source } = evidence;
  if (!webSource)
    return source === 'local'
      ? text('Локальная папка', 'Local folder')
      : text('См. журнал установки', 'See the installation log');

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
          {text('Не удалось открыть источник.', 'Could not open the source.')}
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
  const text = useText();
  const locale = useLocale();
  if (!comparable)
    return text(
      'В журнале нет сопоставимой версии',
      'The installation log has no comparable version',
    );
  if (!update) return text('Ещё не проверялся', 'Not checked yet');
  return (
    <>
      <span className={styles.skillStatus} data-status={update}>
        {text(updateLabels[update][0], updateLabels[update][1])}
      </span>
      {checkedAt && (
        <time className={styles.skillCheckedAt} dateTime={checkedAt}>
          {formattedDate(checkedAt, locale)}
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
  const text = useText();
  const locale = useLocale();
  if (evidence.origin !== 'installed') {
    const own = evidence.origin === 'own';
    return (
      <section
        className={styles.skillDetails}
        aria-labelledby="skill-tracking-title"
      >
        <h3 id="skill-tracking-title">{text('Происхождение', 'Provenance')}</h3>
        <p>
          {own
            ? text('Отмечен как свой', 'Marked as your own')
            : text('Источник неизвестен', 'Source unknown')}
        </p>
        <div>
          <Button
            type="button"
            variant="outline"
            aria-disabled={busy}
            onClick={() => {
              if (!busy) onMark(!own);
            }}
          >
            {own
              ? text('Снять отметку', 'Unmark')
              : text('Отметить как свой', 'Mark as your own')}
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
        <h3 id="skill-tracking-title">
          {text('Установлен через skills', 'Installed with skills')}
        </h3>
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
          <dt>{text('Источник установки', 'Installation source')}</dt>
          <dd>
            <InstallationSource id={entryId} evidence={evidence} />
          </dd>
        </div>
        <div>
          <dt>{text('Обновлён установщиком', 'Updated by the installer')}</dt>
          <dd>
            {evidence.updatedAt ? (
              <time dateTime={evidence.updatedAt}>
                {formattedDate(evidence.updatedAt, locale)}
              </time>
            ) : (
              text('Дата не записана', 'Date not recorded')
            )}
          </dd>
        </div>
        <div>
          <dt>{text('Сверка с источником', 'Source comparison')}</dt>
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
        <h4>{text('Журнал установки', 'Installation log')}</h4>
        <code>{evidence.lockPath}</code>
      </div>
      {checkFailed && (
        <p className={styles.sourceError} role="alert">
          {text('Проверка не завершилась.', 'The check did not complete.')}
        </p>
      )}
    </section>
  );
}
