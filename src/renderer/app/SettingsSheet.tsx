import { CircleArrowDown, Settings2 } from 'lucide-react';
import { useEffect, useId, useRef, useState } from 'react';
import type { LaunchAtLogin } from '../../contracts/launch-at-login';
import { getLaunchAtLogin, setLaunchAtLogin } from '../shared/api';
import {
  Button,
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
import styles from './SettingsSheet.module.css';

const stateMessage: Record<LaunchAtLogin, string> = {
  enabled: 'Автозапуск включён.',
  disabled: 'Автозапуск выключен.',
  'requires-approval':
    'Разрешите автозапуск в Системных настройках macOS → Основные → Объекты входа и расширения.',
  unavailable: 'Система не сообщила состояние автозапуска.',
  unsupported: 'Автозапуск недоступен в этой операционной системе.',
  development: 'Автозапуск доступен в собранном приложении.',
};

function LaunchAtLoginOption() {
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
    ? stateMessage[state]
    : 'Читаем настройку системы…';
  return (
    <section className={styles.option}>
      <label>
        <strong>Запускать при входе в систему</strong>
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
      <output id={messageId}>{saving ? 'Сохраняем…' : systemMessage}</output>
      {failed && (
        <p className={styles.error} role="alert">
          Не удалось изменить автозапуск.
        </p>
      )}
    </section>
  );
}

export function SettingsSheet() {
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
          hasUpdate ? 'Обновление приложения — открыть настройки' : undefined
        }
        onClick={() => {
          setOpen(true);
        }}
      >
        <TriggerIcon aria-hidden="true" />{' '}
        {hasUpdate ? 'Обновление' : 'Настройки'}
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
              Настройки
            </SheetTitle>
            <SheetClose asChild>
              <Button variant="outline" type="button">
                Закрыть
              </Button>
            </SheetClose>
          </div>
          <SheetDescription>
            Запуск Toolroom, обновления приложения и подключение ИИ-агентов.
          </SheetDescription>
        </SheetHeader>
        <LaunchAtLoginOption />
        <AppUpdateOption model={updates} headingRef={updateHeading} />
        <AgentIntegrationOption />
      </SheetContent>
    </Sheet>
  );
}
