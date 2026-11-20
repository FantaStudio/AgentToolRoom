import { ArrowDownToLine, Copy } from 'lucide-react';
import { useRef, useState } from 'react';
import { providerIds } from '../../../../contracts/catalogue';
import type {
  CatalogueEntry,
  CatalogueFileRef,
  CustomSource,
} from '../../../../contracts/catalogue';
import type {
  SkillActionResult,
  SkillActionState,
  SkillDestination,
} from '../../../../contracts/skill-actions';
import type { SkillUpdateState } from '../../../../contracts/skill-management';
import { Button } from '../../../shared/ui/shadcn';
import styles from './InventoryPage.module.css';
import { SkillCopyDialog } from './SkillCopyDialog';

const messages: Record<SkillActionState, string> = {
  copied: 'Скилл скопирован.',
  updated: 'Скилл обновлён.',
  cancelled: '',
  exists: 'В этой папке уже есть скилл с таким именем.',
  stale: 'Скилл или папка изменились. Обновите каталог и повторите.',
  busy: 'Дождитесь завершения операции со скиллом.',
  'changed-source': 'Запись в журнале установки изменилась. Обновите каталог.',
  unsupported: 'Папка скилла содержит неподдерживаемые файлы или ссылки.',
  unavailable: 'Не удалось получить новую версию из источника.',
  'rate-limited': 'GitHub ограничил запросы. Повторите позже.',
  current: 'Уже установлена текущая версия.',
  failed: 'Не удалось завершить операцию.',
};

interface Props {
  entry: CatalogueEntry;
  available: SkillUpdateState | undefined;
  projects: readonly string[];
  sources: readonly CustomSource[];
  busy: boolean;
  copy: (
    reference: CatalogueFileRef,
    target: SkillDestination,
  ) => Promise<SkillActionResult>;
  update: (reference: CatalogueFileRef) => Promise<SkillActionResult>;
}

function SkillOperationStatus({
  result,
}: Readonly<{ result: SkillActionResult | null }>) {
  const successful = result?.state === 'updated' || result?.state === 'copied';
  return (
    <div className={styles.skillOperationStatus} aria-live="polite">
      {result && messages[result.state]}
      {result?.backupPath && (
        <span>
          Резервная копия <code>{result.backupPath}</code>
        </span>
      )}
      {successful && !result.snapshot && (
        <span>Обновите каталог, чтобы увидеть изменения.</span>
      )}
    </div>
  );
}

export function SkillOperations({
  entry,
  available,
  projects,
  sources,
  busy,
  copy,
  update,
}: Readonly<Props>) {
  const [copyOpen, setCopyOpen] = useState(false);
  const [updating, setUpdating] = useState(false);
  const [result, setResult] = useState<SkillActionResult | null>(null);
  const copyTrigger = useRef<HTMLButtonElement>(null);
  const reference = { id: entry.id, sourceRevision: entry.sourceRevision };
  const allowUpdate = available === 'available';
  const idleUpdateLabel = allowUpdate ? 'Обновить' : 'Обновлено';
  const completedUpdate =
    result?.state === 'updated' || result?.state === 'current';
  const defaultProvider =
    providerIds.find(
      (id) => !entry.origins.some(({ provider }) => provider === id),
    ) ?? 'codex';

  async function applyUpdate() {
    if (!allowUpdate || busy || updating) return;
    setUpdating(true);
    try {
      setResult(await update(reference));
    } finally {
      setUpdating(false);
    }
  }

  async function copyTo(destination: SkillDestination) {
    const response = await copy(reference, destination);
    if (response.state !== 'copied') return messages[response.state];
    setResult(response);
    setCopyOpen(false);
    return null;
  }

  return (
    <div className={styles.skillOperations}>
      <div className={styles.skillOperationButtons}>
        {(allowUpdate || completedUpdate) && (
          <Button
            type="button"
            aria-disabled={!allowUpdate || busy || updating}
            onClick={() => {
              void applyUpdate();
            }}
          >
            <ArrowDownToLine aria-hidden="true" />
            {updating ? 'Обновляем…' : idleUpdateLabel}
          </Button>
        )}
        <Button
          ref={copyTrigger}
          type="button"
          variant="outline"
          disabled={busy}
          onClick={() => {
            setCopyOpen(true);
          }}
        >
          <Copy aria-hidden="true" />
          Скопировать в провайдер
        </Button>
      </div>
      <SkillOperationStatus result={result} />
      {copyOpen && (
        <SkillCopyDialog
          name={entry.name}
          provider={defaultProvider}
          projects={projects}
          sources={sources}
          close={() => {
            setCopyOpen(false);
          }}
          restoreFocus={() => {
            copyTrigger.current?.focus({ preventScroll: true });
          }}
          copy={copyTo}
        />
      )}
    </div>
  );
}
