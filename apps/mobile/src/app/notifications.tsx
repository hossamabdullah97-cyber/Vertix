import { useMemo, useState } from 'react';
import { Pressable, RefreshControl, SectionList, View } from 'react-native';
import { router, Stack, type Href } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Empty, Ghost, Icon, Notice, Row, Segmented, Text } from '@/components/ui';
import { api } from '@/lib/api';
import { relative } from '@/lib/format';
import { currentLang } from '@/lib/i18n';
import { appRoute } from '@/lib/links';
import { useSession } from '@/lib/session';
import { radius, useColors, useShadow } from '@/lib/theme';
import { useApi } from '@/lib/use-api';
import { bucketOf, CATEGORIES, CATEGORY_ICON, describe, linkOf, toneOf, type Bucket, type Notif } from '@/web/notifications';

type Tab = 'all' | 'unread' | 'archived';
const BUCKETS: Bucket[] = ['today', 'yesterday', 'week', 'earlier'];
/** As many as the API gives at a time. */
const PAGE = 30;

/** What happened for this person, newest first; a tap opens what it is about. */
export default function Notifications() {
  const { t } = useTranslation('notifications');
  const c = useColors();
  const { workspace, switchTo, workspaces } = useSession();
  const [tab, setTab] = useState<Tab>('all');
  const [cat, setCat] = useState<string>('all');
  const query = [tab === 'unread' && 'unread=true', tab === 'archived' && 'archived=true', cat !== 'all' && `category=${cat}`].filter(Boolean).join('&');
  const { data, setData, error, loading, refreshing, reload } = useApi<Notif[]>(`/notifications${query ? `?${query}` : ''}`);
  const [more, setMore] = useState(false);
  const [end, setEnd] = useState('');

  const change = (id: string, patch: Partial<Notif> | null) => setData((list) => (patch ? list?.map((x) => (x.id === id ? { ...x, ...patch } : x)) : list?.filter((x) => x.id !== id)) ?? null);
  async function open(n: Notif) {
    if (!n.readAt) {
      change(n.id, { readAt: new Date().toISOString() });
      void api(`/notifications/${n.id}/read`, { method: 'PATCH' }).catch(() => undefined);
    }
    const link = linkOf(n);
    const to = link && appRoute(link);
    if (!to) return;
    // About another of their workspaces: opened there.
    if (n.orgId && n.orgId !== workspace?.org.id && workspaces.some((w) => w.org.id === n.orgId)) await switchTo(n.orgId);
    router.push(to as Href);
  }
  const archive = (n: Notif) => {
    change(n.id, null);
    void api(`/notifications/${n.id}/archive`, { method: 'PATCH' }).catch(reload);
  };
  async function readAll() {
    setData((list) => list?.map((x) => ({ ...x, readAt: x.readAt ?? new Date().toISOString() })) ?? null);
    await api('/notifications/read-all', { method: 'POST' }).catch(() => undefined);
  }
  async function older() {
    const last = data?.[data.length - 1];
    if (!last || more || data.length < PAGE || end === last.id) return;
    setMore(true);
    const rows = await api<Notif[]>(`/notifications?${query ? `${query}&` : ''}cursor=${last.id}`).catch(() => []);
    if (rows.length) setData((list) => [...(list ?? []), ...rows.filter((r) => !list?.some((x) => x.id === r.id))]);
    else setEnd(last.id);
    setMore(false);
  }

  const sections = useMemo(() => BUCKETS.map((b) => ({ key: b, data: (data ?? []).filter((n) => bucketOf(n.createdAt) === b) })).filter((s) => s.data.length), [data]);
  const unread = tab !== 'archived' && (data ?? []).some((n) => !n.readAt);
  const mark = (icon: string, label: string, go: () => void, testID: string) => (
    <Pressable accessibilityRole="button" accessibilityLabel={label} hitSlop={8} onPress={go} testID={testID} style={{ width: 40, height: 40, alignItems: 'center', justifyContent: 'center' }}>
      <Icon name={icon} size={21} color={c.accentText} />
    </Pressable>
  );

  return (
    <View style={{ flex: 1, backgroundColor: c.canvas }}>
      <Stack.Screen
        options={{
          headerRight: () => (
            <Row gap={2}>
              {unread ? mark('check', t('markAll'), () => void readAll(), 'notifications-read-all') : null}
              {mark('settings', t('settings'), () => router.push('/account/notifications' as Href), 'notifications-settings')}
            </Row>
          ),
        }}
      />
      <SectionList
        sections={sections}
        keyExtractor={(n) => n.id}
        stickySectionHeadersEnabled={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={reload} tintColor={c.accent} colors={[c.accent]} />}
        contentContainerStyle={{ padding: 18, paddingBottom: 40 }}
        onEndReached={() => void older()}
        onEndReachedThreshold={0.4}
        ListHeaderComponent={
          <View style={{ gap: 8 }}>
            <Segmented<Tab> value={tab} onChange={setTab} options={(['all', 'unread', 'archived'] as const).map((v) => ({ value: v, label: t(`tabs.${v}`) }))} />
            <Segmented value={cat} onChange={setCat} options={['all', ...CATEGORIES].map((v) => ({ value: v, label: t(`categories.${v}`) }))} />
            {error && !data ? <Notice tone="danger">{error}</Notice> : null}
            {loading && !data ? [0, 1, 2, 3].map((i) => <Ghost key={i} height={74} />) : null}
          </View>
        }
        ListEmptyComponent={loading || error ? null : <Empty icon={tab === 'unread' ? 'check' : tab === 'archived' ? 'inbox' : 'bell'} title={t(`empty.${tab}Title`)} body={t(tab === 'archived' ? 'empty.archivedBody' : 'empty.body')} />}
        renderSectionHeader={({ section }) => (
          <Text size="sm" weight="medium" tone="muted" style={{ marginTop: 18, marginBottom: 8 }}>
            {t(`groups.${section.key}`)}
          </Text>
        )}
        ItemSeparatorComponent={Gap}
        renderItem={({ item }) => (
          <One
            n={item}
            archived={tab === 'archived'}
            onOpen={() => void open(item)}
            onArchive={() => archive(item)}
            other={workspaces.length > 1 && item.orgId && item.orgId !== workspace?.org.id ? workspaces.find((w) => w.org.id === item.orgId)?.org.name : undefined}
          />
        )}
      />
    </View>
  );
}

