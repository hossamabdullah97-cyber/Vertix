import { Appearance, Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';

/** Light, dark, or as the phone is. */
export type LookChoice = 'system' | 'light' | 'dark';
export const LOOKS: LookChoice[] = ['system', 'light', 'dark'];
const KEY = 'vertex_look';
let now: LookChoice = 'system';

/** A browser follows its own setting: the app's copy there is for trying it. */
export const canChooseLook = Platform.OS !== 'web';
export const lookChoice = () => now;

function wear(choice: LookChoice) {
  now = choice;
  if (canChooseLook) Appearance.setColorScheme(choice === 'system' ? 'unspecified' : choice);
}

/** Before the first page is drawn: what was chosen on this phone. */
export async function startLook() {
  const kept = await AsyncStorage.getItem(KEY).catch(() => null);
  if (kept === 'light' || kept === 'dark') wear(kept);
}

export async function setLook(choice: LookChoice) {
  wear(choice);
  await AsyncStorage.setItem(KEY, choice).catch(() => undefined);
}
