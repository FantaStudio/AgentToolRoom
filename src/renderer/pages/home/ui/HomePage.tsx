import { Badge, Text, Title } from '@mantine/core';
import { Suspense, use } from 'react';
import { getAppInfo } from '../../../shared/api';
import styles from './HomePage.module.css';

const appInfo = getAppInfo().catch(() => null);

function AppStatus() {
  const info = use(appInfo);

  if (info === null) {
    return (
      <Text component="span" c="red.3">
        Не удалось получить версию приложения.
      </Text>
    );
  }

  return (
    <>
      <Badge color="teal" variant="light" size="lg" className={styles.badge}>
        Запущено
      </Badge>
      <Text component="span" className={styles.version}>
        Версия {info.version}
      </Text>
    </>
  );
}

export function HomePage() {
  return (
    <main className={styles.layout}>
      <section className={styles.panel} aria-labelledby="home-title">
        <Title id="home-title" order={1} className={styles.title}>
          Agent Toolroom
        </Title>
        <Text className={styles.description}>
          Локальный каталог инструментов для ИИ-агентов
        </Text>
        <output className={styles.status}>
          <Suspense
            fallback={
              <Text component="span" c="dimmed">
                Запуск приложения…
              </Text>
            }
          >
            <AppStatus />
          </Suspense>
        </output>
        <Text className={styles.scope}>
          Поиск инструментов появится после подключения источников.
        </Text>
      </section>
    </main>
  );
}
