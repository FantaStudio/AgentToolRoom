import {
  ArrowUpRight,
  CircleArrowUp,
  Folder,
  Layers3,
  Puzzle,
} from 'lucide-react';
import type { ReactNode } from 'react';
import type { CatalogueEntry } from '../../../../contracts/catalogue';
import type { SkillUpdateState } from '../../../../contracts/skill-management';
import {
  CatalogueCard,
  catalogueKindLabel,
} from '../../../shared/ui/catalogue';
import { skillOrigin } from '../model/catalogueView';
import { EditorIcon } from './EditorIcon';
import styles from './InventoryPage.module.css';
import {
  compactDate,
  editorLabels,
  formattedDate,
  originLabel,
} from './labels';

export type InspectEntry = (id: string, trigger: HTMLButtonElement) => void;

function cardScope(entry: CatalogueEntry): ReactNode {
  if (entry.project) {
    return (
      <>
        <Folder aria-hidden="true" /> {entry.project}
      </>
    );
  }
  const [editor] = entry.editors;
  const [origin] = entry.origins;
  if (
    origin &&
    (!editor ||
      (entry.origins.length === 1 &&
        originLabel(origin) !== editorLabels[editor]))
  ) {
    return (
      <>
        <Puzzle aria-hidden="true" /> {originLabel(origin)}
      </>
    );
  }
  if (editor && entry.editors.length === 1) {
    return (
      <>
        <EditorIcon scope={editor} /> {editorLabels[editor]}
      </>
    );
  }
  return (
    <>
      <Layers3 aria-hidden="true" /> {entry.editors.length}{' '}
      {entry.editors.length >= 5 ? 'редакторов' : 'редактора'}
    </>
  );
}

export function EntryCard({
  entry,
  update,
  onInspect,
}: Readonly<{
  entry: CatalogueEntry;
  update: SkillUpdateState | undefined;
  onInspect: InspectEntry;
}>) {
  const scope =
    entry.project ?? [...new Set(entry.origins.map(originLabel))].join(', ');
  const dateLabel = entry.kind === 'mcp' ? 'Конфиг изменён' : 'Файл изменён';
  const origin = skillOrigin(entry);
  let skillLabel: string | undefined;
  if (update === 'available') skillLabel = 'Есть обновление';
  else if (origin === 'installed') skillLabel = 'Установлен';
  else if (origin === 'own') skillLabel = 'Свой';

  return (
    <CatalogueCard
      kind={entry.kind}
      aside={
        <>
          {skillLabel && (
            <span
              id={`skill-status-${entry.id}`}
              className={styles.cardSkillStatus}
              data-status={update}
            >
              {update === 'available' && <CircleArrowUp aria-hidden="true" />}
              {skillLabel}
            </span>
          )}
          <ArrowUpRight aria-hidden="true" />
        </>
      }
      title={
        <button
          type="button"
          aria-haspopup="dialog"
          aria-label={`${entry.name}, ${catalogueKindLabel(entry.kind)}, ${scope}`}
          aria-describedby={skillLabel ? `skill-status-${entry.id}` : undefined}
          onClick={(event) => {
            onInspect(entry.id, event.currentTarget);
          }}
        >
          {entry.name}
        </button>
      }
      description={entry.description ?? 'Описание не указано'}
      footer={
        <>
          <span>{cardScope(entry)}</span>
          <time
            dateTime={entry.modifiedAt}
            aria-label={`${dateLabel} ${formattedDate(entry.modifiedAt)}`}
          >
            {compactDate(entry.modifiedAt)}
          </time>
        </>
      }
    />
  );
}
