import snapshot from '../../catalogue/catalogue.json';
import { skillCatalogueSchema } from './marketplace-catalogue-data';
import type { SkillCatalogue } from './marketplace-catalogue-data';
import { marketCategory } from './marketplace-categories';
import { marketIdentity, marketMeasures } from './marketplace-feed';
import type { MarketListing } from './marketplace-feed';

export const bundledSkillCatalogue =
  skillCatalogueSchema.safeParse(snapshot).data ?? null;

export function toolroomSkillListings(catalogue: SkillCatalogue) {
  return catalogue.repositories
    .flatMap(({ repository, commit, repositoryStars, skills }) =>
      skills.map(({ name, description, path }): MarketListing => ({
        item: {
          id: marketIdentity([
            'toolroom',
            repository.toLowerCase(),
            path,
            commit,
          ]),
          kind: 'skill',
          category: marketCategory(name, description),
          name,
          description,
          measures: marketMeasures({ 'repository-stars': repositoryStars }),
          source: 'toolroom',
          origin: repository,
          url: `https://github.com/${repository}/blob/${commit}/${path}`,
          version: commit.slice(0, 12),
          setup: 'ready',
        },
        asset: {
          kind: 'skill',
          repository,
          ref: null,
          commit,
          file: path,
          hint: null,
        },
      })),
    )
    .sort((left, right) => left.item.name.localeCompare(right.item.name, 'en'));
}
