import { useEffect, useState } from 'react';
import {
  dismissCatalogueGuide,
  shouldShowCatalogueGuide,
} from '../../../shared/api';

export function useCatalogueGuide() {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    let active = true;
    void shouldShowCatalogueGuide()
      .then((visible) => {
        if (active && visible) setOpen(true);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);

  function changeOpen(next: boolean) {
    setOpen(next);
    if (!next) void dismissCatalogueGuide().catch(() => undefined);
  }

  return { open, changeOpen };
}
