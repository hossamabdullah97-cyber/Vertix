import type { ReactNode } from 'react';
import { Pressable, View } from 'react-native';
import { useIsFocused } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { currentLang } from '@/lib/i18n';
import { useColors } from '@/lib/theme';
import { Icon, Row, Text } from './ui';

/** The phone's own clock and battery in white, while a screen that is blue or black at its top is looked at. */
export function LightBar() {
  return useIsFocused() ? <StatusBar style="light" /> : null;
}

/** A square mark on the blue (or on black): back, close, edit. */
export function GlassButton({ icon, label, onPress, badge, flip = false, word, testID }: { icon: string; label: string; onPress: () => void; badge?: number; /** Written beside it. */ word?: string; /** Turned the way the language reads. */ flip?: boolean; testID?: string }) {
  const c = useColors();
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label} testID={testID} hitSlop={4} style={({ pressed }) => ({ minWidth: 46, height: 46, paddingHorizontal: word ? 15 : 0, flexDirection: 'row', gap: 7, borderRadius: 23, borderWidth: 0.5, borderColor: 'rgba(255, 255, 255, 0.3)', backgroundColor: pressed ? 'rgba(20, 28, 48, 0.5)' : 'rgba(20, 28, 48, 0.28)', alignItems: 'center', justifyContent: 'center' })}>
      <View style={flip && currentLang() === 'ar' ? { transform: [{ scaleX: -1 }] } : undefined}>
        <Icon name={icon} size={word ? 18 : 21} color="#FFFFFF" />
      </View>
      {word ? (
        <Text weight="medium" style={{ color: '#FFFFFF', fontSize: 14, lineHeight: 21 }}>
          {word}
        </Text>
      ) : null}
      {badge ? (
        <View style={{ position: 'absolute', top: 5, end: 5, minWidth: 18, height: 18, borderRadius: 9, paddingHorizontal: 4, backgroundColor: '#E5382A', borderWidth: 1.5, borderColor: c.brand, alignItems: 'center', justifyContent: 'center' }}>
          <Text weight="semibold" style={{ color: '#FFFFFF', fontSize: 10, lineHeight: 14 }}>
            {badge > 99 ? '99+' : badge}
          </Text>
        </View>
      ) : null}
    </Pressable>
  );
}

/** The top of a full screen over the app: closing it, its name, and one thing to do. */
export function FullTop({ title, onClose, closeLabel, action }: { title: string; onClose: () => void; closeLabel: string; action?: ReactNode }) {
  const { top } = useSafeAreaInsets();
  return (
    <Row style={{ paddingTop: Math.max(top, 14) + 6, paddingHorizontal: 18, paddingBottom: 8 }}>
      <GlassButton icon="x" label={closeLabel} onPress={onClose} testID="full-close" />
      <Text size="lg" weight="semibold" numberOfLines={1} style={{ flex: 1, color: '#FFFFFF', textAlign: 'center' }} accessibilityRole="header">
        {title}
      </Text>
      <View style={{ width: 48 }}>{action}</View>
    </Row>
  );
}
