import { mkdir, mkdtemp, realpath, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, expect, it } from '@jest/globals';
import { hasInstallerRecord } from './skill-lock-write';
import {
  currentRevision,
  InvalidSkillPackage,
  readSkillPackage,
  matchesGitSkillFiles,
  observedSkillBlobs,
} from './skill-package';

const fixtures: string[] = [];

async function syntheticHome() {
  const directory = await mkdtemp(
    path.join(tmpdir(), 'toolroom-skill-package-'),
  );
  fixtures.push(directory);
  return realpath(directory);
}

afterEach(async () => {
  await Promise.all(
    fixtures.splice(0).map((directory) =>
      rm(directory, {
        recursive: true,
        force: true,
      }),
    ),
  );
});

it('reserves a canonical install name even when the prior skill folder is missing', async () => {
  const home = await syntheticHome();
  const shared = path.join(home, '.agents');
  await mkdir(shared);
  await writeFile(
    path.join(shared, '.skill-lock.json'),
    JSON.stringify({
      version: 3,
      skills: { review: { sourceType: 'github', source: 'fixture/other' } },
    }),
  );
  await expect(
    hasInstallerRecord(home, path.join(shared, 'skills/review')),
  ).resolves.toBe(true);
  await expect(
    hasInstallerRecord(home, path.join(shared, 'skills/new')),
  ).resolves.toBe(false);
  await expect(
    hasInstallerRecord(home, path.join(home, '.cursor/skills/review')),
  ).resolves.toBe(false);
});

it.each(['auth.json', 'id_ecdsa_sk', 'id_ed25519_sk', 'id_dsa'])(
  'refuses to copy a skill folder containing %s',
  async (protectedFile) => {
    const home = await syntheticHome();
    const definition = path.join(home, 'SKILL.md');
    await writeFile(definition, '# Synthetic skill\n');
    await writeFile(path.join(home, protectedFile), '{}');
    const revision = await currentRevision(definition);
    if (!revision) throw new Error('Missing fixture definition');
    await expect(readSkillPackage(home, revision)).rejects.toBeInstanceOf(
      InvalidSkillPackage,
    );
  },
);

it('matches line endings per Git blob and rejects edited contents and modes', () => {
  const file = (relative: string, text: string, executable = false) => ({
    relative,
    bytes: Buffer.from(text),
    executable,
  });
  const literal = file('scripts/literal.bat', '@echo off\r\necho literal\r\n');
  const published = observedSkillBlobs([
    literal,
    file('scripts/run.cmd', '@echo off\necho public\n'),
  ]);
  const checkout = (message: string, executable = false) =>
    observedSkillBlobs([
      literal,
      file('scripts/run.cmd', `@echo off\r\necho ${message}\r\n`, executable),
    ]);
  expect(matchesGitSkillFiles(checkout('public'), published)).toBe(true);
  expect(matchesGitSkillFiles(checkout('changed'), published)).toBe(false);
  if (process.platform !== 'win32')
    expect(matchesGitSkillFiles(checkout('public', true), published)).toBe(
      false,
    );
});
