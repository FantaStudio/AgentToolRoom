import { AlertDialog } from 'radix-ui';
import { useState } from 'react';
import type {
  CatalogueFileRef,
  TrashFileState,
  TrashSkillsResult,
} from '../../../../contracts/catalogue';
import { Button } from '../../../shared/ui/shadcn';
import type { SkillRemoval } from '../model/skillRemoval';
import styles from './InventoryPage.module.css';
import { originLabel } from './labels';

const statusLabels: Record<TrashFileState, string> = {
  trashed: 'В корзине',
  unavailable: 'Файл изменился или недоступен',
  failed: 'Не удалось переместить файл',
};

type Props = Readonly<{
  plan: SkillRemoval;
  close: () => void;
  restoreFocus: () => void;
  onTrash: (references: CatalogueFileRef[]) => Promise<TrashSkillsResult>;
}>;

export function SkillRemovalDialog({
  plan,
  close,
  restoreFocus,
  onTrash,
}: Props) {
  const [selection, setSelection] = useState(() => new Set<string>());
  const [busy, setBusy] = useState(false);
  const [report, setReport] = useState<TrashSkillsResult | null>(null);
  const [error, setError] = useState(false);
  const states = new Map(report?.outcomes.map(({ id, state }) => [id, state]));

  function toggle(id: string, checked: boolean) {
    setSelection((current) => {
      const next = new Set(current);
      if (checked) next.add(id);
      else next.delete(id);
      return next;
    });
  }

  async function confirm() {
    if (busy || report || !selection.size) return;
    const references = plan.files
      .map(({ reference }) => reference)
      .filter(({ id }) => selection.has(id));
    setBusy(true);
    setError(false);
    try {
      setReport(await onTrash(references));
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  }

  return (
    <AlertDialog.Root
      open
      onOpenChange={(next) => {
        if (!next && !busy) close();
      }}
    >
      <AlertDialog.Portal>
        <AlertDialog.Overlay className={styles.removalOverlay} />
        <AlertDialog.Content
          className={styles.removalDialog}
          onEscapeKeyDown={(event) => {
            if (busy) event.preventDefault();
          }}
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            restoreFocus();
          }}
        >
          <div className={styles.removalHeading}>
            <AlertDialog.Title>Удалить {plan.name}</AlertDialog.Title>
            <AlertDialog.Description>
              Выберите файлы SKILL.md. Если файл общий, выбор затронет все
              указанные для него редакторы.
            </AlertDialog.Description>
          </div>
          <ul className={styles.removalFiles} aria-label="Файлы скилла">
            {plan.files.map(({ path, reference: { id }, origins }) => {
              const state = states.get(id);
              return (
                <li key={path}>
                  <label>
                    <input
                      type="checkbox"
                      checked={selection.has(id)}
                      disabled={busy || !!report}
                      onChange={(event) => {
                        toggle(id, event.currentTarget.checked);
                      }}
                    />
                    <strong>
                      {[...new Set(origins.map(originLabel))].join(', ')}
                    </strong>
                    <code>{path}</code>
                  </label>
                  <small
                    className={styles.removalFileStatus}
                    data-state={state}
                  >
                    {state && statusLabels[state]}
                  </small>
                </li>
              );
            })}
          </ul>
          <div className={styles.removalFooter}>
            <div className={styles.removalStatus} aria-live="polite">
              {busy && 'Перемещаем выбранные файлы…'}
              {error && 'Не удалось получить результат. Обновите каталог.'}
              {report && !report.snapshot && 'Нажмите «Обновить» в каталоге.'}
            </div>
            <AlertDialog.Cancel asChild>
              <Button
                type="button"
                variant="outline"
                aria-disabled={busy}
                ref={(button) => {
                  if (report) button?.focus({ preventScroll: true });
                }}
              >
                {report ? 'Готово' : 'Отмена'}
              </Button>
            </AlertDialog.Cancel>
            {!report && (
              <Button
                type="button"
                variant="destructive"
                aria-disabled={busy || selection.size === 0 || error}
                onClick={() => {
                  if (!error) void confirm();
                }}
              >
                В корзину
              </Button>
            )}
          </div>
        </AlertDialog.Content>
      </AlertDialog.Portal>
    </AlertDialog.Root>
  );
}
