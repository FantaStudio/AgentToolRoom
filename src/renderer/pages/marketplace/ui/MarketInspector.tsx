import { useMemo } from 'react';
import type { RefObject } from 'react';
import type { MarketItem } from '../../../../contracts/marketplace';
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
          Сведения о пакете
        </h2>
        <Button
          variant="outline"
          size="sm"
          disabled={working}
          onClick={onClose}
        >
          Закрыть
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
