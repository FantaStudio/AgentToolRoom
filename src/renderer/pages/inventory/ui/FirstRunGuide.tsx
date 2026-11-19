import { Button } from '../../../shared/ui/shadcn';
import type { GuideStep } from '../model/useCatalogueGuide';
import styles from './InventoryPage.module.css';

export const guideDescription = 'catalogue-guide-note';

const instructions = {
  project: {
    counter: 'Шаг 1 из 2',
    title: 'Папка проекта',
    description:
      'Личные инструменты появятся сами. Папка добавит инструменты проекта.',
  },
  editor: {
    counter: 'Шаг 2 из 2',
    title: 'Выберите редактор',
    description:
      'Меню «Редактор» над карточками переключает список инструментов.',
  },
} as const;

export function FirstRunGuide({
  step,
  onNext,
  onDismiss,
}: Readonly<{
  step: GuideStep;
  onNext: () => void;
  onDismiss: () => void;
}>) {
  const { counter, title, description } = instructions[step];
  return (
    <aside className={styles.guide} aria-label="Краткий гайд">
      <div>
        <div className={styles.guideHeading}>
          <span>{counter}</span>
          <h2>{title}</h2>
        </div>
        <p id={guideDescription}>{description}</p>
      </div>
      <div className={styles.guideActions}>
        {step === 'project' ? (
          <>
            <Button type="button" variant="ghost" onClick={onDismiss}>
              Пропустить
            </Button>
            <Button type="button" onClick={onNext}>
              Далее
            </Button>
          </>
        ) : (
          <Button type="button" onClick={onDismiss}>
            Готово
          </Button>
        )}
      </div>
    </aside>
  );
}
