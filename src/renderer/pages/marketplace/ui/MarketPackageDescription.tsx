import { useEffect, useState } from 'react';
import type {
  MarketItem,
  MarketPackage,
  MarketTranslation,
} from '../../../../contracts/marketplace';
import {
  readMarketplaceDescription,
  translateMarketplaceDescription,
} from '../../../shared/api';
import { Switch } from '../../../shared/ui/shadcn';
import { unavailableDescription } from './MarketDescription';
import styles from './MarketplacePage.module.css';

function usePublishedDescription(item: MarketItem, active: boolean) {
  const [loaded, setLoaded] = useState<string | null>();
  const { id, description, loadDescription } = item;

  useEffect(() => {
    if (!active || !loadDescription) return;
    let current = true;
    void readMarketplaceDescription(id)
      .catch(() => null)
      .then((value) => {
        if (current) setLoaded(value);
      });
    return () => {
      current = false;
    };
  }, [id, loadDescription, active]);

  return {
    published: description ?? loaded,
    loading: loadDescription && loaded === undefined,
  };
}

function useMarketplaceTranslation(
  active: boolean,
  subject: string | undefined,
  original: string | null | undefined,
) {
  const [translated, setTranslated] = useState<{
    id: string;
    original: string;
    result: MarketTranslation;
  }>();
  const russianInterface = document.documentElement.lang.split('-')[0] === 'ru';

  useEffect(() => {
    if (!active || !russianInterface || !subject || !original) return;
    let current = true;
    void translateMarketplaceDescription(subject)
      .catch((): MarketTranslation => ({ state: 'unavailable' }))
      .then((result) => {
        if (current) setTranslated({ id: subject, original, result });
      });
    return () => {
      current = false;
    };
  }, [subject, original, russianInterface, active]);

  if (translated?.id !== subject || translated?.original !== original) return;
  const result = translated?.result;
  if (result?.state === 'translated' && result.original !== original) return;
  return result;
}

export function MarketPackageDescription({
  item,
  active,
  verified,
}: Readonly<{
  item: MarketItem;
  active: boolean;
  verified: Pick<MarketPackage, 'id' | 'description'> | null;
}>) {
  const [showRussian, setShowRussian] = useState(true);
  const { published, loading } = usePublishedDescription(item, active);
  const original = published ?? verified?.description;
  const subject = published ? item.id : verified?.id;
  const translation = useMarketplaceTranslation(active, subject, original);
  const russian = translation?.state === 'translated' ? translation.text : null;
  const visibleOriginal =
    original ?? (loading ? 'Подгружаем описание…' : unavailableDescription);

  return (
    <section className={styles.packageDescription} aria-label="Описание пакета">
      <div className={styles.descriptionHeader}>
        <span>{!published && original ? 'Описание файла' : 'Описание'}</span>
        {russian && (
          <label>
            Перевод на русский
            <Switch checked={showRussian} onCheckedChange={setShowRussian} />
          </label>
        )}
      </div>
      <p lang={russian && !showRussian ? 'en' : undefined}>
        {showRussian && russian ? russian : visibleOriginal}
      </p>
      {translation?.state === 'unavailable' && (
        <output>Перевод недоступен</output>
      )}
    </section>
  );
}
