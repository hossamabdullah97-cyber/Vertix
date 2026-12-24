import type { ReactNode } from 'react';
import { Pressable, View, type StyleProp, type ViewStyle } from 'react-native';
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

/** The blue a main screen opens with. What follows it is drawn over its foot by `lap`. */
export function Hero({ children, lap = 0, style }: { children: ReactNode; lap?: number; style?: StyleProp<ViewStyle> }) {
  const c = useColors();
  const { top } = useSafeAreaInsets();
  return (
    <View style={[{ backgroundColor: c.brand, paddingTop: Math.max(top, 14) + 6, paddingHorizontal: 18, paddingBottom: 22 + lap, borderBottomLeftRadius: 34, borderBottomRightRadius: 34 }, style]}>
      <LightBar />
      {/* Pulled down, the blue goes on above. */}
      <View style={{ position: 'absolute', top: -600, left: 0, right: 0, height: 601, backgroundColor: c.brand }} />
      {children}
    </View>
  );
}

/** A square mark on the blue (or on black): back, close, edit. */
export function GlassButton({ icon, label, onPress, badge, flip = false, word = false, testID }: { icon: string; label: string; onPress: () => void; badge?: number; /** Its label written beside it: a mark alone is guessed at. */ word?: boolean; /** Turned the way the language reads. */ flip?: boolean; testID?: string }) {
  const c = useColors();
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label} testID={testID} hitSlop={4} style={({ pressed }) => ({ minWidth: 48, height: 48, paddingHorizontal: word ? 14 : 0, flexDirection: 'row', gap: 8, borderRadius: 16, backgroundColor: pressed ? 'rgba(255, 255, 255, 0.28)' : 'rgba(255, 255, 255, 0.16)', alignItems: 'center', justifyContent: 'center' })}>
      <View style={flip && currentLang() === 'ar' ? { transform: [{ scaleX: -1 }] } : undefined}>
        <Icon name={icon} size={word ? 19 : 22} color="#FFFFFF" />
      </View>
      {word ? (
        <Text weight="medium" style={{ color: '#FFFFFF', fontSize: 15 }}>
          {label}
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
