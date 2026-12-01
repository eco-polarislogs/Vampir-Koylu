import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import tr from './tr.json';

/**
 * MVP yalnızca Türkçe. Yeni dil: en.json ekle, `resources`a koy,
 * `lng`yi expo-localization'dan (getLocales()[0].languageCode) seç.
 */
export const resources = { tr: { translation: tr } } as const;

void i18n.use(initReactI18next).init({
  resources,
  lng: 'tr',
  fallbackLng: 'tr',
  interpolation: { escapeValue: false },
  returnNull: false,
});

export default i18n;
