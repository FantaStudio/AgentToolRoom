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
import { useText } from '../../../shared/i18n';

export type CatalogueAction = 'refresh' | 'attach' | 'source' | 'skill';

const refreshInterval = 30_000;
const catalogueErrors = {
  scan: [
    'Не удалось прочитать каталог. Повторите проверку.',
    'Could not read the catalogue. Try again.',
  ],
  projectLimit: [
    'Достигнут предел подключённых папок проекта.',
    'The project folder limit has been reached.',
  ],
  invalidSource: [
    'Выберите папку или файл настроек с именем, которое использует этот провайдер.',
    'Choose a folder or a settings file that uses this provider’s filename.',
  ],
  sourceLimit: [
    'Достигнут предел дополнительных источников.',
    'The additional source limit has been reached.',
  ],
  source: [
    'Не удалось обновить источник. Повторите попытку.',
    'Could not update the source. Try again.',
  ],
} as const;

function catalogueError(error: unknown) {
  if (
    error instanceof Error &&
    error.message.includes('CATALOGUE_PROJECT_LIMIT')
  ) {
    return 'projectLimit';
  }
  return 'scan';
}

function sourceUpdateError(error: unknown) {
  const message = error instanceof Error ? error.message : '';
  if (message.includes('CATALOGUE_INVALID_SOURCE')) return 'invalidSource';
  if (message.includes('CATALOGUE_SOURCE_LIMIT')) return 'sourceLimit';
  return 'source';
}

export function useCatalogue() {
  const text = useText();
  const [snapshot, setSnapshot] = useState<CatalogueSnapshot | null>(null);
  const [error, setError] = useState<ReturnType<typeof catalogueError> | null>(
    null,
  );
  const [action, setAction] = useState<CatalogueAction | null>(null);
  const [sourceError, setSourceError] = useState<ReturnType<
    typeof sourceUpdateError
  > | null>(null);
  const [skillError, setSkillError] = useState(false);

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
        if (active) setError('scan');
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
    if (next === 'skill') setSkillError(false);
    try {
      const result = await read();
      if (!result) return false;
      accept(result);
      return true;
    } catch (error_) {
      if (next === 'source') setSourceError(sourceUpdateError(error_));
      else if (next === 'skill') setSkillError(true);
      else setError(catalogueError(error_));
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
    error: error && text(catalogueErrors[error][0], catalogueErrors[error][1]),
    action,
    sourceError:
      sourceError &&
      text(catalogueErrors[sourceError][0], catalogueErrors[sourceError][1]),
    skillError: skillError
      ? text(
          'Не удалось сохранить отметку скилла.',
          'Could not save the skill label.',
        )
      : null,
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
