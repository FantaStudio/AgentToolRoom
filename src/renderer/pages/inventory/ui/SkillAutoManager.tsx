import { Clock3 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { SkillAutoItem } from '../../../../contracts/skill-auto';
import {
  SkillAutoProgress,
  useSkillAutoOverview,
} from '../../../features/skill-auto-updates';
import { listSkillAutoUpdates, setSkillAutoUpdate } from '../../../shared/api';
import {
  Badge,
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

function emptyMessage(query: string, enabledOnly: boolean) {
  if (query) return 'Скиллы не найдены.';
  return enabledOnly
    ? 'Автообновления отключены для всех скиллов.'
    : 'Нет скиллов с записанной версией GitHub.';
}

function displayKey({ name, repository }: SkillAutoItem) {
  return `${name.toLowerCase()}\0${repository.toLowerCase()}`;
}

function matchingLabels(items: SkillAutoItem[]) {
  const seen = new Set<string>();
  const repeated = new Set<string>();
  for (const item of items) {
    const key = displayKey(item);
    if (seen.has(key)) repeated.add(key);
    seen.add(key);
  }
  return repeated;
}

function AutoSubscription({
  item,
  repeated,
  pending,
  onChange,
}: Readonly<{
  item: SkillAutoItem;
  repeated: boolean;
  pending: string | null;
  onChange: (item: SkillAutoItem, control: HTMLButtonElement | null) => void;
}>) {
  const sourceLabel = repeated
    ? `${item.repository}/${item.path} (${item.ref ?? 'HEAD'})`
    : item.repository;
  const control = useRef<HTMLButtonElement>(null);

  return (
    <li>
      <div className={styles.autoRow}>
        <div>
          <label htmlFor={`auto-${item.source}`}>
            <strong>{item.name}</strong>
          </label>
          <code>{sourceLabel}</code>
        </div>
        <Switch
          ref={control}
          id={`auto-${item.source}`}
          aria-label={`Автообновление для ${item.name}, ${sourceLabel}`}
          aria-busy={pending === item.source}
          aria-disabled={pending !== null}
          checked={item.enabled}
          onCheckedChange={() => {
            onChange(item, control.current);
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
          <SkillAutoOutcome
            lastRun={item.lastRun}
            nextCheckAt={item.nextCheckAt}
          />
        </div>
      )}
    </li>
  );
}

export function SkillAutoManager() {
  const overview = useSkillAutoOverview();
  const activity = overview?.activity;
  const finished =
    activity?.stage.phase === 'finished' ? activity.source : null;
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<SkillAutoItem[] | null>(null);
  const [query, setQuery] = useState('');
  const [enabledOnly, setEnabledOnly] = useState(false);
  const [pending, setPending] = useState<string | null>(null);
  const [readFailed, setReadFailed] = useState(false);
  const [writeFailed, setWriteFailed] = useState(false);
  const search = useRef<HTMLInputElement>(null);
  const enabledFilter = useRef<HTMLButtonElement>(null);
  const launcher = useRef<HTMLButtonElement>(null);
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
  }, [open, finished]);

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
        await setSkillAutoUpdate({
          type: 'enable',
          source: item.source,
          reference: item.reference,
        });
      }
      const next = await listSkillAutoUpdates();
      const willHide =
        item.enabled && enabledFilter.current?.ariaPressed === 'true';
      if (
        control &&
        document.activeElement === control &&
        (willHide || !next.some(({ source }) => source === item.source))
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
  const repeated = matchingLabels(items ?? []);
  const shown = items
    ?.filter(
      ({ enabled, name, repository, path, ref }) =>
        (enabled || !enabledOnly) &&
        `${name} ${repository}/${path} ${ref ?? ''}`
          .toLowerCase()
          .includes(filter),
    )
    .sort(
      (a, b) =>
        a.name.localeCompare(b.name) ||
        a.repository.localeCompare(b.repository),
    );

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <Button
        type="button"
        variant="outline"
        ref={launcher}
        aria-haspopup="dialog"
        aria-label={
          overview
            ? `Автообновления, включено ${String(overview.enabledCount)}`
            : 'Автообновления'
        }
        onClick={() => {
          setOpen(true);
        }}
      >
        <Clock3 aria-hidden="true" /> Автообновления
        {overview && (
          <Badge variant="secondary" aria-hidden="true">
            {overview.enabledCount}
          </Badge>
        )}
      </Button>
      <SheetContent
        className={[styles.inspector, styles.autoManager].join(' ')}
        showCloseButton={false}
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          search.current?.focus();
        }}
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          launcher.current?.focus({ preventScroll: true });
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
          <SkillAutoProgress
            activity={
              activity && activity.stage.phase !== 'finished' ? activity : null
            }
          />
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
            ref={enabledFilter}
            size="sm"
            variant={enabledOnly ? 'secondary' : 'outline'}
            aria-pressed={enabledOnly}
            onClick={() => {
              setEnabledOnly((current) => !current);
            }}
          >
            Включены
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
          {!shown && !readFailed && <output>Загружаем скиллы…</output>}
          {shown?.length === 0 && (
            <output>{emptyMessage(filter, enabledOnly)}</output>
          )}
          {shown && shown.length > 0 && (
            <ul>
              {shown.map((item) => (
                <AutoSubscription
                  key={item.source}
                  item={item}
                  repeated={repeated.has(displayKey(item))}
                  pending={pending}
                  onChange={(next, control) => {
                    void change(next, control);
                  }}
                />
              ))}
            </ul>
          )}
        </section>
      </SheetContent>
    </Sheet>
  );
}
