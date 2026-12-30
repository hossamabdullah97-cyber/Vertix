import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import { I18nManager, Platform } from 'react-native';
import { reloadAppAsync } from 'expo';
import * as Localization from 'expo-localization';
import * as Updates from 'expo-updates';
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
import companyEn from '../locales/web/en/company.json';
import companyAr from '../locales/web/ar/company.json';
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
/** The language the app last started again for, so it never does so in a loop. */
const TRIED = 'vertex_turned_for';
const BACK = 'vertex_come_back';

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
      en: { translation: en, analytics: analyticsEn, billing: billingEn, cardEditor: cardEditorEn, cards: cardsEn, common: commonEn, company: companyEn, crm: crmEn, dashboard: dashboardEn, integrations: integrationsEn, nav: navEn, nfc: nfcEn, notifications: notificationsEn, organizations: organizationsEn, paymentLinks: paymentLinksEn, settings: settingsEn, teams: teamsEn },
      ar: { translation: ar, analytics: analyticsAr, billing: billingAr, cardEditor: cardEditorAr, cards: cardsAr, common: commonAr, company: companyAr, crm: crmAr, dashboard: dashboardAr, integrations: integrationsAr, nav: navAr, nfc: nfcAr, notifications: notificationsAr, organizations: organizationsAr, paymentLinks: paymentLinksAr, settings: settingsAr, teams: teamsAr },
    },
    lng: lang,
    fallbackLng: 'en',
    interpolation: { escapeValue: false },
    returnNull: false,
  });
  if (!turned(lang)) {
    // A first start in Arabic, or one that kept the other direction: turned before anything is
    // shown, once. A phone that still does not turn goes on as it is.
    const tried = await AsyncStorage.getItem(TRIED).catch(() => lang);
    if (tried !== lang) {
      await AsyncStorage.setItem(TRIED, lang).catch(() => undefined);
      await restartApp();
    }
  } else void AsyncStorage.removeItem(TRIED).catch(() => undefined);
  return lang;
}

/**
 * Lays the app out in this language's direction, and says whether it is now.
 * A phone reads the direction only when the app starts, so there it is kept
 * for the next start.
 */
function turned(lang: Lang): boolean {
  const rtl = lang === 'ar';
  if (Platform.OS === 'web') {
    if (typeof document !== 'undefined') {
      document.documentElement.dir = rtl ? 'rtl' : 'ltr';
      document.documentElement.lang = lang;
    }
    return true;
  }
  // Both: allowed alone, a phone set to Arabic would keep an English app right to left.
  I18nManager.allowRTL(rtl);
  I18nManager.forceRTL(rtl);
  return I18nManager.isRTL === rtl;
}

/** Starts the app's code again, in place. It only ever answers when it could not. */
async function restartApp(): Promise<void> {
  try {
    if (Updates.isEnabled && !__DEV__) await Updates.reloadAsync();
    else await reloadAppAsync('language');
    // The new start takes over from here; one that never comes must not leave the app waiting.
    await new Promise((r) => setTimeout(r, 10_000));
  } catch {
    // the caller goes on without it
  }
}

/**
 * The language, and with it the direction. When the direction changes the app
 * starts again in it, coming back to `back`; false when it could not and the
 * person has to close it.
 */
export async function setLang(lang: Lang, back?: string): Promise<boolean> {
  await AsyncStorage.setItem(KEY, lang).catch(() => undefined);
  if (!turned(lang)) {
    await AsyncStorage.multiSet([[TRIED, lang], ...(back ? [[BACK, back] as [string, string]] : [])]).catch(() => undefined);
    // The words wait for the new start, so the screen is never half one language and half the other.
    await restartApp();
    await AsyncStorage.removeItem(BACK).catch(() => undefined);
    await i18n.changeLanguage(lang);
    return false;
  }
  await i18n.changeLanguage(lang);
  return true;
}

/** Where the person was when the language changed, told once. */
export async function comeBack(): Promise<string | null> {
  const to = await AsyncStorage.getItem(BACK).catch(() => null);
  if (to) await AsyncStorage.removeItem(BACK).catch(() => undefined);
  return to;
}

export function currentLang(): Lang {
  return i18n.language === 'ar' ? 'ar' : 'en';
}

export default i18n;
