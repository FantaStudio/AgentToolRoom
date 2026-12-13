import { ExternalLink, Trash2 } from 'lucide-react';
import { useState } from 'react';
import type { Ref } from 'react';
import { providers } from '../../../../contracts/catalogue';
import type { CatalogueEntry } from '../../../../contracts/catalogue';
import { useLocale, useText } from '../../../shared/i18n';
import { openCatalogueFile, openMarketplaceSource } from '../../../shared/api';
import { Button } from '../../../shared/ui/shadcn';
import styles from './InventoryPage.module.css';
import { formattedDate } from './labels';

type Props = Readonly<{
  entry: CatalogueEntry;
  removeTrigger: Ref<HTMLButtonElement>;
  onRemove: () => void;
}>;

const sourceErrors = {
  unavailable: [
    'Файл изменился или недоступен. Обновите каталог.',
    'The file changed or is unavailable. Refresh the catalogue.',
  ],
  failed: [
    'Не удалось открыть файл в системном приложении.',
    'Could not open the file in the system application.',
  ],
  unexpected: [
    'Не удалось открыть файл. Повторите попытку.',
    'Could not open the file. Try again.',
  ],
  installation: [
    'Не удалось открыть источник установки.',
    'Could not open the installation source.',
  ],
} as const;

export function EntrySource({ entry, removeTrigger, onRemove }: Props) {
  const text = useText();
  const locale = useLocale();
  const [opening, setOpening] = useState(false);
  const [error, setError] = useState<keyof typeof sourceErrors | null>(null);

  async function openFile() {
    if (opening) return;
    setOpening(true);
    setError(null);
    const { id, sourceRevision } = entry;
    try {
      const result = await openCatalogueFile({ id, sourceRevision });
      if (result === 'unavailable' || result === 'failed') setError(result);
    } catch {
      setError('unexpected');
    } finally {
      setOpening(false);
    }
  }

  async function openInstallation() {
    if (opening) return;
    setOpening(true);
    const result = await openMarketplaceSource(entry.id).catch(() => false);
    setError(result ? null : 'installation');
    setOpening(false);
  }

  return (
    <section className={styles.source}>
      <h3>{text('Файл-источник', 'Source file')}</h3>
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
          <h3>{text('Источник установки', 'Installation source')}</h3>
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
            {text('Для ', 'For ')}
            {providers[entry.installation.provider]}{' '}
            <time dateTime={entry.installation.installedAt}>
              {formattedDate(entry.installation.installedAt, locale)}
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
          <Trash2 aria-hidden="true" />
          {text(' Удалить скилл', ' Remove skill')}
        </Button>
      )}
      {error && (
        <p role="alert" className={styles.sourceError}>
          {text(sourceErrors[error][0], sourceErrors[error][1])}
        </p>
      )}
    </section>
  );
}
