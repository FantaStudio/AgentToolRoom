import { useMemo, useState } from 'react';
import type { CatalogueEntry } from '../../../../contracts/catalogue';
import { revisionKey } from '../../../../contracts/skill-management';
import type {
  SkillUpdateReport,
  SkillUpdateResult,
} from '../../../../contracts/skill-management';
import { checkSkillUpdates } from '../../../shared/api';

export const skillFilters = [
  { id: 'all', label: ['Все', 'All'] },
  { id: 'own', label: ['Свои', 'My skills'] },
  { id: 'installed', label: ['Установленные', 'Installed'] },
  { id: 'unknown', label: ['Без источника', 'No known source'] },
] as const;

export type SkillFilter = (typeof skillFilters)[number]['id'];
export type SkillResults = ReadonlyMap<string, SkillUpdateResult>;

export function skillUpdateFor(entry: CatalogueEntry, updates: SkillResults) {
  const revision =
    entry.skill?.origin === 'installed' ? entry.skill.revision : null;
  const result = updates.get(entry.id);
  return revision &&
    result &&
    revisionKey(revision) === revisionKey(result.revision)
    ? result.state
    : undefined;
}

export function skillCheckCoverage(
  entries: readonly CatalogueEntry[],
  checkedAt: string | undefined,
  updates: SkillResults,
) {
  const candidates = entries.filter(
    ({ skill }) => skill?.origin === 'installed' && skill.revision !== null,
  );
  const incomplete =
    !!checkedAt &&
    candidates.some((entry) => {
      const state = skillUpdateFor(entry, updates);
      return (
        state !== 'available' && state !== 'current' && state !== 'missing'
      );
    });
  return { canCheck: candidates.length > 0, incomplete };
}

export function useSkillUpdates() {
  const [report, setReport] = useState<SkillUpdateReport | null>(null);
  const [checking, setChecking] = useState(false);
  const [failed, setFailed] = useState(false);
  const updates = useMemo(
    () => new Map(report?.results.map((result) => [result.id, result])),
    [report],
  );

  async function check() {
    if (checking) return;
    setChecking(true);
    setFailed(false);
    try {
      setReport(await checkSkillUpdates());
    } catch {
      setFailed(true);
    } finally {
      setChecking(false);
    }
  }

  function acceptCurrent(entry: CatalogueEntry) {
    const revision =
      entry.skill?.origin === 'installed' ? entry.skill.revision : null;
    if (!revision) return;
    setReport((current) => ({
      checkedAt: current?.checkedAt ?? new Date().toISOString(),
      results: [
        ...(current?.results.filter(({ id }) => id !== entry.id) ?? []),
        { id: entry.id, revision, state: 'current' },
      ],
    }));
  }

  return {
    updates,
    checkedAt: report?.checkedAt,
    checking,
    failed,
    check,
    acceptCurrent,
  };
}
