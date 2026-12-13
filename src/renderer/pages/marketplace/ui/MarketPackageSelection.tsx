import { SquareArrowOutUpRight } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type {
  MarketItem,
  MarketPackage,
  MarketReference,
  MarketResolveResult,
} from '../../../../contracts/marketplace';
import {
  attachCatalogueProject,
  getCatalogue,
  openMarketplaceEditor,
  openMarketplaceSource,
  resolveMarketplacePackage,
} from '../../../shared/api';
import { useText } from '../../../shared/i18n';
import type { Text } from '../../../shared/i18n';
import { Button, SelectField } from '../../../shared/ui/shadcn';
import {
  marketSourceLabel,
  resolutionMessages,
} from '../model/marketplaceView';
import { MarketCatalogueName } from './MarketCatalogueName';
import { MarketCategoryLabel } from './MarketCategoryLabel';
import { MarketInstallForm } from './MarketInstallForm';
import { MarketPackageDescription } from './MarketPackageDescription';
import { MarketPackagePopularity } from './MarketPackagePopularity';
import { CatalogueKindBadge } from '../../../shared/ui/catalogue';
import styles from './MarketplacePage.module.css';

const nativeActions: Partial<
  Record<MarketPackage['source'], Parameters<Text>>
> = {
  codex: ['Инструкция Codex', 'Codex instructions'],
  copilot: ['Установить в VS Code', 'Install in VS Code'],
  'claude-official': ['Инструкция Claude Code', 'Claude Code instructions'],
  'claude-community': ['Инструкция Claude Code', 'Claude Code instructions'],
  'claude-work': ['Инструкция Knowledge Work', 'Knowledge Work instructions'],
  cursor: ['Инструкция Cursor', 'Cursor instructions'],
  gemini: ['Инструкция Gemini CLI', 'Gemini CLI instructions'],
};

const agentFormats = {
  toml: 'Codex TOML',
  markdown: 'Markdown',
  'copilot-markdown': 'Copilot .agent.md',
} as const;
const agentTargets = {
  vscode: 'VS Code',
  'github-copilot': 'GitHub Copilot',
} as const;

function AgentInfo({
  agent,
}: Readonly<{ agent: NonNullable<MarketPackage['agent']> }>) {
  const t = useText();
  return (
    <>
      <div>
        <dt>{t('Формат', 'Format')}</dt>
        <dd>{agentFormats[agent.format]}</dd>
      </div>
      {agent.target && (
        <div>
          <dt>{t('Среда запуска', 'Runtime environment')}</dt>
          <dd>{agentTargets[agent.target]}</dd>
        </div>
      )}
      <div>
        <dt>{t('Объявленные инструменты', 'Declared tools')}</dt>
        <dd>
          {agent.tools === null
            ? t('Не указаны', 'Unspecified')
            : agent.tools.join(', ') || t('Нет', 'None')}
        </dd>
      </div>
    </>
  );
}

type PackageDetails = Readonly<{
  view: MarketItem | MarketPackage;
  listing: MarketItem | undefined;
}>;
type PackageLink = 'source' | 'catalogue' | 'editor';

function PackageFacts({
  view,
  listing,
  onOpen,
}: PackageDetails &
  Readonly<{
    onOpen: (target: PackageLink) => void;
  }>) {
  const t = useText();
  const resolved = 'endpoint' in view ? view : null;

  return (
    <dl className={styles.facts}>
      <div>
        <dt>{t('Источник', 'Source')}</dt>
        <dd>
          <Button
            role="link"
            variant="link"
            className={styles.sourceLink}
            onClick={() => {
              onOpen('source');
            }}
          >
            {view.source === 'clawhub'
              ? `${view.origin} ${t('в ClawHub', 'on ClawHub')}`
              : view.origin}
            <SquareArrowOutUpRight aria-hidden="true" />
          </Button>
        </dd>
      </div>
      {listing && (
        <div>
          <dt>{t('Каталог', 'Catalogue')}</dt>
          <dd>
            <MarketCatalogueName
              source={listing.source}
              onOpen={() => {
                onOpen('catalogue');
              }}
            />
          </dd>
        </div>
      )}
      {view.version && (
        <div>
          <dt>{t('Версия', 'Version')}</dt>
          <dd>
            <code>{view.version}</code>
          </dd>
        </div>
      )}
      {resolved?.endpoint && (
        <div>
          <dt>{t('Адрес MCP', 'MCP endpoint')}</dt>
          <dd>
            <code>{resolved.endpoint}</code>
          </dd>
        </div>
      )}
      {resolved?.agent && <AgentInfo agent={resolved.agent} />}
    </dl>
  );
}

