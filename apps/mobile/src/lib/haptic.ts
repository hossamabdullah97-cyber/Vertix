import { Platform } from 'react-native';
import * as Haptics from 'expo-haptics';

/** A small tick under the finger, for a choice made. */
export function tick() {
  if (Platform.OS !== 'web') void Haptics.selectionAsync().catch(() => undefined);
}

/** Felt when something was read, finished, or went wrong. */
export function buzz(kind: 'read' | 'done' | 'bad') {
  if (Platform.OS === 'web') return;
  if (kind === 'read') void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => undefined);
  else void Haptics.notificationAsync(kind === 'done' ? Haptics.NotificationFeedbackType.Success : Haptics.NotificationFeedbackType.Error).catch(() => undefined);
}
