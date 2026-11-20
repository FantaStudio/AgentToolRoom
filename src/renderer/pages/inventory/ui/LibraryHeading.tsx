import { ChevronDown, CircleAlert, Folder, FolderCog } from 'lucide-react';
import type { ReactNode, RefObject } from 'react';
import type {
  CatalogueIssue,
  CatalogueSnapshot,
  CatalogueSource,
} from '../../../../contracts/catalogue';
import {
  Button,
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '../../../shared/ui/shadcn';
import { matchesScope } from '../model/catalogueView';
import type { EditorScope } from '../model/catalogueView';
import tray from './assets/toolroom-tray.png';
import styles from './InventoryPage.module.css';
import { formattedDate, issueLabels, scanTime } from './labels';
import { SkillAutoManager } from './SkillAutoManager';

function SourceDisclosure({
  label,
  icon,
  children,
}: Readonly<{
  label: string;
  icon: ReactNode;
  children: ReactNode;
}>) {
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="outline"
          className={styles.disclosureTrigger}
        >
          {icon}
          <span>{label}</span>
          <ChevronDown
            aria-hidden="true"
            className={styles.disclosureChevron}
          />
        </Button>
      </PopoverTrigger>
      <PopoverContent
        aria-label={label}
        align="end"
        className={styles.disclosurePanel}
      >
        {children}
      </PopoverContent>
    </Popover>
  );
}

function SourceProblems({
  issues,
  missing,
}: Readonly<{
  issues: readonly CatalogueIssue[];
  missing: readonly CatalogueSource[];
}>) {
  if (!issues.length && !missing.length) return null;
  const label = issues.length
    ? 'Не все источники прочитаны'
    : 'Не найденные источники';

  return (
    <SourceDisclosure label={label} icon={<CircleAlert aria-hidden="true" />}>
      {issues.length > 0 && (
        <ul>
          {issues.map(({ sourcePath, reason }) => (
            <li key={`${sourcePath}-${reason}`}>
              <strong>{issueLabels[reason]}</strong>
              <code>{sourcePath}</code>
            </li>
          ))}
        </ul>
      )}
      {missing.length > 0 && (
        <>
          {issues.length > 0 && <h2>Не найденные источники</h2>}
          <ul>
            {missing.map(({ sourcePath }) => (
              <li key={sourcePath}>
                <code>{sourcePath}</code>
              </li>
            ))}
          </ul>
        </>
      )}
    </SourceDisclosure>
  );
}

type Props = Readonly<{
  snapshot: CatalogueSnapshot | null;
  scope: EditorScope;
  refreshing: boolean;
  error: string | null;
  sourceControl: RefObject<HTMLButtonElement | null>;
  onSources: () => void;
  guide: ReactNode;
}>;

export function LibraryHeading({
  snapshot,
  scope,
  refreshing,
  error,
  sourceControl,
  onSources,
  guide,
}: Props) {
  const issues =
    snapshot?.issues.filter((issue) => matchesScope(issue.editors, scope)) ??
    [];
  const missing =
    snapshot?.missingSources.filter((source) =>
      matchesScope(source.editors, scope),
    ) ?? [];
  const projects = snapshot?.projects ?? [];
  const scannedAt = snapshot?.scannedAt;

  return (
    <>
      <section className={styles.hero} aria-labelledby="catalogue-title">
        <div className={styles.heroText}>
          <h1 id="catalogue-title">Библиотека инструментов</h1>
          <output className={styles.scanStatus}>
            {refreshing && 'Обновляем каталог…'}
            {!refreshing && scannedAt && (
              <>
                Проверено в{' '}
                <time
                  dateTime={scannedAt}
                  aria-label={formattedDate(scannedAt)}
                >
                  {scanTime(scannedAt)}
                </time>
              </>
            )}
          </output>
          {error && (
            <p className={styles.error} role="alert">
              {error}
            </p>
          )}
        </div>
        <img
          className={styles.tray}
          src={tray}
          alt=""
          width={180}
          height={180}
        />
      </section>
      <div className={styles.libraryTools}>
        <fieldset className={styles.libraryActions}>
          <legend className="sr-only">Управление библиотекой</legend>
          <Button
            type="button"
            variant="outline"
            ref={sourceControl}
            aria-haspopup="dialog"
            onClick={onSources}
          >
            <FolderCog aria-hidden="true" /> Источники
          </Button>
          <SkillAutoManager />
          {guide}
        </fieldset>
        {(issues.length > 0 || missing.length > 0 || projects.length > 0) && (
          <div className={styles.libraryDisclosures}>
            <SourceProblems issues={issues} missing={missing} />
            {projects.length > 0 && (
              <SourceDisclosure
                label="Подключённые папки"
                icon={<Folder aria-hidden="true" />}
              >
                <ul>
                  {projects.map((project) => (
                    <li key={project}>
                      <code>{project}</code>
                    </li>
                  ))}
                </ul>
              </SourceDisclosure>
            )}
          </div>
        )}
      </div>
    </>
  );
}
