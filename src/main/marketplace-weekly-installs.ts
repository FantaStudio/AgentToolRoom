import { marketWeeklyInstallsSchema } from '../contracts/marketplace';

export function weeklyInstalls(html: string) {
  const charts = html.matchAll(
    /<svg\b[^>]{0,2048}?\saria-label="Weekly installs: ([\d, ]{1,256})"/gu,
  );
  const label = charts.next().value?.[1];
  if (!label || !charts.next().done) return undefined;
  const values = label
    .split(', ')
    .map((count) =>
      /^(?:\d+|\d{1,3}(?:,\d{3})+)$/u.test(count)
        ? Number(count.replaceAll(',', ''))
        : Number.NaN,
    );
  return marketWeeklyInstallsSchema.safeParse(values).data;
}
