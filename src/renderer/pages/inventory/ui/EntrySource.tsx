import { ExternalLink, Trash2 } from 'lucide-react';
import { useState } from 'react';
import type { Ref } from 'react';
import type { CatalogueEntry } from '../../../../contracts/catalogue';
import { openCatalogueFile } from '../../../shared/api';
import { Button } from '../../../shared/ui/shadcn';
import styles from './InventoryPage.module.css';

type Props = Readonly<{
  entry: CatalogueEntry;
  removeTrigger: Ref<HTMLButtonElement>;
  onRemove: () => void;
}>;

export function EntrySource({ entry, removeTrigger, onRemove }: Props) {
  const [opening, setOpening] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function openFile() {
    if (opening) return;
    setOpening(true);
    setError(null);
    const { id, sourceRevision } = entry;
    try {
      const result = await openCatalogueFile({ id, sourceRevision });
      if (result === 'unavailable') {
        setError('Файл изменился или недоступен. Обновите каталог.');
      } else if (result === 'failed') {
        setError('Не удалось открыть файл в системном приложении.');
      }
    } catch {
      setError('Не удалось открыть файл. Повторите попытку.');
    } finally {
      setOpening(false);
    }
  }

  return (
    <section className={styles.source}>
      <h3>Файл-источник</h3>
      <Button
        type="button"
        role="link"
        variant="link"
        className={styles.fileLink}
        aria-disabled={opening}
        onClick={() => {
          void openFile();
        }}
      >
        <code>{entry.sourcePath}</code>
        <ExternalLink aria-hidden="true" />
      </Button>
      {entry.kind === 'skill' && (
        <Button
          type="button"
          variant="ghost"
          ref={removeTrigger}
          className={styles.removeSkillTrigger}
          onClick={onRemove}
        >
          <Trash2 aria-hidden="true" /> Удалить скилл
        </Button>
      )}
      {error && (
        <p role="alert" className={styles.sourceError}>
          {error}
        </p>
      )}
    </section>
  );
}
