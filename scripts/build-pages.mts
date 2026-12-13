import {
  cp,
  mkdir,
  mkdtemp,
  readFile,
  rename,
  rm,
  writeFile,
} from 'node:fs/promises';
import path from 'node:path';
import { argv } from 'node:process';

type PageCopy = {
  title: string;
  description: string;
  socialDescription: string;
  socialLocale: string;
  skipToContent: string;
  siteNavigation: string;
  features: string;
  demos: string;
  documentation: string;
  siteLanguage: string;
  projectLinks: string;
  license: string;
  releases: string;
  contributors: string;
  prerelease: string;
  stableRelease: string;
};

type PublishedRelease = {
  tag: string;
  publishedAt: string;
  prerelease: boolean;
};

const translations = {
  ru: {
    title: 'Agent Toolroom — каталог скиллов, MCP-серверов и агентов',
    description:
      'Найдите скиллы, настройки MCP-серверов и агентов из Codex, Claude Code, Cursor и VS Code в Agent Toolroom. Устанавливайте и обновляйте скиллы на macOS и Windows.',
    socialDescription:
      'Локальный каталог скиллов, настроек MCP-серверов и агентов для macOS и Windows.',
    socialLocale: 'ru_RU',
    skipToContent: 'К содержанию',
    siteNavigation: 'Разделы сайта',
    features: 'Возможности',
    demos: 'Демо',
    documentation: 'Документация',
    siteLanguage: 'Язык сайта',
    projectLinks: 'Ссылки на проект',
    license: 'Лицензия MIT',
    releases: 'Релизы',
    contributors: 'Участники',
    prerelease: 'Ранний доступ',
    stableRelease: 'Стабильный релиз',
  },
  en: {
    title: 'Agent Toolroom — AI Skill Manager and MCP Catalogue',
    description:
      'Find your AI skills, MCP server configurations and custom agents across Codex, Claude Code, Cursor and VS Code. Manage skills on macOS and Windows.',
    socialDescription:
      'A local catalogue of AI skills, MCP server configurations and custom agents for macOS and Windows.',
    socialLocale: 'en_GB',
    skipToContent: 'Skip to content',
    siteNavigation: 'Site sections',
    features: 'Features',
    demos: 'Demos',
    documentation: 'Docs',
    siteLanguage: 'Site language',
    projectLinks: 'Project links',
    license: 'MIT license',
    releases: 'Releases',
    contributors: 'Contributors',
    prerelease: 'Early preview',
    stableRelease: 'Stable release',
  },
} satisfies Record<'ru' | 'en', PageCopy>;

const russianCanonicalUrl = 'https://fantastudio.github.io/AgentToolRoom/';
const englishCanonicalUrl = `${russianCanonicalUrl}en/`;
const projectDirectory = path.resolve(import.meta.dirname, '..');
const sourceDirectory = path.join(projectDirectory, 'site');
const outputParent = path.join(projectDirectory, '.local');
const outputDirectory = path.join(outputParent, 'pages');
const manifestPath = argv[2] ?? path.join(sourceDirectory, 'releases.json');
const changelogPath = argv[3] ?? path.join(projectDirectory, 'CHANGELOG.md');

const [layout, russianContent, englishContent, manifestText] =
  await Promise.all([
    readFile(path.join(sourceDirectory, 'layout.html'), 'utf8'),
    readFile(path.join(sourceDirectory, 'content', 'ru.html'), 'utf8'),
    readFile(path.join(sourceDirectory, 'content', 'en.html'), 'utf8'),
    readFile(manifestPath, 'utf8'),
  ]);
const releaseBase = 'https://github.com/FantaStudio/AgentToolRoom/releases';
const manifest: unknown = JSON.parse(manifestText);
const releases = publishedReleases(manifest);
const [latest] = releases;

const russian = renderPage('ru', russianContent);
const english = renderPage('en', englishContent);
const sitemap = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <url><loc>${russianCanonicalUrl}</loc></url>
  <url><loc>${englishCanonicalUrl}</loc></url>
