import { useEffect, useRef, useState } from 'react';
import { readMarketplaceDescription } from '../../../shared/api';

export const unavailableDescription = 'Описание недоступно';

export function MarketDescription({ id }: Readonly<{ id: string }>) {
  const [description, setDescription] = useState<string | null>();
  const target = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const element = target.current;
    if (!element) return;
    let current = true;
    const observer = new IntersectionObserver(
      (entries) => {
        if (!current || !entries.some((entry) => entry.isIntersecting)) return;
        observer.disconnect();
        void readMarketplaceDescription(id)
          .catch(() => null)
          .then((description) => {
            if (current) setDescription(description);
          });
      },
      { rootMargin: '160px' },
    );
    observer.observe(element);
    return () => {
      current = false;
      observer.disconnect();
    };
  }, [id]);

  return (
    <span ref={target}>
      {description === undefined
        ? 'Подгружаем описание…'
        : (description ?? unavailableDescription)}
    </span>
  );
}
