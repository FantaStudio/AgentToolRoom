import { FilePlus2, FolderPlus } from 'lucide-react';
import { useRef, useState } from 'react';
import { isProvider, providers } from '../../../../contracts/catalogue';
import type {
  CustomSource,
  ProviderId,
  SourceSelection,
} from '../../../../contracts/catalogue';
import { useText } from '../../../shared/i18n';
import {
  Button,
  SelectField,
  Sheet,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '../../../shared/ui/shadcn';
import { providerOptions } from '../model/catalogueView';
import styles from './InventoryPage.module.css';

type Props = Readonly<{
  open: boolean;
  busy: boolean;
  error: string | null;
  sources: readonly CustomSource[];
  onClose: () => void;
  restoreFocus: () => void;
  onChoose: (selection: SourceSelection) => Promise<boolean>;
  onRemove: (id: number) => Promise<boolean>;
}>;

export function SourcesSheet({
  open,
  busy,
  error,
  sources,
  onClose,
  restoreFocus,
  onChoose,
  onRemove,
}: Props) {
  const text = useText();
  const [provider, setProvider] = useState<ProviderId>('codex');
  const providerControl = useRef<HTMLButtonElement>(null);

  function choose(kind: SourceSelection['kind']) {
    if (!busy) void onChoose({ provider, kind });
  }

  return (
    <Sheet
      open={open}
      onOpenChange={(next) => {
        if (!next) onClose();
      }}
    >
      <SheetContent
        className={styles.inspector}
        showCloseButton={false}
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          providerControl.current?.focus();
        }}
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          restoreFocus();
        }}
      >
        <SheetHeader className={styles.sourceHeading}>
          <div className={styles.sourceTitle}>
            <SheetTitle>{text('Источники', 'Sources')}</SheetTitle>
            <SheetClose asChild>
              <Button type="button" variant="outline">
                {text('Закрыть', 'Close')}
              </Button>
            </SheetClose>
          </div>
          <SheetDescription>
            {text(
              'Подключите папку или файл настроек в формате выбранного провайдера.',
              "Attach a folder or a settings file in the selected provider's format.",
            )}
          </SheetDescription>
        </SheetHeader>
        <div className={styles.sourceForm}>
          <SelectField
            label={text('Провайдер', 'Provider')}
            triggerRef={providerControl}
            value={provider}
            options={providerOptions}
            onValueChange={(value) => {
              if (isProvider(value)) setProvider(value);
            }}
          />
          <div className={styles.sourceActions}>
            <Button
              type="button"
              aria-disabled={busy}
              onClick={() => {
                choose('directory');
              }}
            >
              <FolderPlus aria-hidden="true" />
              {text(' Добавить папку', ' Add folder')}
            </Button>
            <Button
              type="button"
              variant="outline"
              aria-disabled={busy}
              onClick={() => {
                choose('file');
              }}
            >
              <FilePlus2 aria-hidden="true" />
              {text(' Добавить файл', ' Add file')}
            </Button>
          </div>
          {error && (
            <p className={styles.sourceError} role="alert">
              {error}
            </p>
          )}
        </div>
        <section
          className={styles.manualSources}
          aria-labelledby="manual-sources-title"
          aria-busy={busy}
        >
          <h3 id="manual-sources-title">
            {text('Подключены вручную', 'Manually attached')}
          </h3>
          {sources.length === 0 ? (
            <p>
              {text(
                'Дополнительных источников пока нет.',
                'No additional sources yet.',
              )}
            </p>
          ) : (
            <ul>
              {sources.map(({ id, provider: sourceProvider, path }) => (
                <li key={id}>
                  <div>
                    <strong>{providers[sourceProvider]}</strong>
                    <code>{path}</code>
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    aria-disabled={busy}
                    aria-label={text(`Отключить ${path}`, `Disconnect ${path}`)}
                    onClick={(event) => {
                      if (busy) return;
                      const trigger = event.currentTarget;
                      void onRemove(id).then((removed) => {
                        if (
                          removed &&
                          (document.activeElement === trigger ||
                            document.activeElement === document.body)
                        ) {
                          providerControl.current?.focus();
                        }
                      });
                    }}
                  >
                    {text('Отключить', 'Disconnect')}
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </section>
      </SheetContent>
    </Sheet>
  );
}
