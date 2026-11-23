import { ClipboardCopy, FileText } from 'lucide-react';
import { useRef, useState } from 'react';
import { agentClientsSchema } from '../../contracts/agent-integration';
import type {
  AgentIntegrationClient,
  AgentIntegrationCopy,
} from '../../contracts/agent-integration';
import { copyAgentIntegration } from '../shared/api';
import { Button, SelectField } from '../shared/ui/shadcn';
import styles from './SettingsSheet.module.css';

const clients = [
  { id: 'codex', label: 'Codex' },
  { id: 'cursor', label: 'Cursor' },
  { id: 'vscode', label: 'VS Code' },
  { id: 'claude', label: 'Claude Code' },
] as const;
const setupHelp: Record<AgentIntegrationClient, string> = {
  codex: 'Выполните команду в терминале и откройте новый чат Codex.',
  cursor:
    'Добавьте запись agent-toolroom из скопированного JSON в раздел mcpServers файла ~/.cursor/mcp.json.',
  vscode:
    'Выполните команду code в терминале. Подтвердите запуск сервера в VS Code.',
  claude: 'Выполните команду в терминале и откройте новый сеанс Claude Code.',
};

export function AgentIntegrationOption() {
  const [client, setClient] = useState<AgentIntegrationClient>('codex');
  const [feedback, setFeedback] = useState('');
  const latest = useRef(0);

  function choose(value: string) {
    const next = agentClientsSchema.safeParse(value);
    if (!next.success) return;
    latest.current++;
    setFeedback('');
    setClient(next.data);
  }

  async function copy(target: AgentIntegrationCopy) {
    const request = ++latest.current;
    const copied = await copyAgentIntegration(target).catch(() => false);
    if (request !== latest.current) return;
    const success =
      target === 'context' ? 'Контекст скопирован' : 'Настройка скопирована';
    setFeedback(copied ? success : 'Не удалось скопировать');
  }

  return (
    <section
      className={[styles.option, styles.agentOption].join(' ')}
      aria-labelledby="agent-integration-title"
    >
      <h3 id="agent-integration-title">ИИ-агенты</h3>
      <p>
        Подключите локальный MCP, чтобы агент мог искать пакеты и смотреть
        недельную популярность скиллов.
      </p>
      <SelectField
        label="Клиент MCP"
        value={client}
        options={clients}
        onValueChange={choose}
      />
      <p className={styles.setupHelp}>{setupHelp[client]}</p>
      <div className={styles.agentActions}>
        <Button
          type="button"
          size="sm"
          onClick={() => {
            void copy(client);
          }}
        >
          <ClipboardCopy aria-hidden="true" /> Скопировать настройку
        </Button>
        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={() => {
            void copy('context');
          }}
        >
          <FileText aria-hidden="true" /> Скопировать контекст
        </Button>
      </div>
      <output>{feedback}</output>
    </section>
  );
}
