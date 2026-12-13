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
  SkillDestination,
} from '../../../../contracts/skill-actions';
import type { SkillUpdateState } from '../../../../contracts/skill-management';
import { useText } from '../../../shared/i18n';
import { Button } from '../../../shared/ui/shadcn';
import styles from './InventoryPage.module.css';
import { skillActionLabels } from './labels';
import { SkillAutoUpdate } from './SkillAutoUpdate';
import { SkillCopyDialog } from './SkillCopyDialog';

interface Props {
  entry: CatalogueEntry;
  available: SkillUpdateState | undefined;
  projects: readonly string[];
  sources: readonly CustomSource[];
  busy: boolean;
  checking: boolean;
  copy: (
    reference: CatalogueFileRef,
    target: SkillDestination,
  ) => Promise<SkillActionResult>;
  update: (reference: CatalogueFileRef) => Promise<SkillActionResult>;
}

function SkillOperationStatus({
  result,
}: Readonly<{ result: SkillActionResult | null }>) {
  const text = useText();
  const message = result
    ? text(
        skillActionLabels[result.state][0],
        skillActionLabels[result.state][1],
      )
    : '';
  const successful = result?.state === 'updated' || result?.state === 'copied';
  return (
    <div className={styles.skillOperationStatus} aria-live="polite">
      {message && <span>{message}</span>}
      {result?.backupPath && (
        <span>
          {text('Резервная копия ', 'Backup ')}
          <code>{result.backupPath}</code>
        </span>
      )}
      {successful && !result.snapshot && (
        <span>
          {text(
            'Обновите каталог, чтобы увидеть изменения.',
            'Refresh the catalogue to see the changes.',
          )}
        </span>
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
  checking,
  copy,
  update,
}: Readonly<Props>) {
  const text = useText();
  const [copyOpen, setCopyOpen] = useState(false);
  const [updating, setUpdating] = useState(false);
  const [result, setResult] = useState<SkillActionResult | null>(null);
  const copyTrigger = useRef<HTMLButtonElement>(null);
  const reference = { id: entry.id, sourceRevision: entry.sourceRevision };
  const allowUpdate = available === 'available';
  const settledLabel =
    result?.state === 'current'
      ? text('Актуально', 'Up to date')
      : text('Обновлено', 'Updated');
  const idleUpdateLabel = allowUpdate
    ? text('Обновить', 'Update')
    : settledLabel;
  const updateBusy = busy || checking || updating;
  const completedUpdate =
    result?.state === 'updated' || result?.state === 'current';
  const defaultProvider =
    providerIds.find(
      (id) => !entry.origins.some(({ provider }) => provider === id),
    ) ?? 'codex';

  async function applyUpdate() {
    if (!allowUpdate || updateBusy) return;
    setUpdating(true);
    try {
      setResult(await update(reference));
    } finally {
      setUpdating(false);
    }
  }

  async function copyTo(destination: SkillDestination) {
    const response = await copy(reference, destination);
    if (response.state !== 'copied') return response.state;
    setResult(response);
    setCopyOpen(false);
    return null;
  }

  return (
    <div className={styles.skillOperations}>
      <div className={styles.skillOperationButtons}>
        {(allowUpdate || completedUpdate || updating) && (
          <Button
            type="button"
            aria-disabled={!allowUpdate || updateBusy}
            onClick={() => {
              void applyUpdate();
            }}
          >
            <ArrowDownToLine aria-hidden="true" />
            {updating ? text('Обновляем…', 'Updating…') : idleUpdateLabel}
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
          {text('Скопировать в провайдер', 'Copy to provider')}
        </Button>
      </div>
      <SkillOperationStatus result={result} />
      <SkillAutoUpdate
        reference={reference}
        eligible={entry.skill?.origin === 'installed' && !!entry.skill.revision}
      />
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
