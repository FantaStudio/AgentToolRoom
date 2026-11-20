import { ArrowRight, Check, ChevronDown, Download } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { Ref } from 'react';
import { isProvider, providers } from '../../../../contracts/catalogue';
import type { ProviderId } from '../../../../contracts/catalogue';
import type {
  MarketInstallResult,
  MarketPackage,
  MarketPlanResult,
} from '../../../../contracts/marketplace';
import {
  installMarketplacePackage,
  planMarketplaceInstall,
} from '../../../shared/api';
import { Button, SelectField } from '../../../shared/ui/shadcn';
import { installMessages } from '../model/marketplaceView';
import styles from './MarketplacePage.module.css';

const personalLocation = 'home';

type InstallStep =
  | { stage: 'choose' | 'planning' }
  | { stage: 'review' | 'installing'; plan: MarketPlanResult }
  | { stage: 'finished'; result: MarketInstallResult };

function ChangedPaths({ paths }: Readonly<{ paths: readonly string[] }>) {
  if (!paths.length) return null;
  return (
    <ul className={styles.paths}>
      {paths.map((file) => (
        <li key={file}>
          <code>{file}</code>
        </li>
      ))}
    </ul>
  );
}

function InstallationPreview({
  plan,
  heading,
  kind,
  describe,
  busy,
  reset,
  install,
}: Readonly<{
  plan: MarketPlanResult;
  heading: Ref<HTMLHeadingElement>;
  kind: MarketPackage['kind'];
  describe: boolean;
  busy: boolean;
  reset: () => void;
  install: () => void;
}>) {
  return (
    <section className={styles.preview} aria-label="Предпросмотр установки">
      <h3 ref={heading} tabIndex={-1}>
        Предпросмотр установки
      </h3>
      {plan.state === 'ready' ? (
        <>
          {describe && plan.description && <p>{plan.description}</p>}
          <ChangedPaths paths={plan.paths} />
          {plan.resources.length > 0 && (
            <details
              className={styles.resources}
              open={plan.resources.length <= 3}
            >
              <summary>
                <ChevronDown aria-hidden="true" />
                Ресурсы каждой папки ({plan.resources.length})
              </summary>
              <ChangedPaths paths={plan.resources} />
            </details>
          )}
          {plan.shared && (
            <p>Эти файлы доступны и другим совместимым провайдерам.</p>
          )}
          {plan.keepsBackup && (
            <p>
              Сохраним предыдущую версию файла. Путь появится после установки.
            </p>
          )}
          {kind === 'mcp' && (
            <p>Подключение проверяется в редакторе после установки.</p>
          )}
          <div className={styles.panelActions}>
            <Button variant="outline" disabled={busy} onClick={reset}>
              Отмена
            </Button>
            <Button disabled={busy} onClick={install}>
              <Download aria-hidden="true" />
              {busy ? 'Устанавливаем…' : 'Подтвердить установку'}
            </Button>
          </div>
        </>
      ) : (
        <>
          <p role="alert">{installMessages[plan.state]}</p>
          <Button variant="outline" onClick={reset}>
            Изменить место
          </Button>
        </>
      )}
    </section>
  );
}

function InstallationOutcome({
  result,
  heading,
  reset,
  onLibrary,
}: Readonly<{
  result: MarketInstallResult;
  heading: Ref<HTMLHeadingElement>;
  reset: () => void;
  onLibrary: () => void;
}>) {
  return (
    <section className={styles.preview} aria-label="Результат установки">
      <h3 ref={heading} tabIndex={-1}>
        Результат установки
      </h3>
      {result.state === 'installed' ? (
        <output className={styles.success}>
          <Check aria-hidden="true" /> Установлено
        </output>
      ) : (
        <p role="alert">{installMessages[result.state]}</p>
      )}
      <ChangedPaths paths={result.paths} />
      {result.backupPath && (
        <div className={styles.paths}>
          <span>Сохранённая версия</span>
          <code>{result.backupPath}</code>
        </div>
      )}
      <div className={styles.panelActions}>
        <Button variant="outline" onClick={reset}>
          Другое место
        </Button>
        {result.paths.length > 0 && (
          <Button onClick={onLibrary}>
            В библиотеку <ArrowRight aria-hidden="true" />
          </Button>
        )}
      </div>
    </section>
  );
}

type Props = Readonly<{
  view: MarketPackage;
  projects: readonly string[];
  onWorking: (working: boolean) => void;
  onLibrary: () => void;
}>;

