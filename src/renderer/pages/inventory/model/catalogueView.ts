import type {
  CatalogueEntry,
  EditorId,
  EntryKind,
} from '../../../../contracts/catalogue';

export type EditorScope = 'all' | EditorId;
export const editorScopes = [
  'all',
  'codex',
  'cursor',
  'vscode',
] as const satisfies readonly EditorScope[];

export const kindFilters = [
  { id: 'all', label: 'Все' },
  { id: 'skill', label: 'Скиллы' },
  { id: 'mcp', label: 'MCP' },
  { id: 'agent', label: 'Агенты' },
] as const satisfies ReadonlyArray<{ id: 'all' | EntryKind; label: string }>;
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
  kind: KindFilter;
  query: string;
  sort: CatalogueSort;
}>;

const names = new Intl.Collator('ru', { numeric: true, sensitivity: 'base' });

export function visibleEntries(
  entries: readonly CatalogueEntry[],
  { scope, kind, query, sort }: CatalogueView,
) {
  const normalized = query.trim().toLocaleLowerCase('ru');
  return entries
    .filter(
      (entry) =>
        matchesScope(entry.editors, scope) &&
        (kind === 'all' || entry.kind === kind) &&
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
