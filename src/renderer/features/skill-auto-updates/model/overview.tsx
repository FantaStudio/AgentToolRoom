import { createContext, useContext, useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import type { SkillAutoOverview } from '../../../../contracts/skill-auto';
import {
  getSkillAutoOverview,
  onSkillAutoOverviewChanged,
} from '../../../shared/api';

const OverviewContext = createContext<SkillAutoOverview | null>(null);

export function SkillAutoOverviewProvider({
  children,
}: Readonly<{ children: ReactNode }>) {
  const [overview, setOverview] = useState<SkillAutoOverview | null>(null);

  useEffect(() => {
    let active = true;
    let request = 0;
    async function refresh() {
      const current = ++request;
      const result = await getSkillAutoOverview().catch(() => null);
      if (active && current === request) setOverview(result);
    }
    function reload() {
      void refresh();
    }
    const unsubscribe = onSkillAutoOverviewChanged(reload);
    reload();
    return () => {
      active = false;
      unsubscribe?.();
    };
  }, []);

  return <OverviewContext value={overview}>{children}</OverviewContext>;
}

export function useSkillAutoOverview() {
  return useContext(OverviewContext);
}
