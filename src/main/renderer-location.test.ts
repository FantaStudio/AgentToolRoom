import { describe, expect, it } from '@jest/globals';
import { getRendererAsset, getRendererLocation } from './renderer-location';

describe('renderer location', () => {
  it('serves the packaged entry from the application origin', () => {
    expect(getRendererLocation(undefined)).toEqual({
      entry: 'toolroom://app/',
      origin: 'toolroom://app',
    });
  });

  it('accepts the loopback development server', () => {
    expect(getRendererLocation('http://127.0.0.1:1212')).toEqual({
      entry: 'http://127.0.0.1:1212/',
      origin: 'http://127.0.0.1:1212',
    });
  });

  it.each([
    'https://example.invalid/',
    'file:///index.html',
    'http://127.0.0.1:1212/another-page',
  ])('rejects a location outside the development entry: %s', (url) => {
    expect(() => getRendererLocation(url)).toThrow(
      'Invalid Electron development origin',
    );
  });
});

describe('packaged renderer assets', () => {
  it.each([
    ['/', 'index.html'],
    ['/assets/index-A1_B2.js', 'assets/index-A1_B2.js'],
    ['/assets/index-Ab2.css', 'assets/index-Ab2.css'],
  ])('maps %s to the bundled file %s', (request, file) => {
    expect(getRendererAsset(request)).toBe(file);
  });

  it.each(['/unknown.txt', '/assets/subfolder/file.js', '/package.json'])(
    'does not serve unlisted files: %s',
    (request) => {
      expect(getRendererAsset(request)).toBeUndefined();
    },
  );
});
