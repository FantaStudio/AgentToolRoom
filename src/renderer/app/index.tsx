import './theme.css';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { InventoryPage } from '../pages/inventory';
import { TooltipProvider } from '../shared/ui/shadcn';

const root = document.getElementById('root');
if (!root) throw new Error('Missing application root');

createRoot(root).render(
  <StrictMode>
    <TooltipProvider
      delayDuration={280}
      skipDelayDuration={0}
      disableHoverableContent
    >
      <InventoryPage />
    </TooltipProvider>
  </StrictMode>,
);
