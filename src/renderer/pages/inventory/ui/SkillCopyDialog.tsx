import { Dialog } from 'radix-ui';
import { useRef, useState } from 'react';
import { isProvider } from '../../../../contracts/catalogue';
import type { CustomSource, ProviderId } from '../../../../contracts/catalogue';
import type {
  SkillActionState,
  SkillDestination,
} from '../../../../contracts/skill-actions';
import { useText } from '../../../shared/i18n';
import { Button, SelectField } from '../../../shared/ui/shadcn';
import { providerOptions } from '../model/catalogueView';
import styles from './InventoryPage.module.css';
import { skillActionLabels } from './labels';

interface Props {
  name: string;
  provider: ProviderId;
  projects: readonly string[];
  sources: readonly CustomSource[];
  close: () => void;
  restoreFocus: () => void;
  copy: (destination: SkillDestination) => Promise<SkillActionState | null>;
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
  const text = useText();
  const [provider, setProvider] = useState(initialProvider);
  const [location, setLocation] = useState('home');
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<SkillActionState | 'unexpected' | null>(
    null,
  );
  const errorMessage =
    error === 'unexpected'
      ? text('Не удалось скопировать скилл.', 'Could not copy the skill.')
      : error && text(skillActionLabels[error][0], skillActionLabels[error][1]);
  const providerField = useRef<HTMLButtonElement>(null);
  const selectOpen = useRef(false);
  const selectingAtPointerDown = useRef(false);
  const options: { id: string; label: string; target: SkillDestination }[] = [
    {
      id: 'home',
      label: text('Личная папка', 'Personal folder'),
      target: { scope: 'home', provider },
    },
    ...projects.map((project) => ({
      id: `project:${project}`,
      label: text(`Проект ${project}`, `Project ${project}`),
      target: { scope: 'project' as const, provider, project },
    })),
    ...sources
      .filter(
        (source) => source.provider === provider && source.kind === 'directory',
      )
      .map((source) => ({
        id: `source:${String(source.id)}`,
        label: text(
          `Подключённая папка ${source.path}`,
          `Attached folder ${source.path}`,
        ),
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
      setError('unexpected');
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
            <Dialog.Title>
              {text('Скопировать в провайдер', 'Copy to provider')}
            </Dialog.Title>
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
              label={text('Провайдер', 'Provider')}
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
              label={text('Куда добавить', 'Destination')}
              value={location}
              options={options}
              disabled={pending}
              onOpenChange={trackSelect}
              onValueChange={(next) => {
                setLocation(next);
                setError(null);
              }}
            />
            {errorMessage && (
              <p className={styles.sourceError} role="alert">
                {errorMessage}
              </p>
            )}
            <div className={styles.removalFooter}>
              <Dialog.Close asChild>
                <Button type="button" variant="outline" disabled={pending}>
                  {text('Отмена', 'Cancel')}
                </Button>
              </Dialog.Close>
              <Button type="submit" disabled={pending || !selected}>
                {pending
                  ? text('Копируем…', 'Copying…')
                  : text('Скопировать', 'Copy')}
              </Button>
            </div>
          </form>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
