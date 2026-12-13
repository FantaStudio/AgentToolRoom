import { Clock3 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { SkillAutoItem } from '../../../../contracts/skill-auto';
import {
  SkillAutoProgress,
  useSkillAutoOverview,
} from '../../../features/skill-auto-updates';
import { useText } from '../../../shared/i18n';
import type { Text } from '../../../shared/i18n';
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

function emptyMessage(query: string, enabledOnly: boolean, text: Text) {
  if (query) return text('Скиллы не найдены.', 'No skills found.');
  return enabledOnly
    ? text(
        'Автообновления отключены для всех скиллов.',
        'Automatic updates are off for all skills.',
      )
    : text(
        'Нет скиллов с записанной версией GitHub.',
        'No skills have a recorded GitHub version.',
      );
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
  const text = useText();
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
          aria-label={text(
            `Автообновление для ${item.name}, ${sourceLabel}`,
            `Automatic updates for ${item.name}, ${sourceLabel}`,
          )}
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
              ? text(
                  `Связанные папки (${String(item.locations)})`,
                  `Linked folders (${String(item.locations)})`,
                )
              : text('Установки не найдены', 'No installations found')}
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
  const text = useText();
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
            ? text(
                `Автообновления, включено ${String(overview.enabledCount)}`,
                `Automatic updates, enabled for ${String(overview.enabledCount)}`,
              )
            : text('Автообновления', 'Automatic updates')
        }
        onClick={() => {
          setOpen(true);
        }}
      >
        <Clock3 aria-hidden="true" />
        {text(' Автообновления', ' Automatic updates')}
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
            <SheetTitle>
              {text('Автообновления', 'Automatic updates')}
            </SheetTitle>
            <SheetClose asChild>
              <Button type="button" variant="outline">
                {text('Закрыть', 'Close')}
              </Button>
            </SheetClose>
          </div>
          <SheetDescription>
            {text(
              'Проверка раз в сутки, пока работает Toolroom.',
              'Toolroom checks once a day while it is running.',
            )}{' '}
            {autoUpdateScope(text)}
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
            aria-label={text(
              'Поиск скиллов с автообновлением',
              'Search skills with automatic updates',
            )}
            placeholder={text('Скилл или репозиторий', 'Skill or repository')}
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
            {text('Включены', 'Enabled')}
          </Button>
        </div>
        <section className={styles.autoResults}>
          {readFailed && (
            <p role="alert" className={styles.sourceError}>
              {text('Не удалось загрузить список.', 'Could not load the list.')}
            </p>
          )}
          {writeFailed && (
            <p role="alert" className={styles.sourceError}>
              {text(
                'Не удалось применить настройку. Список обновится автоматически.',
                'Could not apply the setting. The list will refresh automatically.',
              )}
            </p>
          )}
          {!shown && !readFailed && (
            <output>{text('Загружаем скиллы…', 'Loading skills…')}</output>
          )}
          {shown?.length === 0 && (
            <output>{emptyMessage(filter, enabledOnly, text)}</output>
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
