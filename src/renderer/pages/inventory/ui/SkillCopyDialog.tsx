import { Dialog } from 'radix-ui';
import { useRef, useState } from 'react';
import { isProvider } from '../../../../contracts/catalogue';
import type { CustomSource, ProviderId } from '../../../../contracts/catalogue';
import type { SkillDestination } from '../../../../contracts/skill-actions';
import { Button, SelectField } from '../../../shared/ui/shadcn';
import { providerOptions } from '../model/catalogueView';
import styles from './InventoryPage.module.css';

interface Props {
  name: string;
  provider: ProviderId;
  projects: readonly string[];
  sources: readonly CustomSource[];
  close: () => void;
  restoreFocus: () => void;
  copy: (destination: SkillDestination) => Promise<string | null>;
}

export function SkillCopyDialog({
  name,
  provider: initialProvider,
  projects,
  sources,
  close,
  restoreFocus,
  copy,
}: Readonly<Props>) {
  const [provider, setProvider] = useState(initialProvider);
  const [location, setLocation] = useState('home');
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const providerField = useRef<HTMLButtonElement>(null);
  const selectOpen = useRef(false);
  const selectingAtPointerDown = useRef(false);
  const options: { id: string; label: string; target: SkillDestination }[] = [
    { id: 'home', label: 'Личная папка', target: { scope: 'home', provider } },
    ...projects.map((project) => ({
      id: `project:${project}`,
      label: `Проект ${project}`,
      target: { scope: 'project' as const, provider, project },
    })),
    ...sources
      .filter(
        (source) => source.provider === provider && source.kind === 'directory',
      )
      .map((source) => ({
        id: `source:${String(source.id)}`,
        label: `Подключённая папка ${source.path}`,
        target: { scope: 'source' as const, id: source.id },
      })),
  ];
  const selected = options.find(({ id }) => id === location);

  function trackSelect(open: boolean) {
    selectOpen.current = open;
  }

  async function submit() {
    if (!selected || pending) return;
    setPending(true);
    setError(null);
    try {
      setError(await copy(selected.target));
    } catch {
      setError('Не удалось скопировать скилл.');
    } finally {
      setPending(false);
    }
  }

  return (
    <Dialog.Root
      open
      onOpenChange={(open) => {
        if (!open && !pending) close();
      }}
    >
      <Dialog.Portal>
        <Dialog.Overlay
          className={styles.removalOverlay}
          data-slot="skill-copy-backdrop"
          onPointerDownCapture={() => {
            selectingAtPointerDown.current = selectOpen.current;
          }}
          onClick={() => {
            if (!pending && !selectingAtPointerDown.current) close();
          }}
        />
        <Dialog.Content
          className={[styles.removalDialog, styles.copySkillDialog].join(' ')}
          onOpenAutoFocus={(event) => {
            event.preventDefault();
            providerField.current?.focus();
          }}
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            restoreFocus();
          }}
        >
          <div className={styles.removalHeading}>
            <Dialog.Title>Скопировать в провайдер</Dialog.Title>
            <Dialog.Description>{name}</Dialog.Description>
          </div>
          <form
            className={styles.copySkillForm}
            onSubmit={(event) => {
              event.preventDefault();
              void submit();
            }}
          >
            <SelectField
              label="Провайдер"
              triggerRef={providerField}
              value={provider}
              options={providerOptions}
              disabled={pending}
              onOpenChange={trackSelect}
              onValueChange={(next) => {
                if (!isProvider(next)) return;
                setProvider(next);
                setLocation('home');
                setError(null);
              }}
            />
            <SelectField
              label="Куда добавить"
              value={location}
              options={options}
              disabled={pending}
              onOpenChange={trackSelect}
              onValueChange={(next) => {
                setLocation(next);
                setError(null);
              }}
            />
            {error && (
              <p className={styles.sourceError} role="alert">
                {error}
              </p>
            )}
            <div className={styles.removalFooter}>
              <Dialog.Close asChild>
                <Button type="button" variant="outline" disabled={pending}>
                  Отмена
                </Button>
              </Dialog.Close>
              <Button type="submit" disabled={pending || !selected}>
                {pending ? 'Копируем…' : 'Скопировать'}
              </Button>
            </div>
          </form>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