function DestinationSummary({
  provider,
  project,
}: Readonly<{
  provider: ProviderId | '';
  project: string;
}>) {
  return (
    <div className={styles.destinationSummary}>
      <span>{provider && providers[provider]}</span>
      <span>
        {project === personalLocation
          ? 'Личные настройки'
          : 'Подключённый проект'}
      </span>
    </div>
  );
}

export function MarketInstallForm({
  view,
  projects,
  onWorking,
  onLibrary,
}: Props) {
  const [provider, setProvider] = useState<ProviderId | ''>(
    view.providers.length === 1 ? (view.providers[0] ?? '') : '',
  );
  const [project, setProject] = useState(personalLocation);
  const [step, setStep] = useState<InstallStep>({ stage: 'choose' });
  const previewHeading = useRef<HTMLHeadingElement>(null);
  const resultHeading = useRef<HTMLHeadingElement>(null);
  const submit = useRef<HTMLButtonElement>(null);
  const returning = useRef(false);
  const busy = step.stage === 'planning' || step.stage === 'installing';

  useEffect(() => {
    if (step.stage === 'review') previewHeading.current?.focus();
    if (step.stage === 'finished') resultHeading.current?.focus();
    if (step.stage === 'choose' && returning.current) {
      returning.current = false;
      submit.current?.focus();
    }
  }, [step.stage]);

  async function preview() {
    if (!provider || busy) return;
    setStep({ stage: 'planning' });
    let plan: MarketPlanResult;
    try {
      plan = await planMarketplaceInstall(view.id, {
        provider,
        project: project === personalLocation ? null : project,
      });
    } catch {
      plan = {
        state: 'unavailable',
        ticket: null,
        paths: [],
        shared: false,
        keepsBackup: false,
        resources: [],
        description: null,
      };
    }
    setStep({ stage: 'review', plan });
  }

  function reset() {
    returning.current = true;
    setStep({ stage: 'choose' });
  }

  async function install() {
    if (step.stage !== 'review' || !step.plan.ticket) return;
    setStep({ stage: 'installing', plan: step.plan });
    onWorking(true);
    try {
      setStep({
        stage: 'finished',
        result: await installMarketplacePackage(step.plan.ticket),
      });
    } catch {
      setStep({
        stage: 'finished',
        result: { state: 'failed', paths: [], backupPath: null },
      });
    } finally {
      onWorking(false);
    }
  }

  const shownPlan = 'plan' in step ? step.plan : null;
  const showDestination =
    shownPlan?.state !== 'ready' && step.stage !== 'finished';
  return (
    <div className={styles.installBody}>
      {showDestination ? (
        <div className={styles.fields}>
          <SelectField
            label="Провайдер"
            value={provider}
            placeholder="Выберите провайдера"
            disabled={busy}
            options={view.providers.map((id) => ({ id, label: providers[id] }))}
            onValueChange={(value) => {
              if (!isProvider(value)) return;
              setProvider(value);
              setStep({ stage: 'choose' });
            }}
          />
          <SelectField
            label="Куда установить"
            value={project}
            disabled={busy}
            options={[
              { id: personalLocation, label: 'Личные настройки' },
              ...projects.map((directory) => ({
                id: directory,
                label: directory,
              })),
            ]}
            onValueChange={(value) => {
              setProject(value);
              setStep({ stage: 'choose' });
            }}
          />
          {projects.length === 0 && (
            <p>Чтобы выбрать проект, подключите его папку в библиотеке.</p>
          )}
        </div>
      ) : (
        <DestinationSummary provider={provider} project={project} />
      )}
      {(step.stage === 'choose' || step.stage === 'planning') && (
        <Button
          ref={submit}
          disabled={!provider || busy}
          onClick={() => {
            void preview();
          }}
        >
          {busy ? 'Проверяем место…' : 'Предпросмотр установки'}
        </Button>
      )}
      {shownPlan && (
        <InstallationPreview
          plan={shownPlan}
          heading={previewHeading}
          kind={view.kind}
          describe={!view.description}
          busy={busy}
          reset={reset}
          install={() => {
            void install();
          }}
        />
      )}
      {step.stage === 'finished' && (
        <InstallationOutcome
          result={step.result}
          heading={resultHeading}
          reset={reset}
          onLibrary={onLibrary}
        />
      )}
    </div>
  );
}
