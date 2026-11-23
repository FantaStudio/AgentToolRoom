import { afterEach, expect, it, jest } from '@jest/globals';
import {
  readWeeklyRankedSkills,
  WeeklySkillsRanking,
} from './marketplace-weekly-ranking';

afterEach(() => {
  jest.restoreAllMocks();
});

function row(path: string, chart: string) {
  return `<a href="${path}"><h3>Skill</h3><b>20,000 all time</b><svg aria-label="Weekly installs: ${chart}"></svg></a>`;
}

it('ranks matching links by the latest weekly bucket and keeps valid zero', () => {
  const html = [
    row('/example/skills/stable', '1,234, 21'),
    row('/site/example.com/recent', '1, 2,300'),
    row('/example/skills/zero', '1, 0'),
    row('/example/skills/broken', '13,54, 90'),
    row('/example/skills/stable', '800, 900'),
    row('/example/../outside', '12, 700'),
    row('https://elsewhere.example/skills/a/b', '50, 90'),
  ].join('\n');
  expect(readWeeklyRankedSkills(html)).toEqual([
    {
      name: 'recent',
      publisher: 'example.com',
      installs: 2300,
      url: 'https://www.skills.sh/site/example.com/recent',
    },
    {
      name: 'stable',
      publisher: 'example/skills',
      installs: 21,
      url: 'https://www.skills.sh/example/skills/stable',
    },
    {
      name: 'zero',
      publisher: 'example/skills',
      installs: 0,
      url: 'https://www.skills.sh/example/skills/zero',
    },
  ]);
});

it('includes valid charts through the end of the bounded page', () => {
  const early = Array.from({ length: 250 }, (_, index) =>
    row(`/example/skills/skill-${String(index)}`, '0, 1'),
  ).join('\n');
  const skills = readWeeklyRankedSkills(
    early + row('/example/skills/leader', '0, 500'),
  );
  expect(skills).toHaveLength(251);
  expect(skills[0]).toMatchObject({ name: 'leader', installs: 500 });
});

it('shares one leaderboard request and reports its coverage and partial sample limit', async () => {
  const fetcher = jest
    .spyOn(globalThis, 'fetch')
    .mockResolvedValueOnce(
      new Response(
        row('/example/skills/first', '1, 16') +
          row('/example/skills/second', '1, 7'),
      ),
    );
  const ranking = new WeeklySkillsRanking();
  const [one, two] = await Promise.all([ranking.read(1), ranking.read(2)]);
  expect(one).toMatchObject({
    state: 'ready',
    compared: 2,
    period: 'latest_published_week',
    skills: [{ name: 'first', installs: 16 }],
  });
  expect(two.skills).toHaveLength(2);
  expect(one.retrievedAt).toBe(two.retrievedAt);
  expect(fetcher).toHaveBeenCalledTimes(1);
  expect(fetcher.mock.calls[0]?.[0]).toEqual(new URL('https://www.skills.sh/'));
});

it('reports and backs off when the publisher rate-limits the request', async () => {
  const fetcher = jest
    .spyOn(globalThis, 'fetch')
    .mockResolvedValueOnce(
      new Response(null, { status: 429, headers: { 'Retry-After': '300' } }),
    );
  const ranking = new WeeklySkillsRanking();
  const first = await ranking.read(10);
  expect(first).toMatchObject({
    state: 'rate-limited',
    compared: 0,
    skills: [],
  });
  await expect(ranking.read(10)).resolves.toEqual(first);
  expect(fetcher).toHaveBeenCalledTimes(1);
});