</urlset>
`;

await mkdir(outputParent, { recursive: true });
const stagingDirectory = await mkdtemp(path.join(outputParent, 'pages-'));
try {
  const englishDirectory = path.join(stagingDirectory, 'en');
  const mediaDirectory = path.join(stagingDirectory, 'media');
  await mkdir(englishDirectory);
  await Promise.all([
    writeFile(path.join(stagingDirectory, 'index.html'), russian),
    writeFile(path.join(englishDirectory, 'index.html'), english),
    cp(changelogPath, path.join(stagingDirectory, 'CHANGELOG.md')),
    writeFile(path.join(stagingDirectory, 'sitemap.xml'), sitemap),
    cp(
      path.join(sourceDirectory, 'styles.css'),
      path.join(stagingDirectory, 'styles.css'),
    ),
    cp(path.join(sourceDirectory, 'media'), mediaDirectory, {
      recursive: true,
    }),
  ]);
  await Promise.all([
    writeFile(path.join(mediaDirectory, 'release.svg'), releaseBadge('en')),
    writeFile(path.join(mediaDirectory, 'release.ru.svg'), releaseBadge('ru')),
  ]);
  await rm(outputDirectory, { recursive: true, force: true });
  await rename(stagingDirectory, outputDirectory);
} finally {
  await rm(stagingDirectory, { recursive: true, force: true });
}

function releaseBadge(language: keyof typeof translations): string {
  const copy = translations[language];
  const status = latest.prerelease ? copy.prerelease : copy.stableRelease;
  const label = `${latest.tag} ${status}`;
  const width = Math.ceil(label.length * 7.5 + 16);
  const title = escapeHtml(label);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${String(width)}" height="22" role="img" aria-label="${title}">
  <rect width="${String(width)}" height="22" rx="4" fill="#50358a"/>
  <text x="${String(width / 2)}" y="15" text-anchor="middle" fill="#fff" font-family="Verdana,sans-serif" font-size="11">${title}</text>
</svg>\n`;
}

function renderPage(
  language: keyof typeof translations,
  content: string,
): string {
  const isEnglish = language === 'en';
  const copy = translations[language];
  const date = new Intl.DateTimeFormat(language, {
    dateStyle: 'medium',
    timeZone: 'UTC',
  });
  const history = releases
    .slice(0, 8)
    .map((release) => {
      const status = release.prerelease ? copy.prerelease : copy.stableRelease;
      return `<li><a href="${releaseBase}/tag/${release.tag}">${release.tag}</a><time datetime="${escapeHtml(release.publishedAt)}">${escapeHtml(date.format(new Date(release.publishedAt)))}</time><span>${escapeHtml(status)}</span></li>`;
    })
    .join('\n');
  const substitutions = new Map(
    Object.entries({
      ...copy,
      releaseTag: latest.tag,
      version: latest.tag.slice(1),
      releaseStatus: latest.prerelease ? copy.prerelease : copy.stableRelease,
      releaseUrl: `${releaseBase}/tag/${latest.tag}`,
      downloadUrl: `${releaseBase}/download/${latest.tag}`,
      language,
      canonicalUrl: isEnglish ? englishCanonicalUrl : russianCanonicalUrl,
      russianCanonicalUrl,
      englishCanonicalUrl,
      alternateSocialLocale: translations[isEnglish ? 'ru' : 'en'].socialLocale,
      russianUrl: isEnglish ? '../' : './',
      englishUrl: isEnglish ? './' : 'en/',
      russianCurrent: isEnglish ? 'false' : 'page',
      englishCurrent: isEnglish ? 'page' : 'false',
    }),
  );
  const htmlSlots = new Map([['releaseHistory', history]]);
  const fill = (template: string): string =>
    template.replaceAll(/\{\{\s*(\w+)\s*\}\}/g, (_match, field: string) => {
      const html = htmlSlots.get(field);
      if (html !== undefined) {
        return html;
      }

      const value = substitutions.get(field);
      if (value === undefined) {
        throw new Error(`Unknown Pages layout field: ${field}`);
      }
      return escapeHtml(value);
    });
  htmlSlots.set('content', fill(content.trim()));
  return fill(layout);
}

function publishedReleases(
  manifest: unknown,
): readonly [PublishedRelease, ...PublishedRelease[]] {
  if (
    typeof manifest !== 'object' ||
    manifest === null ||
    !('releases' in manifest) ||
    !Array.isArray(manifest.releases) ||
    !manifest.releases.every(isPublishedRelease)
  ) {
    throw new Error('Invalid Pages release manifest.');
  }
  const [latest, ...history] = manifest.releases;
  if (!latest) {
    throw new Error('Pages requires a published release.');
  }
  return [latest, ...history];
}

function isPublishedRelease(value: unknown): value is PublishedRelease {
  return (
    typeof value === 'object' &&
    value !== null &&
    'tag' in value &&
    typeof value.tag === 'string' &&
    /^v\d+\.\d+\.\d+$/.test(value.tag) &&
    'publishedAt' in value &&
    typeof value.publishedAt === 'string' &&
    Number.isFinite(Date.parse(value.publishedAt)) &&
    'prerelease' in value &&
    typeof value.prerelease === 'boolean'
  );
}

function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}
