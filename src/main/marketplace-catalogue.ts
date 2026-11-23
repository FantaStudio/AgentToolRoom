import snapshot from '../../catalogue/catalogue.json';
import { skillCatalogueSchema } from './marketplace-catalogue-data';
import { marketCategory } from './marketplace-categories';
import {
  marketIdentity,
  marketMeasures,
  pageListings,
} from './marketplace-feed';
import type { FeedReader, MarketListing } from './marketplace-feed';

const catalogue = skillCatalogueSchema.safeParse(snapshot).data;
const listings = catalogue?.repositories
  .flatMap(({ repository, commit, repositoryStars, skills }) =>
    skills.map(({ name, description, path }): MarketListing => ({
      item: {
        id: marketIdentity(['toolroom', repository.toLowerCase(), path]),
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

export const readToolroomSkills: FeedReader = (_, request) =>
  Promise.resolve(
    listings ? pageListings(listings, request) : { state: 'unavailable' },
  );
