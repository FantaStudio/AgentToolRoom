import { CheckCircle2, MinusCircle } from 'lucide-react';
import { useRef, useState } from 'react';
import type { ReactNode } from 'react';
import type {
  CatalogueEntry,
  CatalogueFileRef,
  TrashSkillsResult,
} from '../../../../contracts/catalogue';
import type { SkillUpdateState } from '../../../../contracts/skill-management';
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

function mcpFormatLabel(entry: CatalogueEntry) {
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
      return 'Не указан';
  }
}

function ConfigState({ enabled }: Readonly<{ enabled: boolean | null }>) {
  if (enabled === null) return 'В конфиге не указано';
  const StatusIcon = enabled ? CheckCircle2 : MinusCircle;
  return (
    <span className={styles.configState} data-enabled={enabled}>
      <StatusIcon aria-hidden="true" />
      {enabled ? 'Включён в конфиге' : 'Отключён в конфиге'}
    </span>
  );
}

function McpEvidence({ entry }: Readonly<{ entry: CatalogueEntry }>) {
  return (
    <>
      <div>
        <dt>Формат</dt>
        <dd>{mcpFormatLabel(entry)}</dd>
      </div>
      <div>
        <dt>Включение</dt>
        <dd>
          <ConfigState enabled={entry.enabled} />
        </dd>
      </div>
      <div>
        <dt>Доступность</dt>
        <dd>Не проверялась</dd>
      </div>
    </>
  );
}

function Evidence({ entry }: Readonly<{ entry: CatalogueEntry }>) {
  return (
    <dl className={styles.properties}>
      <div>
        <dt>Область</dt>
        <dd>
          {entry.project ? `Проект ${entry.project}` : 'Пользовательская'}
        </dd>
      </div>
      <div>
        <dt>Найден в</dt>
        <dd className={styles.editors}>
          {[...new Set(entry.origins.map(originLabel))].map((origin) => (
            <span key={origin}>{origin}</span>
          ))}
        </dd>
      </div>
      <div>
        <dt>{entry.kind === 'mcp' ? 'Конфиг создан' : 'Файл создан'}</dt>
        <dd>
          {entry.createdAt ? (
            <time dateTime={entry.createdAt}>
              {formattedDate(entry.createdAt)}
            </time>
          ) : (
            'Дата недоступна'
          )}
        </dd>
      </div>
      <div>
        <dt>{entry.kind === 'mcp' ? 'Конфиг изменён' : 'Файл изменён'}</dt>
        <dd>
          <time dateTime={entry.modifiedAt}>
            {formattedDate(entry.modifiedAt)}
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
  const heading = useRef<HTMLHeadingElement | null>(null);
  const removeTrigger = useRef<HTMLButtonElement>(null);
  const [removal, setRemoval] = useState<SkillRemoval | null>(null);
  const description = entry
    ? (entry.description ?? 'Описание не указано в источнике.')
    : 'Запись отсутствует в результатах последней проверки.';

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
            {entry?.name ?? 'Запись не найдена'}
          </SheetTitle>
          <SheetDescription>{description}</SheetDescription>
          <SheetClose asChild>
            <Button
              type="button"
              variant="outline"
              className={styles.inspectorClose}
            >
              Закрыть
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
