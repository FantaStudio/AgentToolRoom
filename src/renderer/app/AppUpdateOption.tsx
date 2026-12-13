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
import { useText } from '../shared/i18n';
import type { Text } from '../shared/i18n';
import { Button, Switch } from '../shared/ui/shadcn';
import styles from './SettingsSheet.module.css';

const statusMessage: Record<
  AppUpdateSnapshot['status'],
  readonly [string, string]
> = {
  idle: ['Проверка ещё не выполнялась.', 'No update check yet.'],
  checking: ['Проверяем наличие обновлений…', 'Checking for updates…'],
  current: ['Установлена последняя версия.', 'You have the latest version.'],
  available: ['Доступна новая версия.', 'An update is available.'],
  manual: [
    'Доступна новая версия для скачивания.',
    'An update is available to download.',
  ],
  downloading: ['Загружаем обновление…', 'Downloading the update…'],
  ready: ['Обновление готово к установке.', 'The update is ready to install.'],
  error: [
    'Не удалось обновить приложение. Попробуйте ещё раз.',
    'Could not update the app. Try again.',
  ],
};

function updateMessage(snapshot: AppUpdateSnapshot, text: Text) {
  if (snapshot.platform === 'unsupported') {
    return text(
      'Обновления недоступны в этой сборке.',
      'Updates are unavailable in this build.',
    );
  }
  if (canDownloadUpdate(snapshot) && snapshot.version) {
    return text(
      `Доступна версия ${snapshot.version}.`,
      `Version ${snapshot.version} is available.`,
    );
  }
  return text(...statusMessage[snapshot.status]);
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

function updateAction(snapshot: AppUpdateSnapshot | null, text: Text) {
  if (!snapshot)
    return {
      label: text('Повторить попытку', 'Try again'),
      request: getAppUpdate,
    };
  if (isBrowserDownload(snapshot)) {
    return {
      label:
        snapshot.platform === 'macos'
          ? text('Скачать ZIP', 'Download ZIP')
          : text('Скачать установщик', 'Download installer'),
      request: installAppUpdate,
    };
  }
  if (snapshot.platform === 'windows') {
    if (snapshot.status === 'available' || snapshot.status === 'downloading') {
      return {
        label: text('Скачать обновление', 'Download update'),
        request: downloadAppUpdate,
      };
    }
    if (snapshot.status === 'ready') {
      return {
        label: text('Установить и перезапустить', 'Install and restart'),
        request: installAppUpdate,
      };
    }
  }
  return {
    label: text('Проверить обновления', 'Check for updates'),
    request: checkForAppUpdate,
  };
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
  const text = useText();
  const action = updateAction(snapshot, text);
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
          {text('Страница релиза', 'Release page')}
        </Button>
      )}
      {showCheck && (
        <Button
          type="button"
          size="sm"
          variant={browserDownload ? 'link' : 'outline'}
          aria-label={
            browserDownload
              ? text('Проверить обновления снова', 'Check for updates again')
              : undefined
          }
          aria-describedby={messageId}
          aria-disabled={working}
          onClick={updateClick(working, run, checkForAppUpdate)}
        >
          {browserDownload
            ? text('Проверить', 'Check')
            : text('Проверить обновления', 'Check for updates')}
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
  const text = useText();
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
    ? updateMessage(snapshot, text)
    : text('Загружаем состояние обновлений…', 'Loading update status…');
  if (failed)
    message = text(
      'Не удалось выполнить действие. Попробуйте ещё раз.',
      'Could not complete the action. Try again.',
    );

  return (
    <section
      className={[styles.option, styles.updateOption].join(' ')}
      aria-labelledby={titleId}
    >
      <h3 id={titleId} ref={headingRef} tabIndex={-1}>
        {text('Обновления приложения', 'App updates')}
      </h3>
      <p>
        {text('Установленная версия:', 'Installed version:')}{' '}
        <strong>{currentVersion ?? '—'}</strong>
      </p>
      <output id={messageId} className={errored ? styles.error : undefined}>
        {message}
      </output>
      <div className={styles.updateControls}>
        {supported && (
          <label>
            <strong>
              {text(
                'Автоматически проверять обновления',
                'Check for updates automatically',
              )}
            </strong>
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
          <p>
            {text(
              'Распакуйте ZIP и замените Agent Toolroom в «Программах».',
              'Unzip the archive and replace Agent Toolroom in Applications.',
            )}
          </p>
        )}
      </div>
    </section>
  );
}
