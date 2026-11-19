import { useEffect, useState } from 'react';
import type { CatalogueSnapshot } from '../../../../contracts/catalogue';
import {
  attachCatalogueProject,
  getCatalogue,
  refreshCatalogue,
} from '../../../shared/api';

type Action = 'refresh' | 'attach';

const refreshInterval = 30_000;
const scanFailed = 'Не удалось прочитать каталог. Повторите проверку.';

function errorMessage(error: unknown) {
  if (
    error instanceof Error &&
    error.message.includes('CATALOGUE_PROJECT_LIMIT')
  ) {
    return 'Достигнут предел подключённых папок проекта.';
  }
  return scanFailed;
}

export function useCatalogue() {
  const [snapshot, setSnapshot] = useState<CatalogueSnapshot | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [action, setAction] = useState<Action | null>(null);

  function accept(next: CatalogueSnapshot) {
    setSnapshot((current) =>
      !current || current.scannedAt <= next.scannedAt ? next : current,
    );
    setError(null);
  }

  useEffect(() => {
    let active = true;
    async function poll() {
      try {
        const next = await getCatalogue();
        if (active) accept(next);
      } catch {
        if (active) setError(scanFailed);
      }
    }

    void poll();
    const timer = window.setInterval(() => {
      void poll();
    }, refreshInterval);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, []);

  async function update(next: Action) {
    setAction(next);
    try {
      const result = await (next === 'attach'
        ? attachCatalogueProject()
        : refreshCatalogue());
      if (result) accept(result);
    } catch (error_) {
      setError(errorMessage(error_));
    } finally {
      setAction(null);
    }
  }

  return { snapshot, error, action, update };
}
