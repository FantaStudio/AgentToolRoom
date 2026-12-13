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

type PageCopy = {
  title: string;
  description: string;
  socialDescription: string;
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
};

const translations = {
  ru: {
    title: 'Agent Toolroom — локальный каталог инструментов для ИИ-агентов',
    description:
      'Agent Toolroom собирает скиллы, MCP-серверы и агентов в локальную библиотеку. Демо, установка и документация для macOS и Windows.',
    socialDescription:
      'Открытый локальный каталог инструментов для ИИ-агентов.',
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
  },
  en: {
    title: 'Agent Toolroom — Local tools for AI agents',
    description:
      'Agent Toolroom brings your skills, MCP servers, and agents into one local library. Explore demos and installation guides for macOS and Windows.',
    socialDescription: 'An open-source local catalogue of tools for AI agents.',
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
  },
} satisfies Record<'ru' | 'en', PageCopy>;

const projectDirectory = path.resolve(import.meta.dirname, '..');
const sourceDirectory = path.join(projectDirectory, 'site');
const outputParent = path.join(projectDirectory, '.local');
const outputDirectory = path.join(outputParent, 'pages');

const [layout, russianContent, englishContent] = await Promise.all([
  readFile(path.join(sourceDirectory, 'layout.html'), 'utf8'),
  readFile(path.join(sourceDirectory, 'content', 'ru.html'), 'utf8'),
  readFile(path.join(sourceDirectory, 'content', 'en.html'), 'utf8'),
]);

const russian = renderPage('ru', russianContent);
const english = renderPage('en', englishContent);
await mkdir(outputParent, { recursive: true });
const stagingDirectory = await mkdtemp(path.join(outputParent, 'pages-'));
try {
  const englishDirectory = path.join(stagingDirectory, 'en');
  await mkdir(englishDirectory);
  await Promise.all([
    writeFile(path.join(stagingDirectory, 'index.html'), russian),
    writeFile(path.join(englishDirectory, 'index.html'), english),
    cp(
      path.join(sourceDirectory, 'styles.css'),
      path.join(stagingDirectory, 'styles.css'),
    ),
    cp(
      path.join(sourceDirectory, 'media'),
      path.join(stagingDirectory, 'media'),
      { recursive: true },
    ),
  ]);
  await rm(outputDirectory, { recursive: true, force: true });
  await rename(stagingDirectory, outputDirectory);
} finally {
  await rm(stagingDirectory, { recursive: true, force: true });
}

function renderPage(
  language: keyof typeof translations,
  content: string,
): string {
  const isEnglish = language === 'en';
  const substitutions = new Map(
    Object.entries({
      ...translations[language],
      language,
      russianUrl: isEnglish ? '../' : './',
      englishUrl: isEnglish ? './' : 'en/',
      russianCurrent: isEnglish ? 'false' : 'page',
      englishCurrent: isEnglish ? 'page' : 'false',
    }),
  );
  return layout.replaceAll(/\{\{\s*(\w+)\s*\}\}/g, (_match, field: string) => {
    if (field === 'content') {
      return content.trim();
    }

    const value = substitutions.get(field);
    if (value === undefined) {
      throw new Error(`Unknown Pages layout field: ${field}`);
    }
    return value
      .replaceAll('&', '&amp;')
      .replaceAll('<', '&lt;')
      .replaceAll('>', '&gt;')
      .replaceAll('"', '&quot;');
  });
}
