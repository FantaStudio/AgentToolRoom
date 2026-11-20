import { useEffect, useRef, useState } from 'react';
import type { SkillAutoItem } from '../../../../contracts/skill-auto';
import { listSkillAutoUpdates, setSkillAutoUpdate } from '../../../shared/api';
import {
  Button,
  Input,
  Sheet,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  Switch,
} from '../../../shared/ui/shadcn';
import styles from './InventoryPage.module.css';
import { autoUpdateScope, SkillAutoOutcome } from './SkillAutoUpdate';

type Props = Readonly<{
  open: boolean;
  onClose: () => void;
  restoreFocus: () => void;
}>;

function emptyMessage(query: string, enabledOnly: boolean) {
  if (query) return 'Скиллы не найдены.';
  return enabledOnly
    ? 'Автообновления отключены для всех скиллов.'
    : 'Нет скиллов с записанной версией GitHub.';
}

export function SkillAutoManager({ open, onClose, restoreFocus }: Props) {
  const [items, setItems] = useState<SkillAutoItem[] | null>(null);
  const [query, setQuery] = useState('');
  const [enabledOnly, setEnabledOnly] = useState(false);
  const [pending, setPending] = useState<string | null>(null);
  const [readFailed, setReadFailed] = useState(false);
  const [writeFailed, setWriteFailed] = useState(false);
  const search = useRef<HTMLInputElement>(null);
  const saving = useRef(false);
  const generation = useRef(0);

  useEffect(() => {
    if (!open) return;
    let active = true;
    async function poll() {
      if (saving.current) return;
      const turn = ++generation.current;
      try {
        const next = await listSkillAutoUpdates();
        if (!active || turn !== generation.current) return;
        setItems(next);
        setReadFailed(false);
      } catch {
        if (active && turn === generation.current) setReadFailed(true);
      }
    }
    void poll();
    const timer = window.setInterval(() => {
      void poll();
    }, 5000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [open]);

  async function change(
    item: SkillAutoItem,
    control: HTMLButtonElement | null,
  ) {
    if (saving.current || (!item.enabled && !item.reference)) return;
    saving.current = true;
    generation.current++;
    setPending(item.source);
    setWriteFailed(false);
    try {
      if (item.enabled) {
        await setSkillAutoUpdate({
          type: 'disable',
          source: item.source,
          id: null,
        });
      } else if (item.reference) {
        await setSkillAutoUpdate({ type: 'enable', reference: item.reference });
      }
      const next = await listSkillAutoUpdates();
      if (
        item.enabled &&
        (enabledOnly || !item.reference) &&
        control &&
        document.activeElement === control
      )
        search.current?.focus();
      setItems(next);
    } catch {
      setWriteFailed(true);
    } finally {
      saving.current = false;
      setPending(null);
    }
  }

  const filter = query.trim().toLowerCase();
  const enabledCount = items?.filter(({ enabled }) => enabled).length;
  const shown = items
    ?.filter(
      ({ enabled, name, repository }) =>
        (enabled || !enabledOnly) &&
        `${name} ${repository}`.toLowerCase().includes(filter),
    )
    .sort(
      (a, b) =>
        a.name.localeCompare(b.name) ||
        a.repository.localeCompare(b.repository),
    );

  return (
    <Sheet
      open={open}
      onOpenChange={(next) => {
        if (!next) onClose();
      }}
    >
      <SheetContent
        className={[styles.inspector, styles.autoManager].join(' ')}
        showCloseButton={false}
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          search.current?.focus();
        }}
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          restoreFocus();
        }}
      >
        <SheetHeader className={styles.sourceHeading}>
          <div className={styles.sourceTitle}>
            <SheetTitle>Автообновления</SheetTitle>
            <SheetClose asChild>
              <Button type="button" variant="outline">
                Закрыть
              </Button>
            </SheetClose>
          </div>
          <SheetDescription>
            Проверка раз в сутки, пока работает Toolroom. {autoUpdateScope}
          </SheetDescription>
        </SheetHeader>
        <div className={styles.autoFilters}>
          <Input
            ref={search}
            aria-label="Поиск скиллов с автообновлением"
            placeholder="Скилл или репозиторий"
            value={query}
            onChange={(event) => {
              setQuery(event.currentTarget.value);
            }}
          />
          <Button
            type="button"
            size="sm"
            variant={enabledOnly ? 'secondary' : 'outline'}
            aria-pressed={enabledOnly}
            onClick={() => {
              setEnabledOnly((current) => !current);
            }}
          >
            Включены
            {enabledCount === undefined ? '' : ` (${String(enabledCount)})`}
          </Button>
        </div>
        <section className={styles.autoResults}>
          {readFailed && (
            <p role="alert" className={styles.sourceError}>
              Не удалось загрузить список.
            </p>
          )}
          {writeFailed && (
            <p role="alert" className={styles.sourceError}>
              Не удалось применить настройку. Список обновится автоматически.
            </p>
          )}
          {!shown && !readFailed && <p role="status">Загружаем скиллы…</p>}
          {shown?.length === 0 && (
            <p role="status">{emptyMessage(filter, enabledOnly)}</p>
          )}
          {shown && shown.length > 0 && (
            <ul>
              {shown.map((item) => (
                <li key={item.source}>
                  <div className={styles.autoRow}>
                    <div>
                      <label htmlFor={`auto-${item.source}`}>
                        <strong>{item.name}</strong>
                      </label>
                      <code>{item.repository}</code>
                    </div>
                    <Switch
                      id={`auto-${item.source}`}
                      aria-label={`Автообновление для ${item.name}`}
                      aria-busy={pending === item.source}
                      aria-disabled={pending !== null}
                      checked={item.enabled}
                      onCheckedChange={() => {
                        const focused = document.activeElement;
                        void change(
                          item,
                          focused instanceof HTMLButtonElement ? focused : null,
                        );
                      }}
                    />
                  </div>
                  {item.enabled && (
                    <div className={styles.skillAutoResult}>
                      <span>
                        {item.locations
                          ? `Связанные папки (${String(item.locations)})`
                          : 'Установки не найдены'}
                      </span>
                      <SkillAutoOutcome lastRun={item.lastRun} />
                    </div>
                  )}
                </li>
              ))}
            </ul>
          )}
        </section>
      </SheetContent>
    </Sheet>
  );
}
