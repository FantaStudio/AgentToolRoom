import { ArrowUpRight, FolderPlus, ListChecks, PanelTop } from 'lucide-react';
import { Popover } from 'radix-ui';
import { useId, useRef } from 'react';
import { Button } from '../../../shared/ui/shadcn';
import styles from './InventoryPage.module.css';

type Props = Readonly<{
  open: boolean;
  attachBusy: boolean;
  onOpenChange: (open: boolean) => void;
  onChooseProject: () => void;
  onChooseEditor: () => void;
}>;

export function FirstRunGuide({
  open,
  attachBusy,
  onOpenChange,
  onChooseProject,
  onChooseEditor,
}: Props) {
  const titleId = useId();
  const heading = useRef<HTMLHeadingElement>(null);
  const openedByUser = useRef(false);
  const moveToEditor = useRef(false);

  return (
    <Popover.Root
      open={open}
      modal={false}
      onOpenChange={(next) => {
        openedByUser.current = next;
        onOpenChange(next);
      }}
    >
      <Popover.Trigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="xs"
          className={styles.sourcesButton}
        >
          <ListChecks aria-hidden="true" /> Гайд
        </Button>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          aria-labelledby={titleId}
          className={styles.guidePopup}
          align="start"
          sideOffset={8}
          collisionPadding={12}
          onOpenAutoFocus={(event) => {
            event.preventDefault();
            if (openedByUser.current) heading.current?.focus();
          }}
          onCloseAutoFocus={(event) => {
            if (!moveToEditor.current) return;
            event.preventDefault();
            moveToEditor.current = false;
            onChooseEditor();
          }}
        >
          <h2 id={titleId} tabIndex={-1} ref={heading}>
            Первые шаги
          </h2>
          <div className={styles.guideLinks}>
            <button
              type="button"
              aria-disabled={attachBusy}
              onClick={() => {
                if (!attachBusy) onChooseProject();
              }}
            >
              <FolderPlus aria-hidden="true" />
              <span>
                <strong>Подключить проект</strong>
                <small>Добавить инструменты из его папки</small>
              </span>
              <ArrowUpRight aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => {
                moveToEditor.current = true;
                onOpenChange(false);
              }}
            >
              <PanelTop aria-hidden="true" />
              <span>
                <strong>Выбрать редактор</strong>
                <small>Посмотреть его инструменты</small>
              </span>
              <ArrowUpRight aria-hidden="true" />
            </button>
          </div>
          <Popover.Close asChild>
            <Button
              type="button"
              variant="ghost"
              size="xs"
              className={styles.guideDismiss}
            >
              Скрыть
            </Button>
          </Popover.Close>
          <Popover.Arrow className={styles.guideArrow} width={12} height={6} />
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
