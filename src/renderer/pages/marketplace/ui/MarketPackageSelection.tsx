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
import { Button, SelectField } from '../../../shared/ui/shadcn';
import {
  marketSourceLabels,
  resolutionMessages,
} from '../model/marketplaceView';
import { MarketDescription } from './MarketDescription';
import { MarketInstallForm } from './MarketInstallForm';
import { CatalogueKindBadge } from '../../../shared/ui/catalogue';
import styles from './MarketplacePage.module.css';

const nativeActions: Partial<Record<MarketPackage['source'], string>> = {
  codex: 'Инструкция Codex',
  copilot: 'Установить в VS Code',
  'claude-official': 'Инструкция Claude Code',
  'claude-community': 'Инструкция Claude Code',
  'claude-work': 'Инструкция Knowledge Work',
  cursor: 'Инструкция Cursor',
  gemini: 'Инструкция Gemini CLI',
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
  return (
    <>
      <div>
        <dt>Формат</dt>
        <dd>{agentFormats[agent.format]}</dd>
      </div>
      {agent.target && (
        <div>
          <dt>Среда запуска</dt>
          <dd>{agentTargets[agent.target]}</dd>
        </div>
      )}
      <div>
        <dt>Объявленные инструменты</dt>
        <dd>
          {agent.tools === null
            ? 'Не указаны'
            : agent.tools.join(', ') || 'Нет'}
        </dd>
      </div>
    </>
  );
}

function PackageInfo({ view }: Readonly<{ view: MarketItem | MarketPackage }>) {
  const [failedLink, setFailedLink] = useState<string | null>(null);
  const linkAttempt = useRef(0);
  const resolved = 'endpoint' in view ? view : null;
  const installAction =
    resolved?.setup === 'editor' ? nativeActions[view.source] : undefined;

  async function open(editor: boolean) {
    const attempt = ++linkAttempt.current;
    const result = await (
      editor ? openMarketplaceEditor(view.id) : openMarketplaceSource(view.id)
    ).catch(() => false);
    if (attempt === linkAttempt.current) setFailedLink(result ? null : view.id);
  }

  return (
    <>
      <div className={styles.packageMeta}>
        <CatalogueKindBadge kind={view.kind} />
        <span>{marketSourceLabels[view.source]}</span>
      </div>
      <h3 className={styles.packageName}>{view.name}</h3>
      {view.description ? (
        <p>{view.description}</p>
      ) : (
        view.loadDescription && (
          <p>
            <MarketDescription id={view.id} />
          </p>
        )
      )}
      <dl className={styles.facts}>
        <div>
          <dt>Источник</dt>
          <dd>
            <Button
              role="link"
              variant="link"
              className={styles.sourceLink}
              onClick={() => {
                void open(false);
              }}
            >
              {view.source === 'clawhub'
                ? `${view.origin} в ClawHub`
                : view.origin}
              <SquareArrowOutUpRight aria-hidden="true" />
            </Button>
          </dd>
        </div>
        {view.version && (
          <div>
            <dt>Версия</dt>
            <dd>
              <code>{view.version}</code>
            </dd>
          </div>
        )}
        {resolved?.endpoint && (
          <div>
            <dt>Адрес MCP</dt>
            <dd>
              <code>{resolved.endpoint}</code>
            </dd>
          </div>
        )}
        {resolved?.agent && <AgentInfo agent={resolved.agent} />}
      </dl>
      {resolved?.setup === 'configuration' && (
        <p className={styles.notice}>
          Для этого MCP-сервера нужна ручная настройка. Параметры, авторизация и
          запуск описаны у источника.
        </p>
      )}
      {installAction && (
        <div className={styles.nativeInstall}>
          <Button
            variant="outline"
            onClick={() => {
              void open(true);
            }}
          >
            <SquareArrowOutUpRight aria-hidden="true" />
            {installAction}
          </Button>
        </div>
      )}
      {failedLink === view.id && <p role="alert">Не удалось открыть ссылку.</p>}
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
  if (!state) return <output>Загружаем пакет…</output>;
  if (state === 'ready') return null;
  return (
    <div className={styles.nativeInstall}>
      <p role="alert">{resolutionMessages[state]}</p>
      {state === 'unavailable' && (
        <Button variant="outline" onClick={onRetry}>
          Повторить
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
    <PackageInfo key={listing?.id ?? visible.id} view={visible} />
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
          label="Пакет в репозитории"
          placeholder="Выберите пакет"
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
