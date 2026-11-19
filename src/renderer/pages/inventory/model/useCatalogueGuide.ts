import { useEffect, useState } from 'react';
import {
  dismissCatalogueGuide,
  shouldShowCatalogueGuide,
} from '../../../shared/api';

export type GuideStep = 'project' | 'editor';

export function useCatalogueGuide() {
  const [step, setStep] = useState<GuideStep | null>(null);

  useEffect(() => {
    let active = true;
    void shouldShowCatalogueGuide()
      .then((visible) => {
        if (active && visible) setStep('project');
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);

  return {
    step,
    advance: () => {
      setStep((current) => (current === 'project' ? 'editor' : current));
    },
    dismiss: () => {
      setStep(null);
      void dismissCatalogueGuide().catch(() => undefined);
    },
  };
}
