import { afterEach, expect, it, jest } from '@jest/globals';
import { MarketplaceMetadata } from './marketplace-public-metadata';
import { MarketplaceDiscovery } from './marketplace-sources';

afterEach(() => {
  jest.restoreAllMocks();
});

function jsonLd(url: string, description: string) {
  const data = JSON.stringify({
    '@type': 'SoftwareApplication',
    url,
    description,
  });
  return `<script type="application/ld+json">${data}</script>`;
}

it('reads only descriptions scoped to the selected skill and coalesces requests', async () => {
  const url = 'https://www.skills.sh/fixture/skills/sample';
  const body = [
    jsonLd('https://www.skills.sh/fixture/skills/another', 'Unrelated skill'),
    '<script type="application/ld+json">broken</script>',
    jsonLd(url, 'Published description'),
  ].join('');
  const fetcher = jest
    .spyOn(globalThis, 'fetch')
    .mockImplementation((input) =>
      Promise.resolve(
        new Response(
          input instanceof URL && input.href === url
            ? body
            : '---\ndescription: From the skill file\n---\n',
        ),
      ),
    );
  const metadata = new MarketplaceMetadata();
  const listing = { url, format: 'skill-page' } as const;
  const reads = await Promise.all([
    metadata.read(listing),
    metadata.read(listing),
  ]);
  expect(reads.map((item) => item?.description)).toEqual([
    'Published description',
    'Published description',
  ]);
  expect(fetcher).toHaveBeenCalledTimes(1);
  const file =
    'https://raw.githubusercontent.com/anthropics/skills/main/skills/pdf/SKILL.md';
  await expect(
    metadata.read({ url: file, format: 'skill-file' }),
  ).resolves.toEqual({ description: 'From the skill file' });
  fetcher.mockResolvedValueOnce(new Response(jsonLd(url, 'The wrong package')));
  await expect(
    metadata.read({ ...listing, url: `${url}-other` }),
  ).resolves.toBeNull();
});

it('limits description reads across simultaneous visible cards', async () => {
  const resolvers: Array<(response: Response) => void> = [];
  const fetcher = jest.spyOn(globalThis, 'fetch').mockImplementation(
    () =>
      new Promise((resolve) => {
        resolvers.push(resolve);
      }),
  );
  const metadata = new MarketplaceMetadata();
  const requests = Array.from({ length: 5 }, (_, index) =>
    metadata.read({
      url: `https://www.skills.sh/test/repo/${String(index)}`,
      format: 'skill-page',
    }),
  );
  expect(fetcher).toHaveBeenCalledTimes(4);
  const first = resolvers[0];
  if (!first) throw new Error('Missing initial metadata request');
  first(new Response(null, { status: 404 }));
  await requests[0];
  expect(fetcher).toHaveBeenCalledTimes(5);
  for (const resolve of resolvers.slice(1))
    resolve(new Response(null, { status: 404 }));
  await expect(Promise.all(requests)).resolves.toEqual([
    null,
    null,
    null,
    null,
    null,
  ]);
});

it('accepts weekly counts only on the matched skill page and validates repo identity', async () => {
  const url = 'https://www.skills.sh/fixture/skills/sample';
  const html = [
    '<script type="application/ld+json">',
    JSON.stringify({
      '@type': 'SoftwareApplication',
      url,
      interactionStatistic: {
        interactionType: 'https://schema.org/InstallAction',
        userInteractionCount: 4700,
      },
    }),
    '</script>',
  ].join('');
  const fetcher = jest
    .spyOn(globalThis, 'fetch')
    .mockResolvedValueOnce(
      new Response(
        html + '<svg aria-label="Weekly installs: 0, 1,420, 22"></svg>',
      ),
    )
    .mockResolvedValueOnce(
      new Response(
        html + '<svg aria-label="Weekly installs: 12,30, 44"></svg>',
      ),
    )
    .mockResolvedValueOnce(
      new Response(html + '<svg aria-label="Weekly installs: 1, 2"></svg>'),
    )
    .mockResolvedValueOnce(
      Response.json({ full_name: 'Fixture/Skills', stargazers_count: 0 }),
    )
    .mockResolvedValueOnce(
      Response.json({ full_name: 'elsewhere/other', stargazers_count: 45 }),
    );
  const page = { url, format: 'skill-page' } as const;
  await expect(new MarketplaceMetadata().read(page)).resolves.toMatchObject({
    installs: 4700,
    weeklyInstalls: [0, 1420, 22],
  });
  await expect(new MarketplaceMetadata().read(page)).resolves.toMatchObject({
    installs: 4700,
    weeklyInstalls: undefined,
  });
  await expect(
    new MarketplaceMetadata().read({ ...page, url: url + '-other' }),
  ).resolves.toBeNull();
  const repo = {
    url: 'https://api.github.com/repos/fixture/skills',
    format: 'repository',
  } as const;
  const metadata = new MarketplaceMetadata();
  await expect(metadata.read(repo)).resolves.toMatchObject({
    repositoryStars: 0,
  });
  await expect(
    metadata.read({ ...repo, url: repo.url + '-other' }),
  ).resolves.toBeNull();
  expect(fetcher).toHaveBeenCalledTimes(5);
});

