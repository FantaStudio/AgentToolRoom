export const impeccableRepository = 'pbakaus/impeccable';

export function isImpeccableRepository(origin: string) {
  return origin.toLowerCase().replace(/\.git$/u, '') === impeccableRepository;
}

export function impeccableLauncherBytes(
  origin: string,
  file: string,
  bytes: Buffer,
  platform = process.platform,
) {
  if (
    platform === 'win32' &&
    file === 'scripts/impeccable.cmd' &&
    isImpeccableRepository(origin)
  ) {
    // The verified Git blob has LF, while the publisher's checkout uses CRLF.
    return Buffer.from(
      bytes.toString('latin1').replaceAll(/\r?\n/gu, '\r\n'),
      'latin1',
    );
  }
  return bytes;
}
