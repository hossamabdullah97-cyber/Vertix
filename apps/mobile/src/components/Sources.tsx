import { useSyncExternalStore } from 'react';
import { Modal, Pressable, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { radius, useColors } from '@/lib/theme';
import type { ImageSource } from '@/lib/upload';
import { Icon, Text } from './ui';
import { Climb } from './motion';

interface Asked {
  title: string;
  then: (s: ImageSource) => void;
}
let now: Asked | null = null;
const listeners = new Set<() => void>();
const tell = (next: Asked | null) => {
  now = next;
  listeners.forEach((f) => f());
};
/** The camera or the phone's photos, asked at the foot of the screen. */
export const askWhere = (title: string, then: (s: ImageSource) => void) => tell({ title, then });

const watch = (f: () => void) => {
  listeners.add(f);
  return () => void listeners.delete(f);
};

/** Once, over every screen. */
export function Sources() {
  const asked = useSyncExternalStore(watch, () => now, () => null);
  const { t } = useTranslation();
  const c = useColors();
  const { bottom } = useSafeAreaInsets();
  if (!asked) return null;
  const pick = (s: ImageSource) => (tell(null), asked.then(s));
  return (
    <Modal visible transparent animationType="fade" statusBarTranslucent navigationBarTranslucent onRequestClose={() => tell(null)}>
      <Pressable accessibilityLabel={t('common.close')} onPress={() => tell(null)} style={{ flex: 1, backgroundColor: 'rgba(8, 12, 22, 0.5)' }} />
      <Climb style={{ backgroundColor: c.surface, borderTopStartRadius: 28, borderTopEndRadius: 28, paddingHorizontal: 18, paddingTop: 20, paddingBottom: Math.max(bottom, 14) + 12, gap: 16 }}>
        <Text size="lg" weight="semibold" accessibilityRole="header">
          {asked.title}
        </Text>
        <View style={{ flexDirection: 'row', gap: 12 }}>
          {([['library', 'image', 'editor.choosePhoto'], ['camera', 'camera', 'editor.takePhoto']] as const).map(([s, icon, word]) => (
            <Pressable key={s} accessibilityRole="button" onPress={() => pick(s)} testID={`source-${s}`} style={({ pressed }) => ({ flex: 1, minHeight: 104, borderRadius: radius.lg, alignItems: 'center', justifyContent: 'center', gap: 9, backgroundColor: pressed ? c.elevated : c.canvas })}>
              <Icon name={icon} size={28} color={c.accentText} />
              <Text weight="medium" style={{ textAlign: 'center' }}>
                {t(word)}
              </Text>
            </Pressable>
          ))}
        </View>
      </Climb>
    </Modal>
  );
}
