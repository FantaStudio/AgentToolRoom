import { SquareArrowOutUpRight } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { RefObject, SubmitEvent } from 'react';
import type {
  MarketPackage,
  MarketReference,
  MarketResolveResult,
} from '../../../../contracts/marketplace';
import {
  getCatalogue,
  openMarketplaceEditor,
  openMarketplaceSource,
  resolveMarketplacePackage,
} from '../../../shared/api';
import { Button, Input } from '../../../shared/ui/shadcn';
import {
  marketSourceLabels,
  resolutionMessages,
} from '../model/marketplaceView';
import { MarketInstallForm } from './MarketInstallForm';
import { MarketKindLabel } from './MarketKindLabel';
import styles from './MarketplacePage.module.css';

export type MarketSelection = { reference: MarketReference };

function PackageInfo({ view }: Readonly<{ view: MarketPackage }>) {
  const [linkError, setLinkError] = useState(false);

  async function open(editor: boolean) {
    const result = await (
      editor ? openMarketplaceEditor(view.id) : openMarketplaceSource(view.id)
    ).catch(() => false);
    setLinkError(!result);
  }

  return (
    <>
      <div className={styles.packageMeta}>
        <MarketKindLabel kind={view.kind} />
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
              {view.origin}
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
      </dl>
      {view.setup === 'configuration' && (
        <p className={styles.notice}>
          Для этого MCP-сервера нужна ручная настройка. Параметры, авторизация и
          запуск описаны у источника.
        </p>
      )}
      {view.setup === 'editor' && (
        <div className={styles.nativeInstall}>
          <p>
            {view.source === 'codex'
              ? 'Найдите этот плагин в разделе Plugins в Codex.'
              : 'Подтвердите установку пакета в VS Code.'}
          </p>
          <Button
            variant="outline"
            onClick={() => {
              void open(true);
            }}
          >
            <SquareArrowOutUpRight aria-hidden="true" />
            {view.source === 'codex'
              ? 'Инструкция Codex'
              : 'Установить в VS Code'}
          </Button>
        </div>
      )}
      {linkError && <p role="alert">Не удалось открыть ссылку.</p>}
    </>
  );
}

function PackageSelection({
  selection,
  working,
  onWorking,
  onLibrary,
}: Readonly<{
  selection: MarketSelection;
  working: boolean;
  onWorking: (working: boolean) => void;
  onLibrary: () => void;
}>) {
  const [attempt, setAttempt] = useState(0);
  const [resolution, setResolution] = useState<{
    attempt: number;
    response: MarketResolveResult;
  }>();
  const [projects, setProjects] = useState<readonly string[]>([]);
  const [packageId, setPackageId] = useState('');

  useEffect(() => {
    let current = true;
    void resolveMarketplacePackage(selection.reference)
      .catch((): MarketResolveResult => ({
        state: 'unavailable',
        packages: [],
      }))
      .then((response) => {
        if (current) setResolution({ attempt, response });
      });
    void getCatalogue()
      .then((snapshot) => {
        if (current) setProjects(snapshot.projects);
      })
      .catch(() => undefined);
    return () => {
      current = false;
    };
  }, [attempt, selection.reference]);

  const response = resolution?.attempt === attempt ? resolution.response : null;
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
        <label className={styles.packageChoice}>
          <span>Пакет в репозитории</span>
          <select
            disabled={working}
            value={packageId}
            onChange={(event) => {
              setPackageId(event.currentTarget.value);
            }}
          >
            <option value="" disabled>
              Выберите пакет
            </option>
            {response.packages.map(({ id, name, url }) => (
              <option key={id} value={id}>
                {name} ({new URL(url).pathname.split('/').slice(4).join('/')})
              </option>
            ))}
          </select>
        </label>
      )}
      {view && <PackageInfo key={view.id} view={view} />}
      {view?.setup === 'ready' && (
        <MarketInstallForm
          key={view.id}
          view={view}
          projects={projects}
          onWorking={onWorking}
          onLibrary={onLibrary}
        />
      )}
    </>
  );
}

function ImportLink({
  disabled,
  onResolve,
}: Readonly<{
  disabled: boolean;
  onResolve: (selection: MarketSelection) => void;
}>) {
  const [address, setAddress] = useState('');
  const [invalid, setInvalid] = useState(false);

  function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (disabled) return;
    const url = URL.parse(address.trim());
    if (
      url?.origin !== 'https://github.com' ||
      url.search ||
      url.hash ||
      url.username ||
      url.password
    ) {
      setInvalid(true);
      return;
    }
    onResolve({ reference: { type: 'url', url: url.href } });
  }

  return (
    <form className={styles.fields} onSubmit={submit} noValidate>
      <label htmlFor="market-import-url">Публичная ссылка GitHub</label>
      <Input
        id="market-import-url"
        type="url"
        maxLength={2048}
        disabled={disabled}
        autoComplete="off"
        value={address}
        placeholder="https://github.com/owner/repository"
        aria-invalid={invalid}
        aria-describedby={
          invalid ? 'market-import-error' : 'market-import-help'
        }
        onChange={(event) => {
          setAddress(event.currentTarget.value);
          setInvalid(false);
        }}
      />
      {invalid ? (
        <p id="market-import-error" role="alert">
          {resolutionMessages.invalid}
        </p>
      ) : (
        <p id="market-import-help">
          Репозиторий, папка скилла или файл агента.
        </p>
      )}
      <Button type="submit" disabled={disabled || !address.trim()}>
        Найти пакет
      </Button>
    </form>
  );
}

type Props = Readonly<{
  selection: MarketSelection | null;
  byLink: boolean;
  working: boolean;
  heading: RefObject<HTMLHeadingElement | null>;
  onClose: () => void;
  onResolve: (selection: MarketSelection) => void;
  onWorking: (working: boolean) => void;
  onLibrary: () => void;
}>;

export function MarketInspector({
  selection,
  byLink,
  working,
  heading,
  onClose,
  onResolve,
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
          {byLink ? 'Добавить по ссылке' : 'Сведения о пакете'}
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
      {byLink && <ImportLink disabled={working} onResolve={onResolve} />}
      {selection && (
        <PackageSelection
          key={JSON.stringify(selection.reference)}
          selection={selection}
          working={working}
          onWorking={onWorking}
          onLibrary={onLibrary}
        />
      )}
    </aside>
  );
}
