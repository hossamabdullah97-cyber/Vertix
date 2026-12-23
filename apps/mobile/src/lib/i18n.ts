import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import { I18nManager, Platform } from 'react-native';
import * as Localization from 'expo-localization';
import AsyncStorage from '@react-native-async-storage/async-storage';
import en from '../locales/en.json';
import ar from '../locales/ar.json';
import analyticsEn from '../locales/web/en/analytics.json';
import analyticsAr from '../locales/web/ar/analytics.json';
import billingEn from '../locales/web/en/billing.json';
import billingAr from '../locales/web/ar/billing.json';
import cardEditorEn from '../locales/web/en/cardEditor.json';
import cardEditorAr from '../locales/web/ar/cardEditor.json';
import cardsEn from '../locales/web/en/cards.json';
import cardsAr from '../locales/web/ar/cards.json';
import commonEn from '../locales/web/en/common.json';
import commonAr from '../locales/web/ar/common.json';
import crmEn from '../locales/web/en/crm.json';
import crmAr from '../locales/web/ar/crm.json';
import dashboardEn from '../locales/web/en/dashboard.json';
import dashboardAr from '../locales/web/ar/dashboard.json';
import integrationsEn from '../locales/web/en/integrations.json';
import integrationsAr from '../locales/web/ar/integrations.json';
import navEn from '../locales/web/en/nav.json';
import navAr from '../locales/web/ar/nav.json';
import nfcEn from '../locales/web/en/nfc.json';
import nfcAr from '../locales/web/ar/nfc.json';
import notificationsEn from '../locales/web/en/notifications.json';
import notificationsAr from '../locales/web/ar/notifications.json';
import organizationsEn from '../locales/web/en/organizations.json';
import organizationsAr from '../locales/web/ar/organizations.json';
import paymentLinksEn from '../locales/web/en/paymentLinks.json';
import paymentLinksAr from '../locales/web/ar/paymentLinks.json';
import settingsEn from '../locales/web/en/settings.json';
import settingsAr from '../locales/web/ar/settings.json';
import teamsEn from '../locales/web/en/teams.json';
import teamsAr from '../locales/web/ar/teams.json';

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
      en: { translation: en, analytics: analyticsEn, billing: billingEn, cardEditor: cardEditorEn, cards: cardsEn, common: commonEn, crm: crmEn, dashboard: dashboardEn, integrations: integrationsEn, nav: navEn, nfc: nfcEn, notifications: notificationsEn, organizations: organizationsEn, paymentLinks: paymentLinksEn, settings: settingsEn, teams: teamsEn },
      ar: { translation: ar, analytics: analyticsAr, billing: billingAr, cardEditor: cardEditorAr, cards: cardsAr, common: commonAr, crm: crmAr, dashboard: dashboardAr, integrations: integrationsAr, nav: navAr, nfc: nfcAr, notifications: notificationsAr, organizations: organizationsAr, paymentLinks: paymentLinksAr, settings: settingsAr, teams: teamsAr },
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
