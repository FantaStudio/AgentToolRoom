import { LibraryBig, Store } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type {
  DesktopLocale,
  DesktopPreferences,
} from '../../contracts/desktop-preferences';
import {
  SkillAutoFooter,
  SkillAutoOverviewProvider,
} from '../features/skill-auto-updates';
import { InventoryPage } from '../pages/inventory';
import { MarketplacePage } from '../pages/marketplace';
import { dismissProjectSupport, setDesktopLocale } from '../shared/api';
import { LocaleContext, useText } from '../shared/i18n';
import { toolroomMark } from '../shared/ui/brand';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '../shared/ui/shadcn';
import { SettingsSheet } from './SettingsSheet';
import { ProjectSupport } from './ProjectSupport';
import { useDesktopPreferences } from './useDesktopPreferences';
import styles from './ToolroomApp.module.css';

export function ToolroomApp() {
  const { preferences, change } = useDesktopPreferences();
  const locale = preferences?.locale ?? 'ru';
  useEffect(() => {
    document.documentElement.lang = locale;
  }, [locale]);

  if (!preferences) return null;
  return (
    <LocaleContext value={locale}>
      <ToolroomShell preferences={preferences} changePreferences={change} />
    </LocaleContext>
  );
}

function ToolroomShell({
  preferences,
  changePreferences,
}: Readonly<{
  preferences: DesktopPreferences;
  changePreferences: (
    request: () => Promise<DesktopPreferences>,
  ) => Promise<void>;
}>) {
  const text = useText();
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
            aria-label={text('Разделы приложения', 'Application sections')}
          >
            <TabsTrigger ref={libraryTab} value="library">
              <LibraryBig aria-hidden="true" />
              {text('Библиотека', 'Library')}
            </TabsTrigger>
            <TabsTrigger value="marketplace">
              <Store aria-hidden="true" />
              {text('Маркетплейс', 'Marketplace')}
            </TabsTrigger>
          </TabsList>
          <SettingsSheet
            changeLocale={(locale: DesktopLocale) =>
              changePreferences(() => setDesktopLocale(locale))
            }
          />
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
        <div>
          {preferences.supportVisible && section === 'library' && (
            <ProjectSupport
              dismiss={async () => {
                await changePreferences(dismissProjectSupport);
                libraryTab.current?.focus({ preventScroll: true });
              }}
            />
          )}
          <SkillAutoFooter />
        </div>
      </Tabs>
    </SkillAutoOverviewProvider>
  );
}
