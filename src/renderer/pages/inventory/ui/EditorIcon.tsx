import {
  Braces,
  CodeXml,
  Layers3,
  Terminal,
  Waves,
  Zap,
  Workflow,
} from 'lucide-react';
import type { EditorScope } from '../model/catalogueView';

const editorIcons = {
  all: Layers3,
  codex: Terminal,
  cursor: Braces,
  vscode: CodeXml,
  windsurf: Waves,
  zed: Zap,
  zcode: Workflow,
};

export function EditorIcon({ scope }: Readonly<{ scope: EditorScope }>) {
  const Icon = editorIcons[scope];
  return <Icon aria-hidden="true" />;
}
