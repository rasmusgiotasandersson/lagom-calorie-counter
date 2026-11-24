import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import { getLocales } from 'expo-localization';
import { resources, SOURCE_LOCALE, supportedLocales } from './locales';
import { localNoon } from '../features/days';
import type { SourceKey } from './source';

export { supportedLocales, SOURCE_LOCALE };
export type { SourceKey };

/** First device locale whose language code is supported, else English. */
export function detectDeviceLocale(): string {
  for (const l of getLocales()) {
    const code = l.languageCode?.toLowerCase();
    if (code && supportedLocales.includes(code)) return code;
  }
  return SOURCE_LOCALE;
}

void i18n.use(initReactI18next).init({
  resources: Object.fromEntries(Object.entries(resources).map(([l, t]) => [l, { translation: t }])),
  // Persistence hook: once a settings table exists, read the saved language here and prefer it over the device locale.
  lng: detectDeviceLocale(),
  fallbackLng: SOURCE_LOCALE,
  // Keys are flat strings that contain dots (e.g. "meal.save").
  keySeparator: false,
  nsSeparator: false,
  interpolation: { escapeValue: false }, // React Native does not render HTML
  initAsync: false, // resources are bundled, so initialise synchronously
});

export async function setLanguage(locale: string): Promise<void> {
  if (!supportedLocales.includes(locale)) throw new Error(`Unsupported locale: ${locale}`);
  await i18n.changeLanguage(locale);
  // Persistence hook: save the chosen locale to the settings table here.
}

export const currentLocale = (): string => i18n.language;

export function formatNumber(value: number, options?: Intl.NumberFormatOptions): string {
  return new Intl.NumberFormat(i18n.language, options).format(value);
}

export function formatDate(value: Date | number, options?: Intl.DateTimeFormatOptions): string {
  return new Intl.DateTimeFormat(i18n.language, options ?? { dateStyle: 'medium' }).format(value);
}

/** A date without time zone, formatted from its local noon so the right calendar day shows. */
export function formatDay(day: string, options?: Intl.DateTimeFormatOptions): string {
  return formatDate(localNoon(day), options ?? { weekday: 'long', day: 'numeric', month: 'long' });
}

export default i18n;
