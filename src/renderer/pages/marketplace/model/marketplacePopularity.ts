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
  skills: 'installs',
  clawhub: 'downloads',
  skillsmp: 'repository-stars',
  gemini: 'repository-stars',
  'github-mcp': 'repository-stars',
};

export function supportsPopularity({ source, kind }: MarketBrowse) {
  return source === 'all'
    ? kind !== 'agent'
    : sourceMeasure[source] !== undefined;
}

export function popularListings(items: readonly MarketItem[]) {
  const groups = new Map<MarketItem['source'], MarketItem[]>();
  for (const item of items) {
    const group = groups.get(item.source);
    if (group) group.push(item);
    else groups.set(item.source, [item]);
  }
  return [...groups].flatMap(([source, group]) => {
    const kind = sourceMeasure[source];
    if (!kind) return group;
    const value = (item: MarketItem) =>
      item.measures?.find((entry) => entry.kind === kind)?.value ?? -1;
    return group.sort((left, right) => value(right) - value(left));
  });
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
