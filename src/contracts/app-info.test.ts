import { describe, expect, it } from '@jest/globals';
import { appInfoArguments, appInfoSchema } from './app-info';

describe('application bridge contract', () => {
  it('accepts a request without arguments and returns a version', () => {
    expect(appInfoArguments.parse([])).toEqual([]);
    expect(appInfoSchema.parse({ version: '0.1.0' })).toEqual({
      version: '0.1.0',
    });
  });

  it('rejects extra arguments and response keys', () => {
    expect(appInfoArguments.safeParse(['unexpected']).success).toBe(false);
    expect(
      appInfoSchema.safeParse({ version: '0.1.0', extra: 'unexpected' })
        .success,
    ).toBe(false);
  });

  it('rejects invalid and missing versions', () => {
    expect(appInfoSchema.safeParse({ version: ' ' }).success).toBe(false);
    expect(appInfoSchema.safeParse({ version: 1 }).success).toBe(false);
    expect(appInfoSchema.safeParse({}).success).toBe(false);
  });
});
