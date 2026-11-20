import { ExternalLink, Trash2 } from 'lucide-react';
import { useState } from 'react';
import type { Ref } from 'react';
import { providers } from '../../../../contracts/catalogue';
import type { CatalogueEntry } from '../../../../contracts/catalogue';
import { openCatalogueFile, openMarketplaceSource } from '../../../shared/api';
import { Button } from '../../../shared/ui/shadcn';
import styles from './InventoryPage.module.css';
import { formattedDate } from './labels';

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

  async function openInstallation() {
    if (opening) return;
    setOpening(true);
    const result = await openMarketplaceSource(entry.id).catch(() => false);
    setError(result ? null : 'Не удалось открыть источник установки.');
    setOpening(false);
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
      {entry.installation && (
        <div>
          <h3>Источник установки</h3>
          <Button
            role="link"
            type="button"
            variant="link"
            className={styles.fileLink}
            aria-disabled={opening}
            onClick={() => {
              void openInstallation();
            }}
          >
            {entry.installation.origin}
            <ExternalLink aria-hidden="true" />
          </Button>
          <p>
            {entry.installation.version && (
              <code>{entry.installation.version}</code>
            )}{' '}
            Для {providers[entry.installation.provider]}{' '}
            <time dateTime={entry.installation.installedAt}>
              {formattedDate(entry.installation.installedAt)}
            </time>
          </p>
        </div>
      )}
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
