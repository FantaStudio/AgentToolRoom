export const appScheme = 'toolroom';
export const appOrigin = `${appScheme}://app`;
export const appEntry = `${appOrigin}/`;

export function getRendererLocation(devUrl: string | undefined) {
  if (devUrl === undefined) return { entry: appEntry, origin: appOrigin };

  const url = new URL(devUrl);
  if (
    url.protocol !== 'http:' ||
    url.hostname !== '127.0.0.1' ||
    url.username ||
    url.password ||
    url.pathname !== '/' ||
    url.search ||
    url.hash
  ) {
    throw new Error('Invalid Electron development origin');
  }
  return { entry: url.href, origin: url.origin };
}

export function getRendererAsset(pathname: string): string | undefined {
  if (pathname === '/' || pathname === '/index.html') return 'index.html';

  if (/^\/assets\/[A-Za-z0-9_-]+\.(js|css|png|svg|woff2)$/.test(pathname)) {
    return pathname.slice(1);
  }

  return undefined;
}
