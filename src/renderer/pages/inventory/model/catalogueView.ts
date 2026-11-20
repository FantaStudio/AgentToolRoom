import {
  editors,
  providerIds,
  providers,
} from '../../../../contracts/catalogue';
import type {
  CatalogueEntry,
  EditorId,
  EntryKind,
  ProviderId,
} from '../../../../contracts/catalogue';
import { skillUpdateFor } from './skillUpdates';
import type { SkillFilter, SkillResults } from './skillUpdates';

export type EditorScope = 'all' | EditorId;
export const editorScopes = [
  'all',
  ...editors,
] as const satisfies readonly EditorScope[];
export type ProviderScope = 'all' | ProviderId;
export const providerOptions = providerIds.map((id) => ({
  id,
  label: providers[id],
}));

export const kindFilters = [
  { id: 'all', label: 'Все' },
  { id: 'skill', label: 'Скиллы' },
  { id: 'mcp', label: 'MCP' },
  { id: 'agent', label: 'Агенты' },
  { id: 'updates', label: 'Обновления' },
] as const satisfies ReadonlyArray<{
  id: 'all' | EntryKind | 'updates';
  label: string;
}>;
export type KindFilter = (typeof kindFilters)[number]['id'];

export const sortOptions = [
  { id: 'name', label: 'По имени' },
  { id: 'newest', label: 'Сначала новые' },
  { id: 'oldest', label: 'Сначала старые' },
] as const;
export type CatalogueSort = (typeof sortOptions)[number]['id'];

export function matchesScope(
  editorsFound: readonly EditorId[],
  scope: EditorScope,
) {
  return scope === 'all' || editorsFound.includes(scope);
}

type CatalogueView = Readonly<{
  scope: EditorScope;
  provider: ProviderScope;
  kind: KindFilter;
  query: string;
  sort: CatalogueSort;
  skills: SkillFilter;
  updates: SkillResults;
}>;

export function hasCatalogueFilters({
  scope,
  provider,
  kind,
  query,
  skills,
}: CatalogueView) {
  return (
    scope !== 'all' ||
    provider !== 'all' ||
    query.trim() !== '' ||
    kind === 'mcp' ||
    kind === 'agent' ||
    (kind === 'skill' && skills !== 'all')
  );
}

const names = new Intl.Collator('ru', { numeric: true, sensitivity: 'base' });

export function skillOrigin(entry: CatalogueEntry) {
  return entry.kind === 'skill' && entry.installation
    ? 'installed'
    : entry.skill?.origin;
}

function matchesView(
  entry: CatalogueEntry,
  kind: KindFilter,
  skills: SkillFilter,
  updates: SkillResults,
) {
  if (kind === 'all') return true;
  if (kind === 'updates') return skillUpdateFor(entry, updates) === 'available';
  return (
    entry.kind === kind &&
    (kind !== 'skill' || skills === 'all' || skillOrigin(entry) === skills)
  );
}

export function visibleEntries(
  entries: readonly CatalogueEntry[],
  { scope, provider, kind, query, sort, skills, updates }: CatalogueView,
) {
  const normalized = query.trim().toLocaleLowerCase('ru');
  return entries
    .filter(
      (entry) =>
        entry.origins.some(
          (origin) =>
            (scope === 'all' || origin.editor === scope) &&
            (provider === 'all' || origin.provider === provider),
        ) &&
        matchesView(entry, kind, skills, updates) &&
        (!normalized ||
          [entry.name, entry.description, entry.sourcePath].some((field) =>
            field?.toLocaleLowerCase('ru').includes(normalized),
          )),
    )
    .sort((left, right) => {
      if (sort !== 'name') {
        const order =
          Date.parse(left.modifiedAt) - Date.parse(right.modifiedAt);
        if (order !== 0) return sort === 'newest' ? -order : order;
      }
      return names.compare(left.name, right.name);
    });
}
