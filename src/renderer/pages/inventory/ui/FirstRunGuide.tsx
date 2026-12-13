import { ArrowUpRight, FolderPlus, ListChecks, PanelTop } from 'lucide-react';
import { useId, useRef } from 'react';
import { useText } from '../../../shared/i18n';
import {
  Button,
  Popover,
  PopoverArrow,
  PopoverClose,
  PopoverContent,
  PopoverTrigger,
} from '../../../shared/ui/shadcn';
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
  const text = useText();
  const titleId = useId();
  const heading = useRef<HTMLHeadingElement>(null);
  const moveToEditor = useRef(false);

  return (
    <Popover open={open} modal={false} onOpenChange={onOpenChange}>
      <PopoverTrigger asChild>
        <Button type="button" variant="outline">
          <ListChecks aria-hidden="true" />
          {text(' Гайд', ' Guide')}
        </Button>
      </PopoverTrigger>
      <PopoverContent
        aria-labelledby={titleId}
        className={styles.guidePopup}
        align="start"
        sideOffset={8}
        collisionPadding={12}
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          heading.current?.focus({ preventScroll: true });
        }}
        onCloseAutoFocus={(event) => {
          if (!moveToEditor.current) return;
          event.preventDefault();
          moveToEditor.current = false;
          onChooseEditor();
        }}
      >
        <h2 id={titleId} tabIndex={-1} ref={heading}>
          {text('Первые шаги', 'Getting started')}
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
              <strong>{text('Подключить проект', 'Attach a project')}</strong>
              <small>
                {text(
                  'Добавить инструменты из его папки',
                  'Include tools from its folder',
                )}
              </small>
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
              <strong>{text('Выбрать редактор', 'Choose an editor')}</strong>
              <small>
                {text('Посмотреть его инструменты', 'See its tools')}
              </small>
            </span>
            <ArrowUpRight aria-hidden="true" />
          </button>
        </div>
        <PopoverClose asChild>
          <Button
            type="button"
            variant="ghost"
            size="xs"
            className={styles.guideDismiss}
          >
            {text('Скрыть', 'Dismiss')}
          </Button>
        </PopoverClose>
        <PopoverArrow className={styles.guideArrow} width={12} height={6} />
      </PopoverContent>
    </Popover>
  );
}
