import { Platform, TurboModuleRegistry } from 'react-native';
import type { QrDots } from '@/web/qr-art';
import AsyncStorage from '@react-native-async-storage/async-storage';

/** What the phone's home screen shows: the person's own card, as it was last seen in the app. */
export interface WidgetCard {
  name: string;
  role: string;
  url: string;
  /** The card's colour, deep enough for white words. */
  color: string;
  hint: string;
  /** How its code is drawn; absent on one kept before codes had a look. */
  code?: { color: string; dots: QrDots };
}

export const WIDGET = 'ShareCard';
const KEY = 'vertex_widget_card';

/** Whether this build has the widget; builds made before it get this code by update. */
export const hasWidget = Platform.OS === 'android' && !!TurboModuleRegistry.get('AndroidWidget');

export async function widgetCard(): Promise<WidgetCard | null> {
  try {
    return JSON.parse((await AsyncStorage.getItem(KEY)) ?? 'null') as WidgetCard | null;
  } catch {
    return null;
  }
}

/** Keeps the card for the widget and draws it again; null, once nobody is signed in, empties it. */
export async function setWidgetCard(card: WidgetCard | null): Promise<void> {
  if (!hasWidget) return;
  const next = card ? JSON.stringify(card) : null;
  if (next === (await AsyncStorage.getItem(KEY))) return;
  if (next) await AsyncStorage.setItem(KEY, next);
  else await AsyncStorage.removeItem(KEY);
  // Loaded only where it is there: loading it is what fails on an older build.
  const { requestWidgetUpdate } = require('react-native-android-widget') as typeof import('react-native-android-widget');
  const { draw } = require('./ShareCard') as typeof import('./ShareCard');
  await requestWidgetUpdate({ widgetName: WIDGET, renderWidget: (info) => draw(card, info) });
}

/** Asks the phone to put the widget on the home screen; false when its launcher cannot. */
export async function pinWidget(): Promise<boolean> {
  if (!hasWidget) return false;
  const { requestPinWidget } = require('react-native-android-widget') as typeof import('react-native-android-widget');
  return requestPinWidget({ widgetName: WIDGET });
}
