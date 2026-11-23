import type {
  MarketBrowse,
  MarketItem,
  MarketMeasure,
} from '../../../../contracts/marketplace';

export const marketOrders = [
  { id: 'source', label: 'Как в каталоге' },
  { id: 'popular', label: 'По популярности' },
] as const;
export type MarketOrder = (typeof marketOrders)[number]['id'];

const sourceMeasure: Partial<
  Record<MarketItem['source'], MarketMeasure['kind']>
> = {
  toolroom: 'repository-stars',
  skills: 'installs',
  clawhub: 'downloads',
  skillsmp: 'repository-stars',
  gemini: 'repository-stars',
  'github-mcp': 'repository-stars',
};

const orderLabels: Record<MarketMeasure['kind'], string> = {
  installs: 'По установкам',
  downloads: 'По скачиваниям',
  stars: 'По звёздам ClawHub',
  'repository-stars': 'По звёздам GitHub',
};

export function supportsPopularity({ source, kind }: MarketBrowse) {
  return source === 'all'
    ? kind !== 'agent'
    : sourceMeasure[source] !== undefined;
}

export function popularListings(items: readonly MarketItem[]) {
  const groups = new Map<
    MarketItem['source'],
    { item: MarketItem; slot: number }[]
  >();
  for (const [slot, item] of items.entries()) {
    const group = groups.get(item.source) ?? [];
    group.push({ item, slot });
    groups.set(item.source, group);
  }
  const ordered = [...items];
  let metric: MarketMeasure['kind'] | undefined;
  for (const [source, group] of groups) {
    const kind = sourceMeasure[source];
    if (!kind || group.length < 2) continue;
    const ranks = group.map(({ item }) => ({
      item,
      value: item.measures?.find((entry) => entry.kind === kind)?.value ?? -1,
    }));
    if (ranks.every(({ value }) => value < 0)) continue;
    metric ??= kind;
    ranks.sort((left, right) => right.value - left.value);
    for (const [index, { item }] of ranks.entries()) {
      const original = group[index];
      if (original) ordered[original.slot] = item;
    }
  }

  if (!metric) return { items, feedback: 'Мало данных для сортировки' };
  const label = groups.size === 1 ? orderLabels[metric] : 'Внутри источников';
  const matchesSource = ordered.every((item, index) => item === items[index]);
  const feedback = matchesSource ? `${label}. Порядок совпал` : label;
  return { items: ordered, feedback };
}

const plural = new Intl.PluralRules('ru-RU');
const compact = new Intl.NumberFormat('ru-RU', {
  notation: 'compact',
  maximumFractionDigits: 1,
});
const full = new Intl.NumberFormat('ru-RU');
const measureLabels = {
  installs: { one: 'установка', few: 'установки', many: 'установок' },
  downloads: { one: 'скачивание', few: 'скачивания', many: 'скачиваний' },
  stars: {
    one: 'звезда ClawHub',
    few: 'звезды ClawHub',
    many: 'звёзд ClawHub',
  },
  'repository-stars': {
    one: 'звезда репозитория GitHub',
    few: 'звезды репозитория GitHub',
    many: 'звёзд репозитория GitHub',
  },
} as const;

export function marketMeasureText(
  { kind, value }: MarketMeasure,
  exact = false,
) {
  const forms = measureLabels[kind];
  const rule = !exact && value >= 1000 ? 'many' : plural.select(value);
  const label = rule === 'one' || rule === 'few' ? forms[rule] : forms.many;
  const number = exact ? full.format(value) : compact.format(value);
  return `${number} ${label}`;
}
