import { CircleArrowDown, Settings2 } from 'lucide-react';
import { useEffect, useId, useRef, useState } from 'react';
import { desktopLocaleSchema } from '../../contracts/desktop-preferences';
import type { DesktopLocale } from '../../contracts/desktop-preferences';
import type { LaunchAtLogin } from '../../contracts/launch-at-login';
import { getLaunchAtLogin, setLaunchAtLogin } from '../shared/api';
import { useLocale, useText } from '../shared/i18n';
import {
  Button,
  SelectField,
  Sheet,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  Switch,
} from '../shared/ui/shadcn';
import { AgentIntegrationOption } from './AgentIntegrationOption';
import {
  AppUpdateOption,
  canDownloadUpdate,
  useAppUpdate,
} from './AppUpdateOption';
import { ProjectSupport } from './ProjectSupport';
import styles from './SettingsSheet.module.css';

const stateMessage: Record<LaunchAtLogin, readonly [string, string]> = {
  enabled: ['Автозапуск включён.', 'Launch at login is on.'],
  disabled: ['Автозапуск выключен.', 'Launch at login is off.'],
  'requires-approval': [
    'Разрешите автозапуск в Системных настройках macOS → Основные → Объекты входа и расширения.',
    'Allow launch at login in macOS System Settings → General → Login Items & Extensions.',
  ],
  unavailable: [
    'Система не сообщила состояние автозапуска.',
    'The system did not report the launch at login setting.',
  ],
  unsupported: [
    'Автозапуск недоступен в этой операционной системе.',
    'Launch at login is unavailable on this operating system.',
  ],
  development: [
    'Автозапуск доступен в собранном приложении.',
    'Launch at login is available in the packaged app.',
  ],
};

const locales = [
  { id: 'ru', label: 'Русский' },
  { id: 'en', label: 'English' },
] as const;

function LanguageOption({
  changeLocale,
}: Readonly<{ changeLocale: (locale: DesktopLocale) => Promise<void> }>) {
  const locale = useLocale();
  const text = useText();
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);

  async function change(value: string) {
    const result = desktopLocaleSchema.safeParse(value);
    if (!result.success || saving || result.data === locale) return;
    setSaving(true);
    setFailed(false);
    try {
      await changeLocale(result.data);
    } catch {
      setFailed(true);
    } finally {
      setSaving(false);
    }
  }

  return (
    <section
      className={[styles.option, styles.languageOption].join(' ')}
      aria-busy={saving}
    >
      <SelectField
        label={text('Язык интерфейса', 'Interface language')}
        value={locale}
        options={locales}
        onValueChange={(value) => {
          void change(value);
        }}
      />
      {failed && (
        <p className={styles.error} role="alert">
          {text(
            'Не удалось изменить язык.',
            'Could not change the app language.',
          )}
        </p>
      )}
    </section>
  );
}

function LaunchAtLoginOption() {
  const text = useText();
  const [state, setState] = useState<LaunchAtLogin | null>(null);
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);
  const writing = useRef(false);
  const reads = useRef(0);
  const messageId = useId();

  useEffect(() => {
    let active = true;
    async function refresh() {
      if (writing.current) return;
      const request = ++reads.current;
      const current = await getLaunchAtLogin().catch(
        () => 'unavailable' as const,
      );
      if (active && request === reads.current) setState(current);
    }
    function reload() {
      void refresh();
    }
    reload();
    window.addEventListener('focus', reload);
    return () => {
      active = false;
      window.removeEventListener('focus', reload);
    };
  }, []);

  const canChange =
    state === 'enabled' ||
    state === 'disabled' ||
    state === 'requires-approval';
  async function change(value: boolean) {
    if (writing.current || !canChange) return;
    writing.current = true;
    reads.current++;
    setSaving(true);
    setFailed(false);
    try {
      const next = await setLaunchAtLogin(value);
      setState(next);
      const expected = value
        ? next === 'enabled' || next === 'requires-approval'
        : next === 'disabled';
      setFailed(!expected && next !== 'unavailable');
    } catch {
      setFailed(true);
    } finally {
      writing.current = false;
      setSaving(false);
    }
  }

  const systemMessage = state
    ? text(...stateMessage[state])
    : text('Читаем настройку системы…', 'Reading the system setting…');
  return (
    <section className={styles.option}>
      <label>
        <strong>
          {text('Запускать при входе в систему', 'Launch at login')}
        </strong>
        <Switch
          checked={state === 'enabled' || state === 'requires-approval'}
          aria-describedby={messageId}
          disabled={!canChange}
          aria-disabled={saving || !canChange}
          aria-busy={saving}
          onCheckedChange={(value) => {
            void change(value);
          }}
        />
      </label>
      <output id={messageId}>
        {saving ? text('Сохраняем…', 'Saving…') : systemMessage}
      </output>
      {failed && (
        <p className={styles.error} role="alert">
          {text(
            'Не удалось изменить автозапуск.',
            'Could not change launch at login.',
          )}
        </p>
      )}
    </section>
  );
}

export function SettingsSheet({
  changeLocale,
}: Readonly<{ changeLocale: (locale: DesktopLocale) => Promise<void> }>) {
  const text = useText();
  const [open, setOpen] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const updateHeading = useRef<HTMLHeadingElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const updates = useAppUpdate();
  const hasUpdate =
    canDownloadUpdate(updates.snapshot) ||
    updates.snapshot?.status === 'ready' ||
    updates.snapshot?.status === 'downloading';
  const TriggerIcon = hasUpdate ? CircleArrowDown : Settings2;

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <Button
        ref={trigger}
        className={styles.trigger}
        type="button"
        variant={hasUpdate ? 'secondary' : 'outline'}
        aria-haspopup="dialog"
        aria-label={
          hasUpdate
            ? text(
                'Обновление приложения — открыть настройки',
                'App update — open settings',
              )
            : undefined
        }
        onClick={() => {
          setOpen(true);
        }}
      >
        <TriggerIcon aria-hidden="true" />{' '}
        {hasUpdate
          ? text('Обновление', 'Update')
          : text('Настройки', 'Settings')}
      </Button>
      <SheetContent
        className={styles.sheet}
        showCloseButton={false}
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          (hasUpdate ? updateHeading.current : heading.current)?.focus();
        }}
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          trigger.current?.focus({ preventScroll: true });
        }}
      >
        <SheetHeader className={styles.heading}>
          <div>
            <SheetTitle ref={heading} tabIndex={-1}>
              {text('Настройки', 'Settings')}
            </SheetTitle>
            <SheetClose asChild>
              <Button variant="outline" type="button">
                {text('Закрыть', 'Close')}
              </Button>
            </SheetClose>
          </div>
          <SheetDescription>
            {text(
              'Язык, запуск Toolroom, обновления приложения и подключение ИИ-агентов.',
              'Language, startup, app updates, and AI agent connections.',
            )}
          </SheetDescription>
        </SheetHeader>
        <LanguageOption changeLocale={changeLocale} />
        <LaunchAtLoginOption />
        <AppUpdateOption model={updates} headingRef={updateHeading} />
        <AgentIntegrationOption />
        <ProjectSupport />
      </SheetContent>
    </Sheet>
  );
}
