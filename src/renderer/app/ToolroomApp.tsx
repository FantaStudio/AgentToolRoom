import { LibraryBig, Store } from 'lucide-react';
import { useRef, useState } from 'react';
import {
  SkillAutoFooter,
  SkillAutoOverviewProvider,
} from '../features/skill-auto-updates';
import { InventoryPage } from '../pages/inventory';
import { MarketplacePage } from '../pages/marketplace';
import { toolroomMark } from '../shared/ui/brand';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '../shared/ui/shadcn';
import { SettingsSheet } from './SettingsSheet';
import styles from './ToolroomApp.module.css';

export function ToolroomApp() {
  const [section, setSection] = useState('library');
  const [visitedMarket, setVisitedMarket] = useState(false);
  const libraryTab = useRef<HTMLButtonElement>(null);

  function navigate(next: string) {
    if (next === 'marketplace') setVisitedMarket(true);
    setSection(next);
  }

  return (
    <SkillAutoOverviewProvider>
      <Tabs className={styles.shell} value={section} onValueChange={navigate}>
        <header className={styles.header}>
          <div className={styles.brand}>
            <img src={toolroomMark} alt="" width={27} height={27} />
            <span>Agent Toolroom</span>
          </div>
          <TabsList
            className={styles.navigation}
            aria-label="Разделы приложения"
          >
            <TabsTrigger ref={libraryTab} value="library">
              <LibraryBig aria-hidden="true" />
              Библиотека
            </TabsTrigger>
            <TabsTrigger value="marketplace">
              <Store aria-hidden="true" />
              Маркетплейс
            </TabsTrigger>
          </TabsList>
          <SettingsSheet />
        </header>
        <TabsContent className={styles.section} value="library" forceMount>
          <InventoryPage active={section === 'library'} />
        </TabsContent>
        <TabsContent className={styles.section} value="marketplace" forceMount>
          {visitedMarket && (
            <MarketplacePage
              active={section === 'marketplace'}
              onLibrary={() => {
                navigate('library');
                libraryTab.current?.focus();
              }}
            />
          )}
        </TabsContent>
        <SkillAutoFooter />
      </Tabs>
    </SkillAutoOverviewProvider>
  );
}
