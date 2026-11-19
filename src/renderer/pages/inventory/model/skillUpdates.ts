import { useMemo, useState } from 'react';
import type { CatalogueEntry } from '../../../../contracts/catalogue';
import { revisionKey } from '../../../../contracts/skill-management';
import type {
  SkillUpdateReport,
  SkillUpdateResult,
} from '../../../../contracts/skill-management';
import { checkSkillUpdates } from '../../../shared/api';

export const skillFilters = [
  { id: 'all', label: 'Все скиллы' },
  { id: 'own', label: 'Свои' },
  { id: 'installed', label: 'Установленные' },
  { id: 'unknown', label: 'Неизвестный источник' },
  { id: 'available', label: 'С обновлениями' },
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

export function matchesSkill(
  entry: CatalogueEntry,
  filter: SkillFilter,
  updates: SkillResults,
) {
  if (filter === 'all') return true;
  if (filter === 'available')
    return skillUpdateFor(entry, updates) === 'available';
  return entry.skill?.origin === filter;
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

  return { updates, checkedAt: report?.checkedAt, checking, failed, check };
}
