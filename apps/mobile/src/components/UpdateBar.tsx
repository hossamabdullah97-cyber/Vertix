import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { usePathname } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { runUpdate, useUpdateReady, useUpdateWatch } from '@/lib/updates';
import { useColors } from '@/lib/theme';
import { Icon, Text } from './ui';

/** The app's own four places: nobody is in the middle of something there that a restart would lose. */
const PLACES = ['/', '/leads', '/stats', '/cards'];

/** Above the bar of the app's places, once a new version is on the phone: run it now, or leave it for the next start. */
export function UpdateBar() {
  useUpdateWatch();
  const ready = useUpdateReady();
  const [later, setLater] = useState(false);
  const [busy, setBusy] = useState(false);
  const path = usePathname();
  const insets = useSafeAreaInsets();
  const c = useColors();
  const { t } = useTranslation();
  if (!ready || later || !PLACES.includes(path)) return null;
  return (
    <View pointerEvents="box-none" style={{ position: 'absolute', start: 12, end: 12, bottom: Math.max(insets.bottom, 14) + 72 + 30, alignItems: 'center' }}>
      <View accessibilityLiveRegion="polite" testID="update-bar" style={{ width: '100%', maxWidth: 480, flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: c.surface, borderRadius: 18, borderWidth: 1, borderColor: c.line, paddingStart: 14, paddingEnd: 4, paddingVertical: 6, elevation: 6, shadowColor: '#000', shadowOpacity: 0.16, shadowRadius: 14, shadowOffset: { width: 0, height: 4 } }}>
        <Icon name="download" size={20} color={c.accentText} />
        <Text size="sm" weight="medium" style={{ flex: 1 }}>
          {t('update.ready')}
        </Text>
        <Pressable
          accessibilityRole="button"
          disabled={busy}
          onPress={() => {
            setBusy(true);
            void runUpdate().catch(() => setBusy(false));
          }}
          style={{ minHeight: 40, borderRadius: 12, paddingHorizontal: 14, justifyContent: 'center', backgroundColor: c.accent, opacity: busy ? 0.6 : 1 }}
          testID="update-now"
        >
          <Text size="sm" weight="semibold" style={{ color: '#FFFFFF' }}>
            {t('update.now')}
          </Text>
        </Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel={t('update.later')} onPress={() => setLater(true)} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }} testID="update-later">
          <Icon name="x" size={18} color={c.muted} />
        </Pressable>
      </View>
    </View>
  );
}
