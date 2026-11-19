import { Button } from '../../../shared/ui/shadcn';
import type {
  SkillProvenance,
  SkillUpdateState,
} from '../../../../contracts/skill-management';
import styles from './InventoryPage.module.css';
import { formattedDate } from './labels';

const updateLabels: Record<SkillUpdateState, string> = {
  available: 'Есть обновление',
  current: 'Источник без изменений',
  missing: 'Скилл не найден по этому пути',
  unavailable: 'Не удалось проверить источник',
  'rate-limited': 'Достигнут лимит GitHub',
  limit: 'Пропущено из-за лимита проверки',
};

type Props = Readonly<{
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
      <h3 id="skill-tracking-title">Установлен через skills</h3>
      <dl className={styles.properties}>
        <div>
          <dt>Источник установки</dt>
          <dd>
            {evidence.repository ??
              (evidence.source === 'local'
                ? 'Локальная папка'
                : 'См. журнал установки')}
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
      {evidence.revision && (
        <div>
          <Button
            type="button"
            variant="outline"
            aria-disabled={checking}
            aria-busy={checking}
            onClick={() => {
              if (!checking) onCheck();
            }}
          >
            Проверить обновления скиллов
          </Button>
        </div>
      )}
      {checkFailed && (
        <p className={styles.sourceError} role="alert">
          Проверка не завершилась.
        </p>
      )}
    </section>
  );
}
