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
};

export function useMarketplaceBrowse(
  kind: MarketBrowse['kind'],
  category: MarketBrowse['category'],
  query: string,
  attempt: number,
) {
  const key = JSON.stringify([kind, category, query, attempt]);
  const [state, setState] = useState<{
    key: string;
    result: MarketBrowseResult;
  }>();
  const [loadingPage, setLoadingPage] = useState<string | null>(null);
  const [moreError, setMoreError] = useState<string | null>(null);
  const result = state?.key === key ? state.result : null;

  useEffect(() => {
    let current = true;
    void browseMarketplace({ kind, category, query, cursor: null })
      .catch(() => unavailable)
      .then((response) => {
        if (current) setState({ key, result: response });
      });
    return () => {
      current = false;
    };
  }, [key, kind, category, query]);

  async function more() {
    const cursor = result?.cursor;
    if (!cursor || loadingPage === key) return;
    setMoreError(null);
    setLoadingPage(key);
    try {
      const response = await browseMarketplace({
        kind,
        category,
        query,
        cursor,
      });
      if (
        response.state === 'unavailable' ||
        response.state === 'rate-limited'
      ) {
        setMoreError(key);
        return;
      }
      setState((current) => {
        if (current?.key !== key) return current;
        const items = new Map(
          [...current.result.items, ...response.items].map((item) => [
            item.id,
            item,
          ]),
        );
        return { key, result: { ...response, items: [...items.values()] } };
      });
    } catch {
      setMoreError(key);
    } finally {
      setLoadingPage((current) => (current === key ? null : current));
    }
  }

  return {
    result,
    loadingPage: loadingPage === key,
    moreError: moreError === key,
    more,
  };
}
