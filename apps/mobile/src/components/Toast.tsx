import { useEffect, useSyncExternalStore } from 'react';
import { Pressable, View } from 'react-native';
import { usePathname } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { Rise } from './motion';
import { Text } from './ui';

interface Said {
  id: number;
  text: string;
  undo?: () => unknown;
}
let now: Said | null = null;
let count = 0;
const listeners = new Set<() => void>();
const tell = (next: Said | null) => {
  now = next;
  listeners.forEach((f) => f());
};

/** A line at the foot of the screen for a moment: what was done, with a way back when there is one. */
export function toast(text: string, undo?: () => unknown) {
  tell({ id: ++count, text, undo });
}

const watch = (f: () => void) => {
  listeners.add(f);
  return () => {
    listeners.delete(f);
  };
};

/** Once, over every screen. */
export function Toasts() {
  const said = useSyncExternalStore(watch, () => now, () => null);
  const insets = useSafeAreaInsets();
  const { t } = useTranslation();
  // Over the four pages it stands above their bar, not on it.
  const path = usePathname();
  // And over the button at the foot of the card's editor.
  const lift = ['/', '/leads', '/stats', '/more'].includes(path) || /^\/card\/edit\//.test(path) ? 92 : 18;
  const id = said?.id;
  const lasts = said?.undo ? 6000 : 2400;
  useEffect(() => {
    if (id === undefined) return;
    const timer = setTimeout(() => now?.id === id && tell(null), lasts);
    return () => clearTimeout(timer);
  }, [id, lasts]);
  if (!said) return null;
  return (
    <Rise key={said.id} touch="box-none" style={{ position: 'absolute', start: 16, end: 16, bottom: insets.bottom + lift, alignItems: 'center' }}>
      <View accessibilityLiveRegion="polite" style={{ backgroundColor: '#17171A', borderRadius: 16, minHeight: 52, paddingStart: 18, paddingEnd: said.undo ? 6 : 18, flexDirection: 'row', alignItems: 'center', gap: 8, maxWidth: 480, borderWidth: 1, borderColor: 'rgba(255,255,255,0.1)' }} testID="toast">
        <Text size="sm" weight="medium" style={{ color: '#FFFFFF', flexShrink: 1 }}>
          {said.text}
        </Text>
        {said.undo && (
          <Pressable
            accessibilityRole="button"
            onPress={() => {
              tell(null);
              void Promise.resolve(said.undo?.()).catch((e: Error) => toast(e.message));
            }}
            style={{ minHeight: 44, justifyContent: 'center', paddingHorizontal: 14 }}
            testID="toast-undo"
          >
            <Text size="sm" weight="semibold" style={{ color: '#7AA0FA' }}>
              {t('common.undo')}
            </Text>
          </Pressable>
        )}
      </View>
    </Rise>
  );
}
