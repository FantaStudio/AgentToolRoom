import type { MarketItem } from '../../../../contracts/marketplace';
import {
  Button,
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '../../../shared/ui/shadcn';
import { marketSourceLabels } from '../model/marketplaceView';
import styles from './MarketplacePage.module.css';

const explanations: Partial<Record<MarketItem['source'], string>> = {
  skills: 'Каталог скиллов для ИИ-агентов от Vercel.',
  skillsmp: 'Поисковый каталог скиллов из публичных репозиториев.',
  clawhub: 'Каталог скиллов и плагинов для OpenClaw.',
  registry: 'Официальный каталог MCP-серверов.',
  'github-mcp': 'Каталог MCP-серверов GitHub.',
};

export function MarketCatalogueName({
  source,
  onOpen,
}: Readonly<{ source: MarketItem['source']; onOpen: () => void }>) {
  const label = marketSourceLabels[source];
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
        {explanation}
      </TooltipContent>
    </Tooltip>
  );
}
