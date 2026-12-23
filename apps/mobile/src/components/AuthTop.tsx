import { Pressable, View } from 'react-native';
import { currentLang, setLang } from '@/lib/i18n';
import { Hero } from './hero';
import { Icon, Row, Text, VMark } from './ui';

/** How far the form climbs onto the blue. */
export const AUTH_LAP = 56;

/** The blue the screens before signing in open with: whose app this is, the other language, and what this screen is for. */
export function AuthTop({ title, body }: { title: string; body: string }) {
  const other = currentLang() === 'ar' ? 'en' : 'ar';
  return (
    <Hero lap={AUTH_LAP}>
      <Row style={{ justifyContent: 'space-between' }}>
        <Row gap={11}>
          <VMark size={32} color="#FFFFFF" />
          <Text size="lg" weight="semibold" style={{ color: '#FFFFFF' }}>
            Vertex Connect
          </Text>
        </Row>
        <Pressable accessibilityRole="button" onPress={() => void setLang(other)} style={({ pressed }) => ({ minHeight: 44, paddingHorizontal: 14, borderRadius: 14, backgroundColor: pressed ? 'rgba(255, 255, 255, 0.28)' : 'rgba(255, 255, 255, 0.16)', flexDirection: 'row', alignItems: 'center', gap: 7 })} testID="auth-language">
          <Icon name="globe" size={17} color="#FFFFFF" />
          <Text size="sm" style={{ color: '#FFFFFF' }}>
            {other === 'en' ? 'English' : 'العربية'}
          </Text>
        </Pressable>
      </Row>
      <View style={{ marginTop: 34, gap: 4 }}>
        <Text weight="bold" style={{ color: '#FFFFFF', fontSize: 31, lineHeight: 46 }} accessibilityRole="header">
          {title}
        </Text>
        <Text style={{ color: '#FFFFFF', opacity: 0.92, fontSize: 16, lineHeight: 26 }}>{body}</Text>
      </View>
    </Hero>
  );
}
