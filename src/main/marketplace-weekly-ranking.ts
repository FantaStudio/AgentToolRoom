import { repositorySchema } from '../contracts/skill-management';
import { feedRetryDeadline } from './marketplace-feed';
import { weeklyInstalls } from './marketplace-weekly-installs';
import { readPublicText } from './skill-updates';

const leaderboard = 'https://www.skills.sh/';
const maxPageBytes = 2 * 1024 * 1024;

type WeeklySkill = Readonly<{
  name: string;
  publisher: string;
  installs: number;
  url: string;
}>;

type WeeklySnapshot = Readonly<{
  state: 'ready' | 'unavailable' | 'rate-limited';
  retrievedAt: string;
  skills: readonly WeeklySkill[];
}>;
type CacheEntry = { expires: number; result: Promise<WeeklySnapshot> };

function skillLink(route: string) {
  const [owner, repository, name] = route.slice(1).split('/');
  if (!owner || !repository || !name) return null;
  if (
    [owner, repository].some((segment) => segment === '.' || segment === '..')
  )
    return null;
  const fullName = `${owner}/${repository}`;
  if (!repositorySchema.safeParse(fullName).success) return null;
  const publisher = owner === 'site' ? repository : fullName;
  return { name, publisher, url: new URL(route, leaderboard).href };
}

export function readWeeklyRankedSkills(html: string) {
  const entries = new Map<string, WeeklySkill>();
  const rows =
    /<a\b[^>]{0,2048}?\shref="(\/[\w.-]{1,128}\/[\w.-]{1,128}\/[a-z\d-]{1,128})"[^>]{0,2048}>/gu;
  for (const { 0: opening, 1: route, index } of html.matchAll(rows)) {
    if (!route || entries.size >= 250) break;
    const item = skillLink(route);
    if (!item || entries.has(item.url)) continue;
    const start = index + opening.length;
    const end = html.indexOf('</a>', start);
    if (end < start || end - start > 16_384) continue;
    const row = html.slice(start, end);
    if (row.includes('<a ') || !row.includes('<h3')) continue;
    const installs = weeklyInstalls(row)?.at(-1);
    if (installs !== undefined) entries.set(item.url, { ...item, installs });
  }
  return [...entries.values()].sort(
    (left, right) => right.installs - left.installs,
  );
}

export class WeeklySkillsRanking {
  private cached: CacheEntry | undefined;

  async read(limit: number) {
    const { skills, ...snapshot } = await this.snapshot();
    return {
      ...snapshot,
      source: leaderboard,
      period: 'latest_published_week',
      metric: 'installs',
      coverage:
        'skills.sh initial all-time leaderboard entries with published weekly charts',
      compared: skills.length,
      skills: skills.slice(0, limit),
    };
  }

  private snapshot() {
    if (this.cached && this.cached.expires > Date.now())
      return this.cached.result;
    const entry: CacheEntry = {
      expires: Infinity,
      result: this.fetch().then(({ expires, ...snapshot }) => {
        entry.expires = expires;
        return snapshot;
      }),
    };
    this.cached = entry;
    return entry.result;
  }

  private async fetch(): Promise<WeeklySnapshot & { expires: number }> {
    const response = await readPublicText(new URL(leaderboard), maxPageBytes);
    const retrievedAt = new Date().toISOString();
    if ('state' in response) {
      const expires = feedRetryDeadline(response, 0) ?? Date.now() + 30_000;
      return { state: response.state, skills: [], retrievedAt, expires };
    }
    const skills = readWeeklyRankedSkills(response.value);
    const state = skills.length ? 'ready' : 'unavailable';
    return { state, skills, retrievedAt, expires: Date.now() + 5 * 60_000 };
  }
}
