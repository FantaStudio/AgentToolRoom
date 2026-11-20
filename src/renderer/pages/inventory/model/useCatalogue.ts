import { useEffect, useState } from 'react';
import type {
  CatalogueFileRef,
  CatalogueSnapshot,
  SourceSelection,
} from '../../../../contracts/catalogue';
import type {
  SkillActionResult,
  SkillDestination,
} from '../../../../contracts/skill-actions';
import {
  attachCatalogueProject,
  chooseCatalogueSource,
  copySkill,
  getCatalogue,
  markOwnSkill,
  onSkillAutoCatalogueChanged,
  refreshCatalogue,
  removeCatalogueSource,
  trashSkillFiles,
  updateSkill,
} from '../../../shared/api';

export type CatalogueAction = 'refresh' | 'attach' | 'source' | 'skill';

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

function sourceErrorMessage(error: unknown) {
  const message = error instanceof Error ? error.message : '';
  if (message.includes('CATALOGUE_INVALID_SOURCE'))
    return 'Выберите папку или файл настроек с именем, которое использует этот провайдер.';
  if (message.includes('CATALOGUE_SOURCE_LIMIT'))
    return 'Достигнут предел дополнительных источников.';
  return 'Не удалось обновить источник. Повторите попытку.';
}

export function useCatalogue() {
  const [snapshot, setSnapshot] = useState<CatalogueSnapshot | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [action, setAction] = useState<CatalogueAction | null>(null);
  const [sourceError, setSourceError] = useState<string | null>(null);
  const [skillError, setSkillError] = useState<string | null>(null);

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
    const unsubscribe = onSkillAutoCatalogueChanged(() => {
      void poll();
    });
    const timer = window.setInterval(() => {
      void poll();
    }, refreshInterval);
    return () => {
      active = false;
      window.clearInterval(timer);
      unsubscribe?.();
    };
  }, []);

  async function update(
    next: CatalogueAction,
    read: () => Promise<CatalogueSnapshot | null>,
  ) {
    setAction(next);
    if (next === 'source') setSourceError(null);
    if (next === 'skill') setSkillError(null);
    try {
      const result = await read();
      if (!result) return false;
      accept(result);
      return true;
    } catch (error_) {
      if (next === 'source') setSourceError(sourceErrorMessage(error_));
      else if (next === 'skill')
        setSkillError('Не удалось сохранить отметку скилла.');
      else setError(errorMessage(error_));
      return false;
    } finally {
      setAction(null);
    }
  }

  async function removeSkills(references: CatalogueFileRef[]) {
    const report = await trashSkillFiles(references);
    if (report.snapshot) accept(report.snapshot);
    return report;
  }

  async function changeSkill(
    perform: () => Promise<SkillActionResult>,
  ): Promise<SkillActionResult> {
    setAction('skill');
    try {
      const result = await perform();
      if (result.snapshot) accept(result.snapshot);
      return result;
    } catch {
      return { state: 'failed', snapshot: null, backupPath: null };
    } finally {
      setAction(null);
    }
  }

  return {
    snapshot,
    error,
    action,
    sourceError,
    skillError,
    refresh: () => update('refresh', refreshCatalogue),
    attach: () => update('attach', attachCatalogueProject),
    chooseSource: (selection: SourceSelection) =>
      update('source', () => chooseCatalogueSource(selection)),
    removeSource: (id: number) =>
      update('source', () => removeCatalogueSource(id)),
    markSkill: (id: string, own: boolean) =>
      update('skill', () => markOwnSkill(id, own)),
    copySkill: (reference: CatalogueFileRef, target: SkillDestination) =>
      changeSkill(() => copySkill(reference, target)),
    updateSkill: (reference: CatalogueFileRef) =>
      changeSkill(() => updateSkill(reference)),
    removeSkills,
  };
}
