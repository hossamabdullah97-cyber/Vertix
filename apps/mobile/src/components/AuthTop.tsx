import { Pressable } from 'react-native';
import { currentLang, setLang } from '@/lib/i18n';
import { useColors } from '@/lib/theme';
import { Icon, Logo, Row, Text } from './ui';

/** The name of the app and the other language, on top of the screens before signing in. */
export function AuthTop() {
  const c = useColors();
  const other = currentLang() === 'ar' ? 'en' : 'ar';
  return (
    <Row style={{ justifyContent: 'space-between' }}>
      <Row gap={11}>
        <Logo size={42} />
        <Text size="lg" weight="semibold">
          Vertex Connect
        </Text>
      </Row>
      <Pressable accessibilityRole="button" onPress={() => void setLang(other)} style={({ pressed }) => ({ minHeight: 44, paddingHorizontal: 14, borderRadius: 13, backgroundColor: pressed ? c.elevated : c.surface, flexDirection: 'row', alignItems: 'center', gap: 7 })} testID="auth-language">
        <Icon name="globe" size={17} color={c.muted} />
        <Text size="sm">{other === 'en' ? 'English' : 'العربية'}</Text>
      </Pressable>
    </Row>
  );
}
