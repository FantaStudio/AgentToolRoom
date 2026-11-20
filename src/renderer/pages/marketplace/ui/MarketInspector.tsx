import { SquareArrowOutUpRight } from 'lucide-react';
import { Fragment, useEffect, useState } from 'react';
import type { RefObject } from 'react';
import type {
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

function PackageInfo({ view }: Readonly<{ view: MarketPackage }>) {
  const [linkError, setLinkError] = useState(false);
  const installAction =
    view.setup === 'editor' ? nativeActions[view.source] : undefined;

  async function open(editor: boolean) {
    const result = await (
      editor ? openMarketplaceEditor(view.id) : openMarketplaceSource(view.id)
    ).catch(() => false);
    setLinkError(!result);
  }

  return (
    <>
      <div className={styles.packageMeta}>
        <CatalogueKindBadge kind={view.kind} />
        <span>{marketSourceLabels[view.source]}</span>
      </div>
      <h3 className={styles.packageName}>{view.name}</h3>
      {view.description && <p>{view.description}</p>}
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
        {view.endpoint && (
          <div>
            <dt>Адрес MCP</dt>
            <dd>
              <code>{view.endpoint}</code>
            </dd>
          </div>
        )}
        {view.agent && <AgentInfo agent={view.agent} />}
      </dl>
      {view.setup === 'configuration' && (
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
      {linkError && <p role="alert">Не удалось открыть ссылку.</p>}
    </>
  );
}

export function MarketPackageSelection({
  active,
  reference,
  canAttach = false,
  working,
  onWorking,
  onLibrary,
}: Readonly<{
  active: boolean;
  reference: MarketReference;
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
  if (!response) return <output>Загружаем пакет…</output>;
  if (response.state !== 'ready')
    return (
      <div className={styles.nativeInstall}>
        <p role="alert">{resolutionMessages[response.state]}</p>
        {response.state === 'unavailable' && (
          <Button
            variant="outline"
            onClick={() => {
              setAttempt(attempt + 1);
            }}
          >
            Повторить
          </Button>
        )}
      </div>
    );
  const multiple = response.packages.length > 1;
  const view = multiple
    ? response.packages.find(({ id }) => id === packageId)
    : response.packages[0];
  return (
    <>
      {multiple && (
        <SelectField
          label="Пакет в репозитории"
          placeholder="Выберите пакет"
          disabled={working}
          value={packageId}
          options={response.packages.map(({ id, name, definitionPath }) => ({
            id,
            label: definitionPath ? `${name} (${definitionPath})` : name,
          }))}
          onValueChange={setPackageId}
        />
      )}
      {view && (
        <Fragment key={view.id}>
          <PackageInfo view={view} />
          {view.setup === 'ready' && (
            <MarketInstallForm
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
        </Fragment>
      )}
    </>
  );
}

type Props = Readonly<{
  active: boolean;
  selection: Extract<MarketReference, { type: 'id' }>;
  working: boolean;
  heading: RefObject<HTMLHeadingElement | null>;
  onClose: () => void;
  onWorking: (working: boolean) => void;
  onLibrary: () => void;
}>;

export function MarketInspector({
  active,
  selection,
  working,
  heading,
  onClose,
  onWorking,
  onLibrary,
}: Props) {
  return (
    <aside
      className={styles.inspector}
      aria-labelledby="market-inspector-title"
    >
      <header>
        <h2 id="market-inspector-title" ref={heading} tabIndex={-1}>
          Сведения о пакете
        </h2>
        <Button
          variant="outline"
          size="sm"
          disabled={working}
          onClick={onClose}
        >
          Закрыть
        </Button>
      </header>
      <MarketPackageSelection
        active={active}
        key={selection.id}
        reference={selection}
        working={working}
        onWorking={onWorking}
        onLibrary={onLibrary}
      />
    </aside>
  );
}
