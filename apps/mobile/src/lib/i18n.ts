import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import { I18nManager, Platform } from 'react-native';
import * as Localization from 'expo-localization';
import AsyncStorage from '@react-native-async-storage/async-storage';
import en from '../locales/en.json';
import ar from '../locales/ar.json';
import analyticsEn from '../locales/web/en/analytics.json';
import analyticsAr from '../locales/web/ar/analytics.json';
import cardEditorEn from '../locales/web/en/cardEditor.json';
import cardEditorAr from '../locales/web/ar/cardEditor.json';
import webCommonEn from '../locales/web/en/common.json';
import webCommonAr from '../locales/web/ar/common.json';
import paymentLinksEn from '../locales/web/en/paymentLinks.json';
import paymentLinksAr from '../locales/web/ar/paymentLinks.json';

export type Lang = 'en' | 'ar';
const KEY = 'vertex_locale';

/** The language chosen in the app, else the phone's when it is Arabic, else English. */
export async function startI18n(): Promise<Lang> {
  let lang: Lang | null = null;
  try {
    const saved = await AsyncStorage.getItem(KEY);
    if (saved === 'en' || saved === 'ar') lang = saved;
  } catch {
    // no saved choice
  }
  lang ??= Localization.getLocales()[0]?.languageCode === 'ar' ? 'ar' : 'en';
  await i18n.use(initReactI18next).init({
    // The app's own words, and the website's (scripts/sync-web.mjs) under the names they have there.
    resources: {
      en: { translation: en, analytics: analyticsEn, cardEditor: cardEditorEn, common: webCommonEn, paymentLinks: paymentLinksEn },
      ar: { translation: ar, analytics: analyticsAr, cardEditor: cardEditorAr, common: webCommonAr, paymentLinks: paymentLinksAr },
    },
    lng: lang,
    fallbackLng: 'en',
    interpolation: { escapeValue: false },
    returnNull: false,
  });
  applyDirection(lang);
  return lang;
}

/** Arabic reads right to left. On a phone the layout flips on the next start, as React Native requires. */
function applyDirection(lang: Lang) {
  const rtl = lang === 'ar';
  if (Platform.OS === 'web') {
    if (typeof document !== 'undefined') {
      document.documentElement.dir = rtl ? 'rtl' : 'ltr';
      document.documentElement.lang = lang;
    }
    return;
  }
  I18nManager.allowRTL(true);
  if (I18nManager.isRTL !== rtl) I18nManager.forceRTL(rtl);
}

/** Whether the layout already reads in this language's direction (else it does after a restart). */
export function directionReady(lang: Lang): boolean {
  if (Platform.OS === 'web') return true;
  return I18nManager.isRTL === (lang === 'ar');
}

export async function setLang(lang: Lang) {
  await AsyncStorage.setItem(KEY, lang).catch(() => undefined);
  await i18n.changeLanguage(lang);
  applyDirection(lang);
}

export function currentLang(): Lang {
  return i18n.language === 'ar' ? 'ar' : 'en';
}

export default i18n;
