import { UnstyledButton } from '@mantine/core';
import { editors } from '../../../../contracts/catalogue';
import type {
  CatalogueSnapshot,
  EditorId,
} from '../../../../contracts/catalogue';
import { editorLabels } from './labels';
import styles from './InventoryPage.module.css';

type Props = Readonly<{
  editor: EditorId;
  snapshot: CatalogueSnapshot | null;
  onEditorChange: (editor: EditorId) => void;
}>;

export function EditorSidebar({ editor, snapshot, onEditorChange }: Props) {
  const missing =
    snapshot?.missingSources.filter((source) =>
      source.editors.includes(editor),
    ) ?? [];

  return (
    <nav className={styles.editors} aria-label="Редакторы">
      <p className={styles.navLabel}>Редакторы</p>
      {editors.map((id) => (
        <UnstyledButton
          key={id}
          className={styles.editor}
          aria-current={id === editor}
          onClick={() => {
            onEditorChange(id);
          }}
        >
          {editorLabels[id]}
        </UnstyledButton>
      ))}
      {missing.length > 0 && (
        <details className={styles.projects}>
          <summary>Не найденные источники</summary>
          <ul>
            {missing.map(({ sourcePath }) => (
              <li key={sourcePath}>
                <code>{sourcePath}</code>
              </li>
            ))}
          </ul>
        </details>
      )}
      {!!snapshot?.projects.length && (
        <details className={styles.projects}>
          <summary>Подключённые папки</summary>
          <ul>
            {snapshot.projects.map((project) => (
              <li key={project}>{project}</li>
            ))}
          </ul>
        </details>
      )}
    </nav>
  );
}
