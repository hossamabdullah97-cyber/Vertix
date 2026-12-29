import { useEffect } from 'react';
import { AppState, Platform } from 'react-native';
import * as Updates from 'expo-updates';
import { reportError } from './errors';

/**
 * New versions of the app's code, sent without the store. The phone looks for
 * one by itself only when the app starts from nothing, and runs it the start
 * after; many people never close an app, so this also looks when they come
 * back to it, and says when a version is ready (components/UpdateBar).
 */

const on = () => Platform.OS !== 'web' && !__DEV__ && Updates.isEnabled;
const EVERY = 15 * 60_000;
let looked = 0;

/** Looks for a newer version and downloads it. True when one is ready to run. */
export async function getUpdate(): Promise<boolean> {
  if (!on()) return false;
  looked = Date.now();
  const found = await Updates.checkForUpdateAsync();
  if (!found.isAvailable && !found.isRollBackToEmbedded) return false;
  const got = await Updates.fetchUpdateAsync();
  return got.isNew || got.isRollBackToEmbedded;
}

/** Restarts the app on the version already downloaded. */
export async function runUpdate(): Promise<void> {
  if (on()) await Updates.reloadAsync();
}

/** Looks again when the person comes back to the app, not more than every quarter of an hour. */
export function useUpdateWatch() {
  useEffect(() => {
    if (!on()) return;
    // A version that failed to start was put back to the last one that worked: worth knowing about.
    if (Updates.isEmergencyLaunch) void reportError(new Error(`Update rolled back: ${Updates.emergencyLaunchReason ?? 'unknown'}`));
    looked = Date.now();
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active' && Date.now() - looked > EVERY) void getUpdate().catch(() => undefined);
    });
    return () => sub.remove();
  }, []);
}

/** A version is downloaded and waits for a restart. */
export const useUpdateReady = () => Updates.useUpdates().isUpdatePending;

/** For trying the rules on versions in the browser copy of the app, which has none of its own. */
const PRETEND = process.env.EXPO_PUBLIC_MADE_AT;

/** When the version on show was made (null outside a real build). */
export const versionDate = () => (on() ? Updates.createdAt : PRETEND ? new Date(PRETEND) : null);
