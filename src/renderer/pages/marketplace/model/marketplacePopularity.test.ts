import { expect, it } from '@jest/globals';
import type {
  MarketItem,
  MarketMeasure,
} from '../../../../contracts/marketplace';
import { marketMeasureText, popularListings } from './marketplacePopularity';
import { marketCount } from './marketplaceView';

function item(
  name: string,
  source: MarketItem['source'],
  ...measures: MarketMeasure[]
): MarketItem {
  return {
    id: name,
    kind: 'skill',
    category: 'development',
    name,
    description: null,
    origin: 'fixture/skills',
    version: null,
    setup: 'ready',
    source,
    url: 'https://example.com/',
    measures,
  };
}

it('sorts comparable metrics in their original source slots and keeps missing counts last', () => {
  const original = [
    item('no count', 'skills'),
    item('few downloads', 'clawhub', { kind: 'downloads', value: 4 }),
    item('zero installs', 'skills', { kind: 'installs', value: 0 }),
    item('repo', 'skillsmp', { kind: 'repository-stars', value: 5 }),
    item('many installs', 'skills', { kind: 'installs', value: 20 }),
    item('many downloads', 'clawhub', { kind: 'downloads', value: 6 }),
    item('same installs', 'skills', { kind: 'installs', value: 20 }),
  ];
  const { items, feedback } = popularListings(original);
  expect(feedback).toBe('Внутри источников');
  expect(items.map(({ name }) => name)).toEqual([
    'many installs',
    'many downloads',
    'same installs',
    'repo',
    'zero installs',
    'few downloads',
    'no count',
  ]);
  expect(original[0]?.name).toBe('no count');
});

it('explains when the publisher order already matches or lacks sortable data', () => {
  const rows = [
    item('first', 'skills', { kind: 'installs', value: 20 }),
    item('second', 'skills', { kind: 'installs', value: 4 }),
  ];
  expect(popularListings(rows)).toEqual({
    items: rows,
    feedback: 'По установкам. Порядок совпал',
  });
  expect(popularListings(rows.slice(0, 1)).feedback).toBe(
    'Мало данных для сортировки',
  );
});

it('formats English marketplace counts and sorting feedback without changing the order', () => {
  const rows = [
    item('first', 'skills', { kind: 'installs', value: 1234 }),
    item('zero', 'skills', { kind: 'installs', value: 0 }),
  ];
  expect(popularListings(rows, 'en')).toEqual({
    items: rows,
    feedback: 'By installs. Order unchanged',
  });
  expect(marketMeasureText({ kind: 'installs', value: 1234 }, true, 'en')).toBe(
    '1,234 installs',
  );
  expect(marketMeasureText({ kind: 'downloads', value: 0 }, false, 'en')).toBe(
    '0 downloads',
  );
  expect(
    marketCount(
      { state: 'ready', items: rows, cursor: null, total: 2, failures: [] },
      false,
      'en',
    ),
  ).toBe('Found 2 packages');
});
