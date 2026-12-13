import { useMemo } from 'react';
import type { RefObject } from 'react';
import type { MarketItem } from '../../../../contracts/marketplace';
import { useText } from '../../../shared/i18n';
import { Button } from '../../../shared/ui/shadcn';
import { MarketPackageSelection } from './MarketPackageSelection';
import styles from './MarketplacePage.module.css';

type Props = Readonly<{
  active: boolean;
  selection: MarketItem;
  working: boolean;
  heading: RefObject<HTMLHeadingElement | null>;
  onClose: () => void;
  onWorking: (working: boolean) => void;
  onLibrary: () => void;
}>;

export function MarketInspector({
  active,
  selection,
  working,
  heading,
  onClose,
  onWorking,
  onLibrary,
}: Props) {
  const t = useText();
  const reference = useMemo(
    () => ({ type: 'id' as const, id: selection.id }),
    [selection.id],
  );

  return (
    <aside
      className={styles.inspector}
      aria-labelledby="market-inspector-title"
    >
      <header>
        <h2 id="market-inspector-title" ref={heading} tabIndex={-1}>
          {t('Сведения о пакете', 'Package details')}
        </h2>
        <Button
          variant="outline"
          size="sm"
          disabled={working}
          onClick={onClose}
        >
          {t('Закрыть', 'Close')}
        </Button>
      </header>
      <MarketPackageSelection
        active={active}
        key={selection.id}
        reference={reference}
        listing={selection}
        working={working}
        onWorking={onWorking}
        onLibrary={onLibrary}
      />
    </aside>
  );
}
