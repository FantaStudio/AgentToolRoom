import { afterEach, expect, it, jest } from '@jest/globals';
import { CatalogueFiles } from './catalogue-files';
import { CatalogueService } from './catalogue-service';
import { MarketplaceService } from './marketplace-service';
import { SkillAutoStore } from './skill-auto-store';
import { SkillAutoUpdates } from './skill-auto-updates';

afterEach(() => {
  jest.restoreAllMocks();
});

it('uses the newer description when searches for the same listing finish out of order', async () => {
  const home = '/fixture';
  const catalogue = new CatalogueService(home, `${home}/catalogue.sqlite`);
  const files = new CatalogueFiles(catalogue, home);
  const updates = new SkillAutoUpdates(
    catalogue,
    files,
    new SkillAutoStore(`${home}/updates.json`),
    home,
  );
  const marketplace = new MarketplaceService(
    catalogue,
    files,
    updates,
    home,
    jest.fn(),
  );
  const earlier = Promise.withResolvers<Response>();
  const original =
    'This skill helps verify the latest requirements before delivery.';
  const obsolete = 'This skill helps write the previous draft before review.';
  const russian =
    'Навык помогает проверять актуальные требования перед сдачей.';
  const request = {
    kind: 'skill',
    category: 'all',
    source: 'clawhub',
    cursor: null,
  } as const;
  const summaries = (summary: string) =>
    Response.json({
      results: [
        {
          ownerHandle: 'fixture',
          slug: 'verification',
          displayName: 'Verification',
          summary,
        },
      ],
    });

  jest.spyOn(globalThis, 'fetch').mockImplementation((input) => {
    if (!(input instanceof URL)) throw new Error('Expected public URL');
    if (input.hostname === 'clawhub.ai')
      return input.searchParams.get('q') === 'previous'
        ? earlier.promise
        : Promise.resolve(summaries(original));
    expect(input.hostname).toBe('api.mymemory.translated.net');
    expect(input.searchParams.get('q')).toBe(original);
    return Promise.resolve(
      Response.json({
        responseStatus: 200,
        responseData: { translatedText: russian },
      }),
    );
  });

  const previous = marketplace.browse({ ...request, query: 'previous' });
  const {
    items: [newer],
  } = await marketplace.browse({ ...request, query: 'latest' });
  if (!newer) throw new Error('Expected a current marketplace listing');
  earlier.resolve(summaries(obsolete));
  await expect(previous).resolves.toMatchObject({
    items: [{ id: newer.id, description: obsolete }],
  });
  await expect(marketplace.translateDescription(newer.id)).resolves.toEqual({
    state: 'translated',
    original,
    text: russian,
  });
});
