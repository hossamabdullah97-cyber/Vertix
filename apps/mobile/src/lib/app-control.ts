import { useEffect, useSyncExternalStore } from 'react';
import { AppState, Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import Constants from 'expo-constants';
import * as Device from 'expo-device';
import { APP_RULES_NONE, mustUpdate, type AppRules } from '@/web/app-control';
import { sessionTokens } from './api';
import { API_BASE } from './config';
import { currentLang } from './i18n';
import { secrets } from './storage';
import { versionDate } from './updates';

/**
 * What the people who run the platform ask of the app (the admin console's
 * Apps tab): an update first, closed for now, a notice, a part switched off.
 * Asked for as the app opens, saying which phone and version it is; with no
 * answer the app goes on as it is.
 */

const PHONE = 'vertex_phone_id';
const CLOSED = 'vertex_notice_closed';
/** Coming back to the app asks again, not more often than this. */
const EVERY = 10 * 60_000;
/** While it is closed. */
const WHILE_CLOSED = 60_000;

let rules: AppRules = APP_RULES_NONE;
let closed: string | null = null;
let asked = 0;
const heard = new Set<() => void>();
const tell = () => heard.forEach((f) => f());
const listen = (f: () => void) => {
  heard.add(f);
  return () => void heard.delete(f);
};

/** An id of this app's own on this phone (it says nothing about the phone). */
async function phoneId(): Promise<string> {
  const kept = await secrets.get(PHONE);
  if (kept) return kept;
  const made = 'xxxxxxxx-xxxx-4xxx-8xxx-xxxxxxxxxxxx'.replace(/x/g, () => Math.floor(Math.random() * 16).toString(16));
  await secrets.set(PHONE, made);
  return made;
}

/** Says the app is open here, and hears what holds. Quiet when it cannot. */
export async function checkIn(): Promise<void> {
  asked = Date.now();
  try {
    const [id, { token }] = await Promise.all([phoneId(), sessionTokens()]);
    const said = {
      id,
      // The browser copy of the app is only for trying it.
      platform: Platform.OS === 'ios' ? 'ios' : 'android',
      model: (Device.modelName ?? undefined)?.slice(0, 80),
      os: Device.osVersion?.slice(0, 40) ?? undefined,
      version: (Constants.expoConfig?.version ?? undefined)?.slice(0, 40),
      updateAt: versionDate()?.toISOString(),
      lang: currentLang(),
    };
    const res = await fetch(`${API_BASE}/app/open`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) },
      body: JSON.stringify(said),
    });
    if (!res.ok) return;
    rules = { ...APP_RULES_NONE, ...((await res.json()) as Partial<AppRules>) };
    tell();
  } catch {
    // No connection: the app works from what it kept.
  }
}

/** Asks as the app opens, as someone signs in or out, on coming back to it, and now and then while it is closed. */
export function useCheckIn(status: 'loading' | 'signedOut' | 'signedIn') {
  const { maintenance } = useAppRules();
  useEffect(() => {
    void AsyncStorage.getItem(CLOSED).then((id) => {
      closed = id;
      tell();
    }, () => undefined);
  }, []);
  useEffect(() => {
    if (status === 'loading') return;
    void checkIn();
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active' && Date.now() - asked > (rules.maintenance ? 0 : EVERY)) void checkIn();
    });
    return () => sub.remove();
  }, [status]);
  useEffect(() => {
    if (!maintenance) return;
    const timer = setInterval(() => AppState.currentState !== 'background' && void checkIn(), WHILE_CLOSED);
    return () => clearInterval(timer);
  }, [!maintenance]);
}

export const useAppRules = () => useSyncExternalStore(listen, () => rules, () => rules);

/** The version running is older than what is allowed. */
export const useMustUpdate = () => mustUpdate(useAppRules(), versionDate());

/** The notice to show, unless this phone's owner closed it. */
export function useNotice() {
  const { notice } = useAppRules();
  const gone = useSyncExternalStore(listen, () => closed, () => closed);
  return notice && notice.id !== gone ? notice : null;
}
export function closeNotice(id: string) {
  closed = id;
  tell();
  void AsyncStorage.setItem(CLOSED, id).catch(() => undefined);
}
