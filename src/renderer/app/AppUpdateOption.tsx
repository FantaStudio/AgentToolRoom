import { useEffect, useId, useRef, useState } from 'react';
import type { Ref } from 'react';
import type { AppUpdateSnapshot } from '../../contracts/app-update';
import {
  checkForAppUpdate,
  downloadAppUpdate,
  getAppInfo,
  getAppUpdate,
  installAppUpdate,
  onAppUpdateChanged,
  openAppUpdateRelease,
  setAppUpdateAutomatic,
} from '../shared/api';
import { Button, Switch } from '../shared/ui/shadcn';
import styles from './SettingsSheet.module.css';

const statusMessage: Record<AppUpdateSnapshot['status'], string> = {
  idle: 'Проверка ещё не выполнялась.',
  checking: 'Проверяем наличие обновлений…',
  current: 'Установлена последняя версия.',
  available: 'Доступна новая версия.',
  manual: 'Доступна новая версия для скачивания.',
  downloading: 'Загружаем обновление…',
  ready: 'Обновление готово к установке.',
  error: 'Не удалось обновить приложение. Попробуйте ещё раз.',
};

function updateMessage(snapshot: AppUpdateSnapshot) {
  if (snapshot.platform === 'unsupported') {
    return 'Обновления недоступны в этой сборке.';
  }
  if (canDownloadUpdate(snapshot) && snapshot.version) {
    return `Доступна версия ${snapshot.version}.`;
  }
  return statusMessage[snapshot.status];
}

export function canDownloadUpdate(
  snapshot: AppUpdateSnapshot | null,
): snapshot is AppUpdateSnapshot & { status: 'available' | 'manual' } {
  return snapshot?.status === 'available' || snapshot?.status === 'manual';
}

function isBrowserDownload(snapshot: AppUpdateSnapshot | null) {
  return (
    snapshot?.status === 'manual' ||
    (snapshot?.platform === 'macos' && snapshot.status === 'available')
  );
}

function updateAction(snapshot: AppUpdateSnapshot | null) {
  if (!snapshot) return { label: 'Повторить попытку', request: getAppUpdate };
  if (isBrowserDownload(snapshot)) {
    return {
      label:
        snapshot.platform === 'macos' ? 'Скачать ZIP' : 'Скачать установщик',
      request: installAppUpdate,
    };
  }
  if (snapshot.platform === 'windows') {
    if (snapshot.status === 'available' || snapshot.status === 'downloading') {
      return { label: 'Скачать обновление', request: downloadAppUpdate };
    }
    if (snapshot.status === 'ready') {
      return { label: 'Установить и перезапустить', request: installAppUpdate };
    }
  }
  return { label: 'Проверить обновления', request: checkForAppUpdate };
}

export function useAppUpdate() {
  const [snapshot, setSnapshot] = useState<AppUpdateSnapshot | null>(null);
  const [failed, setFailed] = useState(false);
  const [pending, setPending] = useState(false);
  const busy = useRef(false);
  const generation = useRef(0);

  useEffect(() => {
    let active = true;
    const unsubscribe = onAppUpdateChanged((next) => {
      generation.current++;
      setSnapshot(next);
      setFailed(false);
    });
    const request = generation.current;
    void getAppUpdate().then(
      (next) => {
        if (active && generation.current === request) setSnapshot(next);
      },
      () => {
        if (active && generation.current === request) setFailed(true);
      },
    );
    return () => {
      active = false;
      unsubscribe?.();
    };
  }, []);

  async function run(request: () => Promise<AppUpdateSnapshot>) {
    if (busy.current) return;
    busy.current = true;
    const revision = ++generation.current;
    setPending(true);
    setFailed(false);
    try {
      const next = await request();
      if (generation.current === revision) setSnapshot(next);
    } catch {
      if (generation.current === revision) setFailed(true);
    } finally {
      busy.current = false;
      setPending(false);
    }
  }

  return { snapshot, failed, pending, run };
}

