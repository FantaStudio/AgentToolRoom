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
import { useLocale, useText } from '../../../shared/i18n';
import type { Text } from '../../../shared/i18n';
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

function cardScope(entry: CatalogueEntry, text: Text): ReactNode {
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
      {entry.editors.length >= 5
        ? text('редакторов', 'editors')
        : text('редактора', 'editors')}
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
  const text = useText();
  const locale = useLocale();
  const scope =
    entry.project ?? [...new Set(entry.origins.map(originLabel))].join(', ');
  const dateLabel =
    entry.kind === 'mcp'
      ? text('Конфиг изменён', 'Configuration modified')
      : text('Файл изменён', 'File modified');
  const origin = skillOrigin(entry);
  let skillLabel: string | undefined;
  if (update === 'available')
    skillLabel = text('Есть обновление', 'Update available');
  else if (origin === 'installed') skillLabel = text('Установлен', 'Installed');
  else if (origin === 'own') skillLabel = text('Свой', 'Own skill');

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
          aria-label={`${entry.name}, ${catalogueKindLabel(entry.kind, text)}, ${scope}`}
          aria-describedby={skillLabel ? `skill-status-${entry.id}` : undefined}
          onClick={(event) => {
            onInspect(entry.id, event.currentTarget);
          }}
        >
          {entry.name}
        </button>
      }
      description={
        entry.description ??
        text('Описание не указано', 'No description provided')
      }
      footer={
        <>
          <span>{cardScope(entry, text)}</span>
          <time
            dateTime={entry.modifiedAt}
            aria-label={`${dateLabel} ${formattedDate(entry.modifiedAt, locale)}`}
          >
            {compactDate(entry.modifiedAt, locale)}
          </time>
        </>
      }
    />
  );
}
