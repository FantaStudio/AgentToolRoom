import { afterEach, expect, it, jest } from '@jest/globals';
import { MarketplaceTranslations } from './marketplace-translation';

afterEach(() => {
  jest.restoreAllMocks();
});

const english =
  'This skill helps write clear implementation notes and validate application behavior before delivery.';

function translatedReply() {
  return Response.json({
    responseStatus: 200,
    responseData: { translatedText: 'Подтверждённый перевод.' },
  });
}

function deferredTranslations() {
  const completions: Array<(reply: Response) => void> = [];
  const fetcher = jest.spyOn(globalThis, 'fetch').mockImplementation(
    () =>
      new Promise((resolve) => {
        completions.push(resolve);
      }),
  );
  return { completions, fetcher, translator: new MarketplaceTranslations() };
}

it('translates English once, observing the UTF-8 byte limit, and preserves other languages', async () => {
  const sent: string[] = [];
  const fetcher = jest
    .spyOn(globalThis, 'fetch')
    .mockImplementation((request) => {
      if (
        !(request instanceof URL) ||
        request.hostname !== 'api.mymemory.translated.net'
      )
        throw new Error('Expected an anonymous translation request');
      expect(request.searchParams.get('langpair')).toBe('en|ru');
      const text = request.searchParams.get('q') ?? '';
      expect(Buffer.byteLength(text)).toBeLessThanOrEqual(500);
      sent.push(text);
      return Promise.resolve(translatedReply());
    });
  const translator = new MarketplaceTranslations();
  for (const description of [
    'Этот навык проверяет выполненные задачи и помогает писать понятные отчёты.',
    'Este complemento ayuda a revisar los cambios y mejorar la calidad de los documentos.',
    'Outil pour code review',
    'Outil de release notes',
    'Recetas para code review',
    'GitHub release notes: работа с версиями',
    'AI release notes, переводы и версии',
  ])
    await expect(translator.read(description)).resolves.toEqual({
      state: 'original',
    });
  expect(fetcher).not.toHaveBeenCalled();

  const description = Array.from({ length: 9 }, () => english).join(' ');
  const first = translator.read(description);
  expect(translator.read(description)).toBe(first);
  await expect(first).resolves.toMatchObject({ state: 'translated' });
  expect(sent.length).toBeGreaterThan(1);
  expect(sent.join(' ')).toBe(description);
  expect(translator.read(description)).toBe(first);
});

it('translates recognized English technical titles without a full sentence', async () => {
  const fetcher = jest
    .spyOn(globalThis, 'fetch')
    .mockImplementation(() => Promise.resolve(translatedReply()));
  const translator = new MarketplaceTranslations();
  const samples = [
    'Code review.',
    'Code review and test checks.',
    'PDF tools',
    'Continuous deployment',
  ];
  for (const description of samples)
    await expect(translator.read(description)).resolves.toMatchObject({
      state: 'translated',
      original: description,
    });
  expect(fetcher).toHaveBeenCalledTimes(samples.length);
});

it('queues a third short English description while two requests are active', async () => {
  const { completions, fetcher, translator } = deferredTranslations();
  const first = translator.read('Checks test summaries.');
  const second = translator.read('Verifies feature acceptance.');
  const third = translator.read('Reviews TypeScript changes.');
  expect(fetcher).toHaveBeenCalledTimes(2);
  completions[0]?.(translatedReply());
  await expect(first).resolves.toMatchObject({
    state: 'translated',
    original: 'Checks test summaries.',
  });
  expect(fetcher).toHaveBeenCalledTimes(3);
  for (const complete of completions.slice(1)) complete(translatedReply());
  await expect(second).resolves.toMatchObject({
    state: 'translated',
    original: 'Verifies feature acceptance.',
  });
  await expect(third).resolves.toMatchObject({
    state: 'translated',
    original: 'Reviews TypeScript changes.',
  });
});

it('rechecks a rate-limit deadline before sending the next segment', async () => {
  const { completions, fetcher, translator } = deferredTranslations();
  const long = translator.read(
    Array.from({ length: 9 }, () => english).join(' '),
  );
  const other = translator.read('Verifies feature acceptance.');
  expect(fetcher).toHaveBeenCalledTimes(2);
  completions[1]?.(
    new Response(null, { status: 429, headers: { 'Retry-After': '900' } }),
  );
  await expect(other).resolves.toEqual({ state: 'unavailable' });
  completions[0]?.(translatedReply());
  await expect(long).resolves.toEqual({ state: 'unavailable' });
  expect(fetcher).toHaveBeenCalledTimes(2);
});

it('falls back on quota responses and avoids new requests during backoff', async () => {
  const fetcher = jest.spyOn(globalThis, 'fetch').mockResolvedValue(
    Response.json({
      responseStatus: 429,
      responseData: { translatedText: 'Free usage limit' },
    }),
  );
  const translator = new MarketplaceTranslations();
  await expect(translator.read(english)).resolves.toEqual({
    state: 'unavailable',
  });
  await expect(
    translator.read(english + ' This is another request.'),
  ).resolves.toEqual({ state: 'unavailable' });
  expect(fetcher).toHaveBeenCalledTimes(1);
});
