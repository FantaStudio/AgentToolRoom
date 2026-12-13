import { ClipboardCopy, FileText } from 'lucide-react';
import { useRef, useState } from 'react';
import { agentClientsSchema } from '../../contracts/agent-integration';
import type {
  AgentIntegrationClient,
  AgentIntegrationCopy,
} from '../../contracts/agent-integration';
import { copyAgentIntegration } from '../shared/api';
import { useText } from '../shared/i18n';
import { Button, SelectField } from '../shared/ui/shadcn';
import styles from './SettingsSheet.module.css';

const clients = [
  { id: 'codex', label: 'Codex' },
  { id: 'cursor', label: 'Cursor' },
  { id: 'vscode', label: 'VS Code' },
  { id: 'claude', label: 'Claude Code' },
] as const;
const setupHelp: Record<AgentIntegrationClient, readonly [string, string]> = {
  codex: [
    'Выполните команду в терминале и откройте новый чат Codex.',
    'Run the command in a terminal and open a new Codex chat.',
  ],
  cursor: [
    'Добавьте запись agent-toolroom из скопированного JSON в раздел mcpServers файла ~/.cursor/mcp.json.',
    'Add the agent-toolroom entry from the copied JSON to mcpServers in ~/.cursor/mcp.json.',
  ],
  vscode: [
    'Выполните команду code в терминале. Подтвердите запуск сервера в VS Code.',
    'Run the code command in a terminal. Confirm starting the server in VS Code.',
  ],
  claude: [
    'Выполните команду в терминале и откройте новый сеанс Claude Code.',
    'Run the command in a terminal and open a new Claude Code session.',
  ],
};
const feedbackMessages = {
  context: ['Контекст скопирован', 'Context copied'],
  setup: ['Настройка скопирована', 'Setup copied'],
  failed: ['Не удалось скопировать', 'Could not copy'],
} as const;

export function AgentIntegrationOption() {
  const text = useText();
  const [client, setClient] = useState<AgentIntegrationClient>('codex');
  const [feedback, setFeedback] = useState<
    keyof typeof feedbackMessages | null
  >(null);
  const latest = useRef(0);
  const [feedbackRu, feedbackEn] = feedback
    ? feedbackMessages[feedback]
    : ['', ''];

  function choose(value: string) {
    const next = agentClientsSchema.safeParse(value);
    if (!next.success) return;
    latest.current++;
    setFeedback(null);
    setClient(next.data);
  }

  async function copy(target: AgentIntegrationCopy) {
    const request = ++latest.current;
    const copied = await copyAgentIntegration(target).catch(() => false);
    if (request !== latest.current) return;
    const success = target === 'context' ? 'context' : 'setup';
    setFeedback(copied ? success : 'failed');
  }

  return (
    <section
      className={[styles.option, styles.agentOption].join(' ')}
      aria-labelledby="agent-integration-title"
    >
      <h3 id="agent-integration-title">{text('ИИ-агенты', 'AI agents')}</h3>
      <p>
        {text(
          'Подключите локальный MCP, чтобы агент мог искать пакеты и смотреть недельную популярность скиллов.',
          'Connect the local MCP server so your agent can find packages and check weekly skill popularity.',
        )}
      </p>
      <SelectField
        label={text('Клиент MCP', 'MCP client')}
        value={client}
        options={clients}
        onValueChange={choose}
      />
      <p className={styles.setupHelp}>{text(...setupHelp[client])}</p>
      <div className={styles.agentActions}>
        <Button
          type="button"
          size="sm"
          onClick={() => {
            void copy(client);
          }}
        >
          <ClipboardCopy aria-hidden="true" />{' '}
          {text('Скопировать настройку', 'Copy setup')}
        </Button>
        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={() => {
            void copy('context');
          }}
        >
          <FileText aria-hidden="true" />{' '}
          {text('Скопировать контекст', 'Copy context')}
        </Button>
      </div>
      <output>{text(feedbackRu, feedbackEn)}</output>
    </section>
  );
}