it('matches source totals to the visible scope and validates popularity values', async () => {
  const marketplace = new MarketplaceDiscovery();
  jest.spyOn(globalThis, 'fetch').mockImplementation((input) => {
    if (!(input instanceof URL)) throw new Error('Expected public URL');
    if (input.hostname === 'skillsmp.com') {
      const page = Number(input.searchParams.get('page') ?? '1');
      const exact = input.searchParams.get('q') === 'typescript-exact';
      return Promise.resolve(
        Response.json({
          success: true,
          data: {
            skills: [
              {
                id: `fixture-${String(page)}`,
                name: 'typescript-tools',
                author: 'fixture',
                githubUrl:
                  'https://github.com/fixture/skills/tree/main/typescript-tools',
                stars: page === 1 ? 0 : -1,
              },
            ],
            pagination: {
              page,
              total: exact ? 1 : 120,
              totalIsExact: exact,
              hasNext: !exact && page === 1,
            },
          },
        }),
      );
    }
    return Promise.resolve(
      Response.json({
        servers: [
          {
            server: {
              name: 'test/sql-server',
              version: '1.0',
              description: 'SQL tools',
              _meta: {
                'io.modelcontextprotocol.registry/publisher-provided': {
                  github: { stargazerCount: 21 },
                },
              },
            },
          },
        ],
        metadata: { count: 1, total: 40, nextCursor: 'sql-next' },
      }),
    );
  });
  const skills = {
    kind: 'skill',
    source: 'skillsmp',
    category: 'all',
    query: 'typescript',
    cursor: null,
  } as const;
  const first = await marketplace.browse(skills);
  expect(first).toMatchObject({ total: null, cursor: expect.any(String) });
  expect(first.listings[0]?.item.measures).toEqual([
    { kind: 'repository-stars', value: 0 },
  ]);
  const next = await marketplace.browse({ ...skills, cursor: first.cursor });
  expect(next).toMatchObject({ total: null, cursor: null });
  expect(next.listings[0]?.item.measures).toEqual([]);
  await expect(
    marketplace.browse({ ...skills, query: '' }),
  ).resolves.toMatchObject({ total: null });
  await expect(
    marketplace.browse({ ...skills, query: 'typescript-exact' }),
  ).resolves.toMatchObject({ total: 1 });
  await expect(
    marketplace.browse({
      ...skills,
      query: 'typescript-exact',
      category: 'development',
    }),
  ).resolves.toMatchObject({ total: null });
  const mcp = {
    kind: 'mcp',
    source: 'github-mcp',
    category: 'all',
    query: 'sql',
    cursor: null,
  } as const;
  const registry = await marketplace.browse(mcp);
  expect(registry.total).toBe(40);
  expect(registry.listings[0]?.item.measures).toEqual([
    { kind: 'repository-stars', value: 21 },
  ]);
  await expect(
    marketplace.browse({ ...mcp, category: 'data' }),
  ).resolves.toMatchObject({ total: null });
  await expect(
    marketplace.browse({ ...mcp, source: 'registry' }),
  ).resolves.toMatchObject({ total: null });
});

it.each([
  { repeatedTotal: 2, expectedTotal: 2 },
  { repeatedTotal: 3, expectedTotal: null },
])(
  'keeps a paged total only when the source confirms it ($repeatedTotal)',
  async ({ repeatedTotal, expectedTotal }) => {
    const marketplace = new MarketplaceDiscovery();
    jest.spyOn(globalThis, 'fetch').mockImplementation((input) => {
      if (!(input instanceof URL)) throw new Error('Expected public URL');
      const second = input.searchParams.has('cursor');
      return Promise.resolve(
        Response.json({
          servers: [
            {
              server: {
                name: second ? 'sample/two' : 'sample/one',
                version: '1.0.0',
                description: 'Sample MCP server',
              },
            },
          ],
          metadata: {
            nextCursor: second ? null : 'page-2',
            total: second ? repeatedTotal : 2,
          },
        }),
      );
    });
    const request = {
      kind: 'mcp',
      source: 'github-mcp',
      category: 'all',
      query: 'sample',
      cursor: null,
    } as const;
    const first = await marketplace.browse(request);
    expect(first).toMatchObject({ total: 2, cursor: expect.any(String) });
    await expect(
      marketplace.browse({ ...request, cursor: first.cursor }),
    ).resolves.toMatchObject({ total: expectedTotal, cursor: null });
  },
);
