import { createContext, useContext } from 'react';
import type { DesktopLocale } from '../../../contracts/desktop-preferences';

export type Locale = DesktopLocale;
export type Text = (russian: string, english: string) => string;

const russian: Text = (value) => value;
const english: Text = (_value, translation) => translation;

export const LocaleContext = createContext<Locale>('ru');

export function getText(locale: Locale): Text {
  return locale === 'en' ? english : russian;
}

export function useLocale(): Locale {
  return useContext(LocaleContext);
}

export function useText(): Text {
  return getText(useLocale());
}
