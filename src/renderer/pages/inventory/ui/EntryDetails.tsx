import { CheckCircle2, MinusCircle } from 'lucide-react';
import { useRef, useState } from 'react';
import type { ReactNode } from 'react';
import type {
  CatalogueEntry,
  CatalogueFileRef,
  TrashSkillsResult,
} from '../../../../contracts/catalogue';
import type { SkillUpdateState } from '../../../../contracts/skill-management';
import { useLocale, useText } from '../../../shared/i18n';
import type { Text } from '../../../shared/i18n';
import {
  Button,
  Sheet,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '../../../shared/ui/shadcn';
import { skillRemoval } from '../model/skillRemoval';
import type { SkillRemoval } from '../model/skillRemoval';
import { CatalogueKindBadge } from '../../../shared/ui/catalogue';
import { EntrySource } from './EntrySource';
import styles from './InventoryPage.module.css';
import { formattedDate, originLabel } from './labels';
import { SkillDetails } from './SkillDetails';
import { SkillRemovalDialog } from './SkillRemovalDialog';

function mcpFormatLabel(entry: CatalogueEntry, text: Text) {
  switch (entry.mcpFormat) {
    case 'mcp_servers':
      return 'Codex TOML';
    case 'servers':
      return 'VS Code (servers)';
    case 'mcpServers':
      return 'JSON (mcpServers)';
    case 'mcp':
      return 'JSONC (mcp)';
    case 'mcp.servers':
      return 'JSONC (mcp.servers)';
    case 'context_servers':
      return 'JSONC (context_servers)';
    case 'continue-yaml':
      return 'YAML (mcpServers)';
    default:
      return text('Не указан', 'Not specified');
  }
}

function ConfigState({ enabled }: Readonly<{ enabled: boolean | null }>) {
  const text = useText();
  if (enabled === null)
    return text('В конфиге не указано', 'Not specified in the configuration');
  const StatusIcon = enabled ? CheckCircle2 : MinusCircle;
  return (
    <span className={styles.configState} data-enabled={enabled}>
      <StatusIcon aria-hidden="true" />
      {enabled
        ? text('Включён в конфиге', 'Enabled in the configuration')
        : text('Отключён в конфиге', 'Disabled in the configuration')}
    </span>
  );
}

function McpEvidence({ entry }: Readonly<{ entry: CatalogueEntry }>) {
  const text = useText();
  return (
    <>
      <div>
        <dt>{text('Формат', 'Format')}</dt>
        <dd>{mcpFormatLabel(entry, text)}</dd>
      </div>
      <div>
        <dt>{text('Включение', 'Enabled state')}</dt>
        <dd>
          <ConfigState enabled={entry.enabled} />
        </dd>
      </div>
      <div>
        <dt>{text('Доступность', 'Availability')}</dt>
        <dd>{text('Не проверялась', 'Not checked')}</dd>
      </div>
    </>
  );
}

function Evidence({ entry }: Readonly<{ entry: CatalogueEntry }>) {
  const text = useText();
  const locale = useLocale();
  return (
    <dl className={styles.properties}>
      <div>
        <dt>{text('Область', 'Scope')}</dt>
        <dd>
          {entry.project
            ? text(`Проект ${entry.project}`, `Project ${entry.project}`)
            : text('Пользовательская', 'User')}
        </dd>
      </div>
      <div>
        <dt>{text('Найден в', 'Found in')}</dt>
        <dd className={styles.editors}>
          {[...new Set(entry.origins.map(originLabel))].map((origin) => (
            <span key={origin}>{origin}</span>
          ))}
        </dd>
      </div>
      <div>
        <dt>
          {entry.kind === 'mcp'
            ? text('Конфиг создан', 'Configuration created')
            : text('Файл создан', 'File created')}
        </dt>
        <dd>
          {entry.createdAt ? (
            <time dateTime={entry.createdAt}>
              {formattedDate(entry.createdAt, locale)}
            </time>
          ) : (
            text('Дата недоступна', 'Date unavailable')
          )}
        </dd>
      </div>
      <div>
        <dt>
          {entry.kind === 'mcp'
            ? text('Конфиг изменён', 'Configuration modified')
            : text('Файл изменён', 'File modified')}
        </dt>
        <dd>
          <time dateTime={entry.modifiedAt}>
            {formattedDate(entry.modifiedAt, locale)}
          </time>
        </dd>
      </div>
      {entry.kind === 'mcp' && <McpEvidence entry={entry} />}
    </dl>
  );
}

type Props = Readonly<{
  entry: CatalogueEntry | undefined;
  catalogue: readonly CatalogueEntry[];
  open: boolean;
  onClose: () => void;
  restoreFocus: () => void;
  skillUpdate: SkillUpdateState | undefined;
  skillCheckedAt: string | undefined;
  skillChecking: boolean;
  checkFailed: boolean;
  skillBusy: boolean;
  skillError: string | null;
  skillOperations: ReactNode;
  onMarkSkill: (id: string, own: boolean) => void;
  onCheckSkills: () => void;
  onTrashSkills: (references: CatalogueFileRef[]) => Promise<TrashSkillsResult>;
}>;

export function EntryDetails({
  entry,
  catalogue,
  open,
  onClose,
  restoreFocus,
  skillUpdate,
  skillCheckedAt,
  skillChecking,
  checkFailed,
  skillBusy,
  skillError,
  skillOperations,
  onMarkSkill,
  onCheckSkills,
  onTrashSkills,
}: Props) {
  const text = useText();
  const heading = useRef<HTMLHeadingElement | null>(null);
  const removeTrigger = useRef<HTMLButtonElement>(null);
  const [removal, setRemoval] = useState<SkillRemoval | null>(null);
  const description = entry
    ? (entry.description ??
      text(
        'Описание не указано в источнике.',
        'The source provides no description.',
      ))
    : text(
        'Запись отсутствует в результатах последней проверки.',
        'This entry is absent from the latest scan.',
      );

  return (
    <Sheet
      open={open}
      onOpenChange={(next) => {
        if (!next) onClose();
      }}
    >
      <SheetContent
        className={styles.inspector}
        showCloseButton={false}
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          heading.current?.focus();
        }}
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          restoreFocus();
        }}
      >
        <SheetHeader className={styles.inspectorHeading}>
          <div className={styles.inspectorKind}>
            {entry && <CatalogueKindBadge kind={entry.kind} />}
          </div>
          <SheetTitle ref={heading} tabIndex={-1}>
            {entry?.name ?? text('Запись не найдена', 'Entry not found')}
          </SheetTitle>
          <SheetDescription>{description}</SheetDescription>
          <SheetClose asChild>
            <Button
              type="button"
              variant="outline"
              className={styles.inspectorClose}
            >
              {text('Закрыть', 'Close')}
            </Button>
          </SheetClose>
        </SheetHeader>
        {skillOperations}
        {entry && (
          <>
            <EntrySource
              key={entry.id}
              entry={entry}
              removeTrigger={removeTrigger}
              onRemove={() => {
                setRemoval(skillRemoval(entry, catalogue));
              }}
            />
            <Evidence entry={entry} />
          </>
        )}
        {entry?.skill && !entry.installation && (
          <SkillDetails
            entryId={entry.id}
            evidence={entry.skill}
            update={skillUpdate}
            checkedAt={skillCheckedAt}
            checking={skillChecking}
            checkFailed={checkFailed}
            busy={skillBusy}
            error={skillError}
            onMark={(own) => {
              onMarkSkill(entry.id, own);
            }}
            onCheck={onCheckSkills}
          />
        )}
        {removal && (
          <SkillRemovalDialog
            plan={removal}
            close={() => {
              setRemoval(null);
              if (!entry) onClose();
            }}
            restoreFocus={() => {
              removeTrigger.current?.focus({ preventScroll: true });
            }}
            onTrash={onTrashSkills}
          />
        )}
      </SheetContent>
    </Sheet>
  );
}
