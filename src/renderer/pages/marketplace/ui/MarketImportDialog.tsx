import { Link2 } from 'lucide-react';
import { Dialog } from 'radix-ui';
import { useRef, useState } from 'react';
import type { SubmitEvent } from 'react';
import type { MarketReference } from '../../../../contracts/marketplace';
import { skillWebSourceSchema } from '../../../../contracts/skill-management';
import { useText } from '../../../shared/i18n';
import { Button, Input } from '../../../shared/ui/shadcn';
import { resolutionMessages } from '../model/marketplaceView';
import { MarketPackageSelection } from './MarketPackageSelection';
import styles from './MarketplacePage.module.css';

export function MarketImportDialog({
  disabled,
  onLibrary,
}: Readonly<{ disabled: boolean; onLibrary: () => void }>) {
  const t = useText();
  const importLabel = t('Добавить по ссылке', 'Add by URL');
  const [open, setOpen] = useState(false);
  const [address, setAddress] = useState('');
  const [invalid, setInvalid] = useState(false);
  const [reference, setReference] = useState<Extract<
    MarketReference,
    { type: 'url' }
  > | null>(null);
  const [working, setWorking] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const navigating = useRef(false);

  function changeOpen(next: boolean) {
    if (working) return;
    setOpen(next);
    if (!next) {
      setAddress('');
      setInvalid(false);
      setReference(null);
    }
  }

  function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (working) return;
    const url = URL.parse(address.trim());
    const addressResult = skillWebSourceSchema.safeParse(url?.href);
    if (url?.origin !== 'https://github.com' || !addressResult.success) {
      setInvalid(true);
      input.current?.focus();
      return;
    }
    setReference({ type: 'url', url: addressResult.data });
  }

  return (
    <Dialog.Root open={open} onOpenChange={changeOpen}>
      <Dialog.Trigger asChild>
        <Button type="button" size="lg" disabled={disabled}>
          <Link2 aria-hidden="true" />
          {importLabel}
        </Button>
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay
          className={styles.importOverlay}
          data-slot="market-import-backdrop"
          onClick={() => {
            changeOpen(false);
          }}
        />
        <Dialog.Content
          className={styles.importDialog}
          onOpenAutoFocus={(event) => {
            event.preventDefault();
            input.current?.focus();
          }}
          onCloseAutoFocus={(event) => {
            if (navigating.current) {
              event.preventDefault();
              navigating.current = false;
              onLibrary();
            }
          }}
        >
          <header className={styles.importHeader}>
            <Dialog.Title>{importLabel}</Dialog.Title>
            <Dialog.Close asChild>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={working}
              >
                {t('Закрыть', 'Close')}
              </Button>
            </Dialog.Close>
          </header>
          <Dialog.Description className={styles.importHelp}>
            {t(
              'Вставьте ссылку на репозиторий, папку скилла или файл агента.',
              'Paste a link to a repository, skill folder, or agent file.',
            )}
          </Dialog.Description>
          <form
            className={[styles.fields, styles.importFields].join(' ')}
            noValidate
            onSubmit={submit}
          >
            <label htmlFor="market-import-url">
              {t('Публичная ссылка GitHub', 'Public GitHub URL')}
            </label>
            <Input
              ref={input}
              id="market-import-url"
              type="url"
              maxLength={2048}
              disabled={working}
              autoComplete="off"
              value={address}
              placeholder="https://github.com/…"
              aria-invalid={invalid}
              aria-describedby={invalid ? 'market-import-error' : undefined}
              onChange={(event) => {
                setAddress(event.currentTarget.value);
                setInvalid(false);
                setReference(null);
              }}
            />
            <Button type="submit" disabled={working || !address.trim()}>
              {t('Найти пакет', 'Find package')}
            </Button>
            {invalid && (
              <p id="market-import-error" role="alert">
                {t(...resolutionMessages.invalid)}
              </p>
            )}
          </form>
          {reference && (
            <MarketPackageSelection
              key={reference.url}
              active
              reference={reference}
              canAttach
              working={working}
              onWorking={setWorking}
              onLibrary={() => {
                navigating.current = true;
                changeOpen(false);
              }}
            />
          )}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
