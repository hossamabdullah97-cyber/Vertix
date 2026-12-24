import { Pressable, View } from 'react-native';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { useColors } from '@/lib/theme';
import { useApi } from '@/lib/use-api';
import { Icon, Row, Text } from './ui';

/** What each of the four pages opens with: its name, and the notifications, always in the same place. */
export function Top({ title, action }: { title: string; /** One thing more, before the bell. */ action?: { icon: string; label: string; onPress: () => void; testID?: string } }) {
  const { t } = useTranslation();
  const unread = useApi<{ count: number }>('/notifications/unread-count');
  const n = unread.data?.count ?? 0;
  return (
    <Row gap={4} style={{ minHeight: 40 }}>
      <Text weight="semibold" style={{ flex: 1, fontSize: 21, lineHeight: 32 }} accessibilityRole="header">
        {title}
      </Text>
      {action ? <Mark icon={action.icon} label={action.label} onPress={action.onPress} testID={action.testID} /> : null}
      <Mark icon="bell" label={n ? t('notifications.unread', { count: n }) : t('notifications.title')} dot={n > 0} onPress={() => router.push('/notifications')} testID="open-notifications" />
    </Row>
  );
}

function Mark({ icon, label, dot = false, onPress, testID }: { icon: string; label: string; dot?: boolean; onPress: () => void; testID?: string }) {
  const c = useColors();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} testID={testID} hitSlop={4} style={({ pressed }) => ({ width: 40, height: 40, borderRadius: 20, backgroundColor: pressed ? c.canvas : 'transparent', alignItems: 'center', justifyContent: 'center' })}>
      <Icon name={icon} size={22} />
      {dot ? <View style={{ position: 'absolute', top: 8, end: 9, width: 9, height: 9, borderRadius: 5, backgroundColor: c.badge, borderWidth: 1.5, borderColor: c.page }} /> : null}
    </Pressable>
  );
}
