import { Image, Pressable, View } from 'react-native';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { useSession } from '@/lib/session';
import { radius, useColors } from '@/lib/theme';
import { useApi } from '@/lib/use-api';
import { Avatar, Icon, Row, Text, VMark } from './ui';

/** Whose app this is, and in which workspace; what happened; and the person. On top of every tab. */
export function TopBar() {
  const { t } = useTranslation();
  const c = useColors();
  const { me, workspace, workspaces } = useSession();
  const unread = useApi<{ count: number }>('/notifications/unread-count');
  const many = workspaces.length > 1;
  const name = many && workspace ? (workspace.org.kind === 'PERSONAL' ? t('workspaces.personal') : workspace.org.name) : 'Vertex';
  const count = unread.data?.count ?? 0;
  return (
    <Row style={{ justifyContent: 'space-between', minHeight: 44 }} gap={12}>
      <Pressable accessibilityRole={many ? 'button' : undefined} disabled={!many} onPress={() => router.push('/workspaces')} style={{ flexShrink: 1 }} testID="workspace-switch">
        <Row gap={9}>
          <VMark size={24} />
          <Text size="lg" weight="semibold" numberOfLines={1} style={{ flexShrink: 1 }}>
            {name}
          </Text>
          {many && <Icon name="chevron-down" size={16} color={c.muted} />}
        </Row>
      </Pressable>
      <Row gap={6}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={count ? t('notifications.unread', { count }) : t('notifications.title')}
          onPress={() => router.push('/notifications')}
          style={({ pressed }) => ({ width: 44, height: 44, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center', backgroundColor: pressed ? c.surface : 'transparent' })}
          testID="open-notifications"
        >
          <Icon name="bell" size={23} />
          {count > 0 && (
            <View style={{ position: 'absolute', top: 4, end: 3, minWidth: 19, height: 19, borderRadius: 10, backgroundColor: c.accent, borderWidth: 2, borderColor: c.canvas, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 3 }}>
              <Text tone="onAccent" weight="semibold" style={{ fontSize: 10, lineHeight: 14 }}>
                {count > 99 ? '99+' : count}
              </Text>
            </View>
          )}
        </Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel={t('tabs.more')} onPress={() => router.push('/more')} hitSlop={6}>
          <Face name={me?.name || me?.email} photo={me?.avatarUrl} size={36} />
        </Pressable>
      </Row>
    </Row>
  );
}

/** A person's photo, or their initials. */
export function Face({ name, photo, size }: { name: string | null | undefined; photo?: string | null; size: number }) {
  return photo ? <Image source={{ uri: photo }} style={{ width: size, height: size, borderRadius: size / 2 }} accessibilityIgnoresInvertColors /> : <Avatar name={name} size={size} />;
}
