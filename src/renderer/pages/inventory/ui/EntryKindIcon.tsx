import {
  Bot,
  Braces,
  CodeXml,
  FileCode,
  Layers3,
  Plug,
  Terminal,
  Waves,
  Zap,
  Workflow,
} from 'lucide-react';
import type { EntryKind } from '../../../../contracts/catalogue';
import { Badge } from '../../../shared/ui/shadcn';
import type { EditorScope } from '../model/catalogueView';
import styles from './InventoryPage.module.css';
import { kindLabels } from './labels';

const kindIcons = { skill: FileCode, mcp: Plug, agent: Bot };
const editorIcons = {
  all: Layers3,
  codex: Terminal,
  cursor: Braces,
  vscode: CodeXml,
  windsurf: Waves,
  zed: Zap,
  zcode: Workflow,
};

export function EntryKindIcon({ kind }: Readonly<{ kind: EntryKind }>) {
  const Icon = kindIcons[kind];
  return <Icon aria-hidden="true" />;
}

export function EntryKindLabel({ kind }: Readonly<{ kind: EntryKind }>) {
  return (
    <Badge variant="secondary" className={styles.kindLabel} data-kind={kind}>
      <EntryKindIcon kind={kind} />
      {kindLabels[kind]}
    </Badge>
  );
}

export function EditorIcon({ scope }: Readonly<{ scope: EditorScope }>) {
  const Icon = editorIcons[scope];
  return <Icon aria-hidden="true" />;
}
