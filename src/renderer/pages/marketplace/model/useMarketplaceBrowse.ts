import { useEffect, useState } from 'react';
import type {
  MarketBrowse,
  MarketBrowseResult,
} from '../../../../contracts/marketplace';
import { browseMarketplace } from '../../../shared/api';

const unavailable: MarketBrowseResult = {
  state: 'unavailable',
  items: [],
  cursor: null,
  total: null,
  failures: [],
};

type BrowseState = {
  request: MarketBrowse;
  result: MarketBrowseResult;
  loadingPage: boolean;
  moreError: MarketBrowseResult['failures'] | null;
};

export function useMarketplaceBrowse(request: MarketBrowse) {
  const [state, setState] = useState<BrowseState>();
  const current = state?.request === request ? state : null;

  useEffect(() => {
    let active = true;
    void browseMarketplace(request)
      .catch(() => unavailable)
      .then((result) => {
        if (active)
          setState({ request, result, loadingPage: false, moreError: null });
      });
    return () => {
      active = false;
    };
  }, [request]);

  async function more() {
    if (!current || current.loadingPage || !current.result.cursor) return;
    const { cursor } = current.result;
    setState((previous) =>
      previous?.request === request
        ? { ...previous, loadingPage: true, moreError: null }
        : previous,
    );

    const response = await browseMarketplace({ ...request, cursor }).catch(
      () => unavailable,
    );
    setState((previous) => {
      if (previous?.request !== request) return previous;
      if (
        response.state === 'unavailable' ||
        response.state === 'rate-limited'
      ) {
        return {
          ...previous,
          loadingPage: false,
          moreError: response.failures,
        };
      }
      const items = new Map(
        [...previous.result.items, ...response.items].map((item) => [
          item.id,
          item,
        ]),
      );
      return {
        ...previous,
        result: {
          ...response,
          state: previous.result.state,
          failures: previous.result.failures,
          items: [...items.values()],
        },
        loadingPage: false,
      };
    });
  }

  return {
    result: current?.result ?? null,
    loadingPage: current?.loadingPage ?? false,
    moreError: current?.moreError ?? null,
    more,
  };
}