function updateClick(
  working: boolean,
  run: ReturnType<typeof useAppUpdate>['run'],
  request: () => Promise<AppUpdateSnapshot>,
) {
  if (working) return undefined;
  return () => {
    void run(request);
  };
}

function AppUpdateActions({
  model: { snapshot, failed, pending, run },
  working,
  messageId,
}: Readonly<{
  model: ReturnType<typeof useAppUpdate>;
  working: boolean;
  messageId: string;
}>) {
  const action = updateAction(snapshot);
  const showAction = snapshot
    ? snapshot.platform !== 'unsupported'
    : failed || pending;
  const browserDownload = isBrowserDownload(snapshot);
  const showCheck =
    showAction && (browserDownload || action.request === checkForAppUpdate);
  return (
    <div className={styles.updateActions}>
      {showAction && action.request !== checkForAppUpdate && (
        <Button
          type="button"
          size="sm"
          variant="outline"
          aria-describedby={messageId}
          aria-disabled={working}
          onClick={updateClick(working, run, action.request)}
        >
          {action.label}
        </Button>
      )}
      {browserDownload && (
        <Button
          type="button"
          size="sm"
          variant="link"
          aria-disabled={working}
          onClick={updateClick(working, run, openAppUpdateRelease)}
        >
          Страница релиза
        </Button>
      )}
      {showCheck && (
        <Button
          type="button"
          size="sm"
          variant={browserDownload ? 'link' : 'outline'}
          aria-label={
            browserDownload ? 'Проверить обновления снова' : undefined
          }
          aria-describedby={messageId}
          aria-disabled={working}
          onClick={updateClick(working, run, checkForAppUpdate)}
        >
          {browserDownload ? 'Проверить' : 'Проверить обновления'}
        </Button>
      )}
    </div>
  );
}

export function AppUpdateOption({
  model,
  headingRef,
}: Readonly<{
  model: ReturnType<typeof useAppUpdate>;
  headingRef: Ref<HTMLHeadingElement>;
}>) {
  const { snapshot, failed, pending, run } = model;
  const [currentVersion, setCurrentVersion] = useState<string>();
  const titleId = useId();
  const messageId = useId();
  useEffect(() => {
    let active = true;
    void getAppInfo().then(
      ({ version }) => {
        if (active) setCurrentVersion(version);
      },
      () => undefined,
    );
    return () => {
      active = false;
    };
  }, []);

  const supported = snapshot !== null && snapshot.platform !== 'unsupported';
  const working =
    pending ||
    snapshot?.status === 'checking' ||
    snapshot?.status === 'downloading';
  const errored = failed || snapshot?.status === 'error';
  let message = snapshot
    ? updateMessage(snapshot)
    : 'Загружаем состояние обновлений…';
  if (failed) message = 'Не удалось выполнить действие. Попробуйте ещё раз.';

  return (
    <section
      className={[styles.option, styles.updateOption].join(' ')}
      aria-labelledby={titleId}
    >
      <h3 id={titleId} ref={headingRef} tabIndex={-1}>
        Обновления приложения
      </h3>
      <p>
        Установленная версия: <strong>{currentVersion ?? '—'}</strong>
      </p>
      <output id={messageId} className={errored ? styles.error : undefined}>
        {message}
      </output>
      <div className={styles.updateControls}>
        {supported && (
          <label>
            <strong>Автоматически проверять обновления</strong>
            <Switch
              checked={snapshot.automatic}
              aria-disabled={pending}
              onCheckedChange={(automatic) => {
                void run(() => setAppUpdateAutomatic(automatic));
              }}
            />
          </label>
        )}
        <AppUpdateActions
          model={model}
          working={working}
          messageId={messageId}
        />
        {snapshot?.platform === 'macos' && (
          <p>Распакуйте ZIP и замените Agent Toolroom в «Программах».</p>
        )}
      </div>
    </section>
  );
}
