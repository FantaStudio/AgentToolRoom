import type {
  MarketBrowse,
  MarketItem,
  MarketMeasure,
} from '../../../../contracts/marketplace';
import { getText } from '../../../shared/i18n';
import type { Locale, Text } from '../../../shared/i18n';

export type MarketOrder = 'source' | 'popular';

export function marketOrders(t: Text) {
  return [
    { id: 'source', label: t('Как в каталоге', 'Catalogue order') },
    { id: 'popular', label: t('По популярности', 'By popularity') },
  ] as const;
}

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

const orderLabels = {
  installs: ['По установкам', 'By installs'],
  downloads: ['По скачиваниям', 'By downloads'],
  stars: ['По звёздам ClawHub', 'By ClawHub stars'],
  'repository-stars': ['По звёздам GitHub', 'By GitHub stars'],
} as const satisfies Record<MarketMeasure['kind'], Parameters<Text>>;

export function supportsPopularity({ source, kind }: MarketBrowse) {
  return source === 'all'
    ? kind !== 'agent'
    : sourceMeasure[source] !== undefined;
}

export function popularListings(
  items: readonly MarketItem[],
  locale: Locale = 'ru',
) {
  const t = getText(locale);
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

  if (!metric)
    return {
      items,
      feedback: t('Мало данных для сортировки', 'Not enough data to sort'),
    };
  const [russian, english] = orderLabels[metric];
  const label =
    groups.size === 1
      ? t(russian, english)
      : t('Внутри источников', 'Within each source');
  const matchesSource = ordered.every((item, index) => item === items[index]);
  const feedback = matchesSource
    ? `${label}. ${t('Порядок совпал', 'Order unchanged')}`
    : label;
  return { items: ordered, feedback };
}

function measureFormatters(locale: Locale) {
  return {
    plural: new Intl.PluralRules(locale),
    compact: new Intl.NumberFormat(locale, {
      notation: 'compact',
      maximumFractionDigits: 1,
    }),
    full: new Intl.NumberFormat(locale),
  };
}

const formatters = { ru: measureFormatters('ru'), en: measureFormatters('en') };

export function formatMarketCount(value: number, locale: Locale) {
  return formatters[locale].full.format(value);
}
const measureLabels = {
  installs: {
    one: ['установка', 'install'],
    few: ['установки', 'installs'],
    many: ['установок', 'installs'],
  },
  downloads: {
    one: ['скачивание', 'download'],
    few: ['скачивания', 'downloads'],
    many: ['скачиваний', 'downloads'],
  },
  stars: {
    one: ['звезда ClawHub', 'ClawHub star'],
    few: ['звезды ClawHub', 'ClawHub stars'],
    many: ['звёзд ClawHub', 'ClawHub stars'],
  },
  'repository-stars': {
    one: ['звезда репозитория GitHub', 'GitHub repository star'],
    few: ['звезды репозитория GitHub', 'GitHub repository stars'],
    many: ['звёзд репозитория GitHub', 'GitHub repository stars'],
  },
} as const;

export function marketMeasureText(
  { kind, value }: MarketMeasure,
  exact = false,
  locale: Locale = 'ru',
) {
  const { plural, full, compact } = formatters[locale];
  const t = getText(locale);
  const forms = measureLabels[kind];
  const rule = !exact && value >= 1000 ? 'many' : plural.select(value);
  const [russian, english] =
    rule === 'one' || rule === 'few' ? forms[rule] : forms.many;
  const number = exact ? full.format(value) : compact.format(value);
  return `${number} ${t(russian, english)}`;
}
