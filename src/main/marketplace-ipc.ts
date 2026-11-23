import { ipcMain } from 'electron';
import type { IpcMainInvokeEvent } from 'electron';
import {
  marketBrowseArguments,
  marketIdArguments,
  marketplaceChannels,
  marketPlanArguments,
  marketResolveArguments,
  marketSourceArguments,
} from '../contracts/marketplace';
import type { MarketplaceService } from './marketplace-service';

export function registerMarketplaceIpc(
  marketplace: MarketplaceService,
  authorize: (event: IpcMainInvokeEvent) => void,
) {
  ipcMain.handle(marketplaceChannels.browse, (event, ...args: unknown[]) => {
    authorize(event);
    return marketplace.browse(...marketBrowseArguments.parse(args));
  });
  ipcMain.handle(
    marketplaceChannels.description,
    (event, ...args: unknown[]) => {
      authorize(event);
      return marketplace.describe(...marketIdArguments.parse(args));
    },
  );
  ipcMain.handle(
    marketplaceChannels.popularity,
    (event, ...args: unknown[]) => {
      authorize(event);
      return marketplace.popularity(...marketIdArguments.parse(args));
    },
  );
  ipcMain.handle(
    marketplaceChannels.translation,
    (event, ...args: unknown[]) => {
      authorize(event);
      return marketplace.translateDescription(...marketIdArguments.parse(args));
    },
  );
  ipcMain.handle(marketplaceChannels.resolve, (event, ...args: unknown[]) => {
    authorize(event);
    return marketplace.resolve(...marketResolveArguments.parse(args));
  });
  ipcMain.handle(marketplaceChannels.plan, (event, ...args: unknown[]) => {
    authorize(event);
    return marketplace.plan(...marketPlanArguments.parse(args));
  });
  ipcMain.handle(marketplaceChannels.install, (event, ...args: unknown[]) => {
    authorize(event);
    return marketplace.install(...marketIdArguments.parse(args));
  });
  ipcMain.handle(marketplaceChannels.source, (event, ...args: unknown[]) => {
    authorize(event);
    return marketplace.openSource(...marketSourceArguments.parse(args));
  });
  ipcMain.handle(marketplaceChannels.editor, (event, ...args: unknown[]) => {
    authorize(event);
    return marketplace.openEditor(...marketIdArguments.parse(args));
  });
}
