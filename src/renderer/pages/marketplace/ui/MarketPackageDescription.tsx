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
import { useLocale, useText } from '../../../shared/i18n';
import { Switch } from '../../../shared/ui/shadcn';
import {
  loadingDescription,
  unavailableDescription,
} from './MarketDescription';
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
  useEffect(() => {
    if (!active || !subject || !original) return;
    let current = true;
    void translateMarketplaceDescription(subject)
      .catch((): MarketTranslation => ({ state: 'unavailable' }))
      .then((result) => {
        if (current) setTranslated({ id: subject, original, result });
      });
    return () => {
      current = false;
    };
  }, [subject, original, active]);

  if (
    !active ||
    translated?.id !== subject ||
    translated?.original !== original
  )
    return;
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
  const t = useText();
  const locale = useLocale();
  const [showRussian, setShowRussian] = useState(true);
  const { published, loading } = usePublishedDescription(item, active);
  const original = published ?? verified?.description;
  const subject = published ? item.id : verified?.id;
  const translation = useMarketplaceTranslation(
    active && locale === 'ru',
    subject,
    original,
  );
  const russian = translation?.state === 'translated' ? translation.text : null;
  const visibleOriginal =
    original ?? (loading ? loadingDescription(t) : unavailableDescription(t));

  return (
    <section
      className={styles.packageDescription}
      aria-label={t('Описание пакета', 'Package description')}
    >
      <div className={styles.descriptionHeader}>
        <span>
          {!published && original
            ? t('Описание файла', 'File description')
            : t('Описание', 'Description')}
        </span>
        {russian && (
          <label>
            {t('Перевод на русский', 'Russian translation')}
            <Switch checked={showRussian} onCheckedChange={setShowRussian} />
          </label>
        )}
      </div>
      <p lang={russian && !showRussian ? 'en' : undefined}>
        {showRussian && russian ? russian : visibleOriginal}
      </p>
      {translation?.state === 'unavailable' && (
        <output>{t('Перевод недоступен', 'Translation unavailable')}</output>
      )}
    </section>
  );
}
