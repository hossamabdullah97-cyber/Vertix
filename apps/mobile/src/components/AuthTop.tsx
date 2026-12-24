import { Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { currentLang, setLang } from '@/lib/i18n';
import { useColors } from '@/lib/theme';
import { LightBar } from './hero';
import { Glow } from './Stage';
import { Icon, Row, Text, VMark } from './ui';

/** How far the form climbs onto the blue. */
export const AUTH_LAP = 30;
/** The sheet a form before signing in stands on. */
export const useAuthSheet = () => {
  const c = useColors();
  return { marginTop: -AUTH_LAP, borderTopStartRadius: AUTH_LAP, borderTopEndRadius: AUTH_LAP, backgroundColor: c.page, paddingHorizontal: 16, paddingTop: 22, gap: 18 } as const;
};

/** What the screens before signing in open with: whose app this is, the other language, and what this screen is for. */
export function AuthTop({ title, body }: { title: string; body: string }) {
  const c = useColors();
  const { top } = useSafeAreaInsets();
  const other = currentLang() === 'ar' ? 'en' : 'ar';
  return (
    <View style={{ backgroundColor: c.brand, paddingTop: Math.max(top, 14) + 8, paddingHorizontal: 22, paddingBottom: AUTH_LAP + 26, overflow: 'hidden' }}>
      <Glow color={c.brand} />
      <LightBar />
      <Row style={{ justifyContent: 'space-between' }}>
        <Row gap={10}>
          <VMark size={28} color="#FFFFFF" />
          <Text weight="semibold" size="lg" style={{ color: '#FFFFFF' }}>
            Vertex Connect
          </Text>
        </Row>
        <Pressable accessibilityRole="button" onPress={() => void setLang(other)} hitSlop={4} style={({ pressed }) => ({ height: 40, paddingHorizontal: 14, borderRadius: 20, flexDirection: 'row', gap: 7, alignItems: 'center', backgroundColor: pressed ? 'rgba(255, 255, 255, 0.28)' : 'rgba(255, 255, 255, 0.16)' })} testID="auth-language">
          <Icon name="globe" size={17} color="#FFFFFF" />
          <Text size="sm" weight="medium" style={{ color: '#FFFFFF' }}>
            {other === 'en' ? 'English' : 'العربية'}
          </Text>
        </Pressable>
      </Row>
      <View style={{ marginTop: 40 }}>
        <Text weight="bold" style={{ color: '#FFFFFF', fontSize: 29, lineHeight: 43 }} accessibilityRole="header">
          {title}
        </Text>
        <Text style={{ color: '#FFFFFF', opacity: 0.92 }}>{body}</Text>
      </View>
    </View>
  );
}