const Gap = () => <View style={{ height: 9 }} />;

function One({ n, archived, other, onOpen, onArchive }: { n: Notif; archived: boolean; /** The workspace it is about, when that is not the open one. */ other?: string; onOpen: () => void; onArchive: () => void }) {
  const { t } = useTranslation('notifications');
  const c = useColors();
  const shadow = useShadow();
  const said = describe(n, t, currentLang());
  const tone = toneOf(n);
  const [soft, ink] = n.readAt ? [c.canvas, c.muted] : tone === 'danger' ? [c.dangerSoft, c.danger] : tone === 'warning' ? [c.warningSoft, c.warning] : [c.accentSoft, c.accentText];
  return (
    <Pressable testID="notification" accessibilityRole="button" onPress={onOpen} style={({ pressed }) => ({ backgroundColor: pressed ? c.elevated : c.surface, borderRadius: radius.lg, boxShadow: shadow, paddingVertical: 13, paddingStart: 14, paddingEnd: 6 })}>
      <Row gap={13} align="flex-start">
        <View style={{ width: 44, height: 44, borderRadius: 14, backgroundColor: soft, alignItems: 'center', justifyContent: 'center' }}>
          <Icon name={CATEGORY_ICON[n.category] ?? 'bell'} size={20} color={ink} />
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text weight={n.readAt ? 'regular' : 'semibold'}>{said.title}</Text>
          {said.body ? (
            <Text size="sm" tone="muted" numberOfLines={3}>
              {said.body}
            </Text>
          ) : null}
          <Text size="xs" tone="faint" style={{ marginTop: 2 }}>
            {[relative(n.createdAt), other && t('otherWorkspace', { name: other })].filter(Boolean).join(' · ')}
          </Text>
        </View>
        {!archived && (
          <Pressable accessibilityRole="button" accessibilityLabel={t('actions.archive')} onPress={onArchive} hitSlop={4} style={{ width: 40, height: 40, alignItems: 'center', justifyContent: 'center' }} testID="notification-archive">
            <Icon name="x" size={17} color={c.faint} />
          </Pressable>
        )}
      </Row>
    </Pressable>
  );
}
