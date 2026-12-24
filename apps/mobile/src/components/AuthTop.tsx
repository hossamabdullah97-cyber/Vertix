import { Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { currentLang, setLang } from '@/lib/i18n';
import { Row, Text, VMark } from './ui';

/** What the screens before signing in open with: whose app this is, the other language, and what this screen is for. */
export function AuthTop({ title, body }: { title: string; body: string }) {
  const { top } = useSafeAreaInsets();
  const other = currentLang() === 'ar' ? 'en' : 'ar';
  return (
    <View style={{ paddingTop: Math.max(top, 14) + 6, paddingHorizontal: 22 }}>
      <Row style={{ justifyContent: 'space-between' }}>
        <VMark size={30} />
        <Pressable accessibilityRole="button" onPress={() => void setLang(other)} hitSlop={10} style={{ minHeight: 36, justifyContent: 'center' }} testID="auth-language">
          <Text size="sm" tone="muted">
            {other === 'en' ? 'English' : 'العربية'}
          </Text>
        </Pressable>
      </Row>
      <View style={{ marginTop: 44, gap: 2 }}>
        <Text weight="semibold" style={{ fontSize: 23, lineHeight: 35 }} accessibilityRole="header">
          {title}
        </Text>
        <Text tone="muted">{body}</Text>
      </View>
    </View>
  );
}