function PackageInfo({
  view,
  listing,
  active,
}: PackageDetails & Readonly<{ active: boolean }>) {
  const t = useText();
  const [failedLink, setFailedLink] = useState<string | null>(null);
  const linkAttempt = useRef(0);
  const resolved = 'endpoint' in view ? view : null;
  const installAction =
    resolved?.setup === 'editor' ? nativeActions[view.source] : undefined;

  async function open(target: PackageLink) {
    const attempt = ++linkAttempt.current;
    const catalogue = target === 'catalogue' ? target : undefined;
    const id = catalogue ? (listing?.id ?? view.id) : view.id;
    const result = await (
      target === 'editor'
        ? openMarketplaceEditor(id)
        : openMarketplaceSource(id, catalogue)
    ).catch(() => false);
    if (attempt === linkAttempt.current) setFailedLink(result ? null : id);
  }

  return (
    <>
      <div className={styles.packageMeta}>
        <CatalogueKindBadge kind={view.kind} />
        {listing ? (
          <MarketCategoryLabel category={listing.category} />
        ) : (
          <span>{marketSourceLabel(view.source, t)}</span>
        )}
      </div>
      <h3 className={styles.packageName}>{listing?.name ?? view.name}</h3>
      {listing ? (
        <MarketPackageDescription
          item={listing}
          active={active}
          verified={resolved}
        />
      ) : (
        view.description && <p>{view.description}</p>
      )}
      {listing && <MarketPackagePopularity item={listing} active={active} />}
      <PackageFacts
        view={view}
        listing={listing}
        onOpen={(target) => {
          void open(target);
        }}
      />
      {resolved?.setup === 'configuration' && (
        <p className={styles.notice}>
          {t(
            'Для этого MCP-сервера нужна ручная настройка. Параметры, авторизация и запуск описаны у источника.',
            'This MCP server requires manual setup. See the source for configuration, authentication and launch instructions.',
          )}
        </p>
      )}
      {resolved?.setup === 'editor' && view.source === 'clawhub' && (
        <p className={styles.notice}>
          {t(
            'У ClawHub нет доступной версии для установки. Откройте страницу скилла.',
            'ClawHub has no version available to install. Open the skill page.',
          )}
        </p>
      )}
      {installAction && (
        <div className={styles.nativeInstall}>
          <Button
            variant="outline"
            onClick={() => {
              void open('editor');
            }}
          >
            <SquareArrowOutUpRight aria-hidden="true" />
            {t(...installAction)}
          </Button>
        </div>
      )}
      {(failedLink === view.id || failedLink === listing?.id) && (
        <p role="alert">
          {t('Не удалось открыть ссылку.', 'Could not open the link.')}
        </p>
      )}
    </>
  );
}

function ResolutionNotice({
  state,
  onRetry,
}: Readonly<{
  state: MarketResolveResult['state'] | undefined;
  onRetry: () => void;
}>) {
  const t = useText();
  if (!state)
    return <output>{t('Загружаем пакет…', 'Loading package…')}</output>;
  if (state === 'ready') return null;
  const [russian, english] = resolutionMessages[state];
  return (
    <div className={styles.nativeInstall}>
      <p role="alert">{t(russian, english)}</p>
      {state === 'unavailable' && (
        <Button variant="outline" onClick={onRetry}>
          {t('Повторить', 'Retry')}
        </Button>
      )}
    </div>
  );
}

export function MarketPackageSelection({
  active,
  reference,
  listing,
  canAttach = false,
  working,
  onWorking,
  onLibrary,
}: Readonly<{
  active: boolean;
  reference: MarketReference;
  listing?: MarketItem;
  canAttach?: boolean;
  working: boolean;
  onWorking: (working: boolean) => void;
  onLibrary: () => void;
}>) {
  const t = useText();
  const [attempt, setAttempt] = useState(0);
  const [resolution, setResolution] = useState<{
    attempt: number;
    reference: MarketReference;
    response: MarketResolveResult;
  }>();
  const [projects, setProjects] = useState<readonly string[]>([]);
  const [packageId, setPackageId] = useState('');

  useEffect(() => {
    let current = true;
    void resolveMarketplacePackage(reference)
      .catch((): MarketResolveResult => ({
        state: 'unavailable',
        packages: [],
      }))
      .then((response) => {
        if (current) setResolution({ attempt, reference, response });
      });
    return () => {
      current = false;
    };
  }, [attempt, reference]);

  useEffect(() => {
    if (!active) return;
    let current = true;
    void getCatalogue()
      .then((snapshot) => {
        if (current) setProjects(snapshot.projects);
      })
      .catch(() => undefined);
    return () => {
      current = false;
    };
  }, [active]);

  const response =
    resolution?.attempt === attempt && resolution.reference === reference
      ? resolution.response
      : null;
  const packages = response?.state === 'ready' ? response.packages : [];
  const multiple = packages.length > 1;
  const view = multiple
    ? packages.find(({ id }) => id === packageId)
    : packages[0];
  const visible = view ?? listing;
  const info = visible && (
    <PackageInfo
      key={listing?.id ?? visible.id}
      view={visible}
      listing={listing}
      active={active}
    />
  );

  return (
    <>
      {listing && info}
      <ResolutionNotice
        state={response?.state}
        onRetry={() => {
          setAttempt(attempt + 1);
        }}
      />
      {multiple && (
        <SelectField
          label={t('Пакет в репозитории', 'Package in the repository')}
          placeholder={t('Выберите пакет', 'Choose a package')}
          disabled={working}
          value={packageId}
          options={packages.map(({ id, name, definitionPath }) => ({
            id,
            label: definitionPath ? `${name} (${definitionPath})` : name,
          }))}
          onValueChange={setPackageId}
        />
      )}
      {!listing && info}
      {view?.setup === 'ready' && (
        <MarketInstallForm
          key={`install-${view.id}`}
          view={view}
          projects={projects}
          working={working}
          onWorking={onWorking}
          onLibrary={onLibrary}
          onAttachProject={
            canAttach
              ? async () => {
                  const snapshot = await attachCatalogueProject();
                  if (snapshot) setProjects(snapshot.projects);
                }
              : undefined
          }
        />
      )}
    </>
  );
}
