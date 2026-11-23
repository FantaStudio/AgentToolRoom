import { useEffect, useState } from 'react';
import type {
  MarketItem,
  MarketTranslation,
} from '../../../../contracts/marketplace';
import {
  readMarketplaceDescription,
  translateMarketplaceDescription,
} from '../../../shared/api';
import { Switch } from '../../../shared/ui/shadcn';
import { unavailableDescription } from './MarketDescription';
import styles from './MarketplacePage.module.css';

export function MarketPackageDescription({
  item,
  active,
  fallback,
}: Readonly<{
  item: MarketItem;
  active: boolean;
  fallback: string | null;
}>) {
  const [loaded, setLoaded] = useState<string | null>();
  const [translation, setTranslation] = useState<MarketTranslation>();
  const [showRussian, setShowRussian] = useState(true);
  const { id, description, loadDescription } = item;
  const russianInterface = document.documentElement.lang.split('-')[0] === 'ru';

  useEffect(() => {
    if (!active) return;
    let current = true;
    if (loadDescription)
      void readMarketplaceDescription(id)
        .catch(() => null)
        .then((value) => {
          if (current) setLoaded(value);
        });
    if (russianInterface)
      void translateMarketplaceDescription(id)
        .catch((): MarketTranslation => ({ state: 'unavailable' }))
        .then((value) => {
          if (current) setTranslation(value);
        });
    return () => {
      current = false;
    };
  }, [id, loadDescription, russianInterface, active]);

  const original =
    description ??
    loaded ??
    fallback ??
    (loadDescription && loaded === undefined
      ? 'Подгружаем описание…'
      : unavailableDescription);
  const russian = translation?.state === 'translated' ? translation.text : null;

  return (
    <section className={styles.packageDescription} aria-label="Описание пакета">
      <div className={styles.descriptionHeader}>
        <span>Описание</span>
        {russian && (
          <label>
            Перевод на русский
            <Switch checked={showRussian} onCheckedChange={setShowRussian} />
          </label>
        )}
      </div>
      <p lang={russian && !showRussian ? 'en' : undefined}>
        {showRussian && russian ? russian : original}
      </p>
      {translation?.state === 'unavailable' && (
        <output>Перевод недоступен</output>
      )}
    </section>
  );
}
