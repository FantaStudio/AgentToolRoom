import { useEffect, useId, useRef, useState } from 'react';
import type { AppUpdateSnapshot } from '../../contracts/app-update';
import {
  checkForAppUpdate,
  downloadAppUpdate,
  getAppInfo,
  getAppUpdate,
  installAppUpdate,
  onAppUpdateChanged,
  setAppUpdateAutomatic,
} from '../shared/api';
import { Button, Switch } from '../shared/ui/shadcn';
import styles from './SettingsSheet.module.css';

const statusMessage: Record<AppUpdateSnapshot['status'], string> = {
  idle: 'Проверка ещё не выполнялась.',
  busy: 'Проверка уже идёт. Повторите чуть позже.',
  checking: 'Проверяем наличие обновлений…',
  current: 'Установлена последняя версия.',
  available: 'Доступна новая версия.',
  downloading: 'Загружаем обновление…',
  ready: 'Обновление готово к установке.',
  error: 'Не удалось обновить приложение. Попробуйте ещё раз.',
};

function updateMessage(snapshot: AppUpdateSnapshot) {
  if (snapshot.platform === 'unsupported') {
    return 'Обновления недоступны в этой сборке.';
  }
  if (snapshot.platform === 'macos' && snapshot.status === 'idle') {
    return 'Проверка откроется в отдельном окне.';
  }
  if (snapshot.status === 'available' && snapshot.version) {
    return `Доступна версия ${snapshot.version}.`;
  }
  return statusMessage[snapshot.status];
}

function updateAction(snapshot: AppUpdateSnapshot | null) {
  if (!snapshot) return { label: 'Повторить попытку', request: getAppUpdate };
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

export function AppUpdateOption() {
  const [snapshot, setSnapshot] = useState<AppUpdateSnapshot | null>(null);
  const [currentVersion, setCurrentVersion] = useState<string>();
  const [failed, setFailed] = useState(false);
  const [pending, setPending] = useState(false);
  const busy = useRef(false);
  const generation = useRef(0);
  const titleId = useId();
  const messageId = useId();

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
    void getAppInfo().then(
      ({ version }) => {
        if (active) setCurrentVersion(version);
      },
      () => undefined,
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

  const supported = snapshot !== null && snapshot.platform !== 'unsupported';
  const working =
    pending ||
    snapshot?.status === 'checking' ||
    snapshot?.status === 'downloading';
  const errored = failed || snapshot?.status === 'error';
  const action = updateAction(snapshot);
  let message = snapshot
    ? updateMessage(snapshot)
    : 'Загружаем состояние обновлений…';
  if (failed) message = 'Не удалось выполнить действие. Попробуйте ещё раз.';

  return (
    <section
      className={[styles.option, styles.updateOption].join(' ')}
      aria-labelledby={titleId}
    >
      <h3 id={titleId}>Обновления приложения</h3>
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
                if (!busy.current) {
                  void run(() => setAppUpdateAutomatic(automatic));
                }
              }}
            />
          </label>
        )}
        {(supported || (!snapshot && (failed || pending))) && (
          <Button
            type="button"
            size="sm"
            variant="outline"
            aria-describedby={messageId}
            aria-disabled={working}
            onClick={() => {
              if (!working) void run(action.request);
            }}
          >
            {action.label}
          </Button>
        )}
      </div>
    </section>
  );
}
