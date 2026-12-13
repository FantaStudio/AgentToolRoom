import { useEffect, useRef, useState } from 'react';
import type { DesktopPreferences } from '../../contracts/desktop-preferences';
import { getDesktopPreferences } from '../shared/api';

const defaults: DesktopPreferences = { locale: 'ru', supportVisible: false };

export function useDesktopPreferences() {
  const [preferences, setPreferences] = useState<DesktopPreferences | null>(
    null,
  );
  const revision = useRef(0);
  const pendingWrites = useRef(0);
  const writes = useRef<Promise<void> | null>(null);

  useEffect(() => {
    let active = true;
    function refresh() {
      if (pendingWrites.current > 0) return;
      const request = ++revision.current;
      void getDesktopPreferences().then(
        (snapshot) => {
          if (active && request === revision.current) setPreferences(snapshot);
        },
        () => {
          if (active && request === revision.current) {
            setPreferences((current) => current ?? defaults);
          }
        },
      );
    }
    refresh();
    window.addEventListener('focus', refresh);
    return () => {
      active = false;
      window.removeEventListener('focus', refresh);
    };
  }, []);

  async function change(request: () => Promise<DesktopPreferences>) {
    pendingWrites.current++;
    revision.current++;
    const operation = writes.current?.then(request) ?? request();
    writes.current = operation.then(
      () => undefined,
      () => undefined,
    );
    try {
      setPreferences(await operation);
    } finally {
      pendingWrites.current--;
    }
  }

  return { preferences, change };
}
