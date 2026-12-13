import type { MarketItem } from '../../../../contracts/marketplace';
import { useText } from '../../../shared/i18n';
import type { Text } from '../../../shared/i18n';
import {
  Button,
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '../../../shared/ui/shadcn';
import { marketSourceLabel } from '../model/marketplaceView';
import styles from './MarketplacePage.module.css';

const explanations: Partial<Record<MarketItem['source'], Parameters<Text>>> = {
  skills: [
    'Каталог скиллов для ИИ-агентов от Vercel.',
    'Vercel’s catalogue of skills for AI agents.',
  ],
  skillsmp: [
    'Поисковый каталог скиллов из публичных репозиториев.',
    'A searchable catalogue of skills from public repositories.',
  ],
  clawhub: [
    'Каталог скиллов и плагинов для OpenClaw.',
    'A catalogue of skills and plugins for OpenClaw.',
  ],
  registry: [
    'Официальный каталог MCP-серверов.',
    'The official directory of MCP servers.',
  ],
  'github-mcp': [
    'Каталог MCP-серверов GitHub.',
    'GitHub’s directory of MCP servers.',
  ],
};

export function MarketCatalogueName({
  source,
  onOpen,
}: Readonly<{ source: MarketItem['source']; onOpen: () => void }>) {
  const t = useText();
  const label = marketSourceLabel(source, t);
  const explanation = explanations[source];
  if (!explanation) return <span>{label}</span>;

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          role="link"
          variant="link"
          className={styles.sourceLink}
          onClick={onOpen}
        >
          {label}
        </Button>
      </TooltipTrigger>
      <TooltipContent side="top" sideOffset={6}>
        {t(...explanation)}
      </TooltipContent>
    </Tooltip>
  );
}
