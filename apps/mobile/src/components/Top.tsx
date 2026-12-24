import { Pressable, View } from 'react-native';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { useColors } from '@/lib/theme';
import { useApi } from '@/lib/use-api';
import { Icon, Row, Text } from './ui';

/** What each of the four pages opens with: its name, what it is for in one line, and the notifications, always in the same place. */
export function Top({ title, about }: { title: string; about: string }) {
  const { t } = useTranslation();
  const c = useColors();
  const unread = useApi<{ count: number }>('/notifications/unread-count');
  const n = unread.data?.count ?? 0;
  return (
    <Row gap={14} align="flex-start">
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text weight="bold" style={{ fontSize: 28, lineHeight: 41 }} accessibilityRole="header">
          {title}
        </Text>
        <Text tone="muted" style={{ fontSize: 15, lineHeight: 23 }}>
          {about}
        </Text>
      </View>
      <Pressable accessibilityRole="button" accessibilityLabel={n ? t('notifications.unread', { count: n }) : t('notifications.title')} onPress={() => router.push('/notifications')} testID="open-notifications" hitSlop={6} style={({ pressed }) => ({ width: 46, height: 46, borderRadius: 23, backgroundColor: pressed ? c.elevated : c.surface, alignItems: 'center', justifyContent: 'center' })}>
        <Icon name="bell" size={22} />
        {n ? (
          <View style={{ position: 'absolute', top: 2, end: 2, minWidth: 18, height: 18, borderRadius: 9, paddingHorizontal: 4, backgroundColor: c.badge, borderWidth: 1.5, borderColor: c.canvas, alignItems: 'center', justifyContent: 'center' }}>
            <Text weight="semibold" style={{ color: '#FFFFFF', fontSize: 10, lineHeight: 14 }}>
              {n > 99 ? '99+' : n}
            </Text>
          </View>
        ) : null}
      </Pressable>
    </Row>
  );
}
