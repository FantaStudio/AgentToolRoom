import { afterEach, expect, it, jest } from '@jest/globals';
import { MarketplaceTranslations } from './marketplace-translation';

afterEach(() => {
  jest.restoreAllMocks();
});

const english =
  'This skill helps write clear implementation notes and validate application behavior before delivery.';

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
      return Promise.resolve(
        Response.json({
          responseStatus: 200,
          responseData: { translatedText: 'Подтверждённый перевод.' },
        }),
      );
    });
  const translator = new MarketplaceTranslations();
  await expect(
    translator.read(
      'Этот навык проверяет выполненные задачи и помогает писать понятные отчёты.',
    ),
  ).resolves.toEqual({ state: 'original' });
  await expect(
    translator.read(
      'Este complemento ayuda a revisar los cambios y mejorar la calidad de los documentos.',
    ),
  ).resolves.toEqual({ state: 'original' });
  expect(fetcher).not.toHaveBeenCalled();

  const description = Array.from({ length: 9 }, () => english).join(' ');
  const first = translator.read(description);
  expect(translator.read(description)).toBe(first);
  await expect(first).resolves.toMatchObject({ state: 'translated' });
  expect(sent.length).toBeGreaterThan(1);
  expect(sent.join(' ')).toBe(description);
  expect(translator.read(description)).toBe(first);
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
