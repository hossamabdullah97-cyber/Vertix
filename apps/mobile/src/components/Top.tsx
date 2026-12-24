import { Pressable, View } from 'react-native';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { useColors, useShadow } from '@/lib/theme';
import { useApi } from '@/lib/use-api';
import { Icon, Row, Text } from './ui';

interface Act {
  icon: string;
  label: string;
  onPress: () => void;
  testID?: string;
  /** The one mostly wanted: dark. */
  main?: boolean;
  /** Something is set, or waits behind it. */
  dot?: boolean;
}

/** What the four pages open with: their name, and what is done from there as round marks. */
export function Top({ title, actions = [], bell = true }: { title: string; actions?: Act[]; bell?: boolean }) {
  const { t } = useTranslation();
  const unread = useApi<{ count: number }>('/notifications/unread-count');
  const n = unread.data?.count ?? 0;
  return (
    <Row gap={9} style={{ minHeight: 46 }}>
      <Text weight="bold" numberOfLines={1} style={{ flex: 1, fontSize: 28, lineHeight: 42 }} accessibilityRole="header">
        {title}
      </Text>
      {bell ? <Mark icon="bell" label={n ? t('notifications.unread', { count: n }) : t('notifications.title')} dot={n > 0} onPress={() => router.push('/notifications')} testID="open-notifications" /> : null}
      {actions.map((a) => (
        <Mark key={a.icon} {...a} />
      ))}
    </Row>
  );
}

function Mark({ icon, label, dot = false, main = false, onPress, testID }: Act) {
  const c = useColors();
  const shadow = useShadow();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} testID={testID} hitSlop={3} style={({ pressed }) => ({ width: 44, height: 44, borderRadius: 22, backgroundColor: main ? c.main : pressed ? c.elevated : c.surface, boxShadow: main ? undefined : shadow, alignItems: 'center', justifyContent: 'center' })}>
      <Icon name={icon} size={20} color={main ? c.onMain : c.ink} />
      {dot ? <View style={{ position: 'absolute', top: 9, end: 10, width: 11, height: 11, borderRadius: 6, backgroundColor: c.badge, borderWidth: 2, borderColor: c.surface }} /> : null}
    </Pressable>
  );
}
