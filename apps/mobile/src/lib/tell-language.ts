import AsyncStorage from '@react-native-async-storage/async-storage';
import { api } from './api';
import type { Lang } from './i18n';

const KEY = 'vertex_language_told';

/** Emails that come unasked (tips, reminders) are in the language the person uses here: the server is told once for each. */
export async function tellLanguage(person: string, lang: Lang) {
  const now = `${person}:${lang}`;
  try {
    if ((await AsyncStorage.getItem(KEY)) === now) return;
    await api('/account/language', { method: 'PUT', json: { lang } });
    await AsyncStorage.setItem(KEY, now);
  } catch {
    // Told the next time the app opens.
  }
}
