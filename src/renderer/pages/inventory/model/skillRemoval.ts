import type {
  CatalogueEntry,
  CatalogueFileRef,
  CatalogueOrigin,
} from '../../../../contracts/catalogue';

export type SkillFile = Readonly<{
  reference: CatalogueFileRef;
  path: string;
  origins: readonly CatalogueOrigin[];
}>;

export type SkillRemoval = Readonly<{
  name: string;
  files: readonly SkillFile[];
}>;

export function skillRemoval(
  current: CatalogueEntry,
  catalogue: readonly CatalogueEntry[],
): SkillRemoval {
  const files = new Map<string, SkillFile>();
  for (const entry of [current, ...catalogue]) {
    if (entry.kind !== 'skill' || entry.name !== current.name) continue;
    const { id, sourceRevision, sourcePath, origins } = entry;
    const prior = files.get(sourcePath);
    files.set(sourcePath, {
      reference: prior?.reference ?? { id, sourceRevision },
      path: sourcePath,
      origins: [...(prior?.origins ?? []), ...origins],
    });
  }
  return { name: current.name, files: [...files.values()] };
}
