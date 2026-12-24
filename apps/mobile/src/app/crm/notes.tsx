import { useState } from 'react';
import { Pressable, RefreshControl } from 'react-native';
import { router, Stack } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Face } from '@/components/Face';
import { Card, Empty, Ghost, Notice, Row, Screen, Segmented, Text } from '@/components/ui';
import { relative } from '@/lib/format';
import { useSession } from '@/lib/session';
import { useColors } from '@/lib/theme';
import { useApi } from '@/lib/use-api';
import { splitMentions } from '@/web/mentions';

interface TeamNote {
  id: string;
  note: string;
  createdAt: string;
  editedAt: string | null;
  author: { id: string; name: string; avatarUrl: string | null } | null;
  mentions: { id: string; name: string }[];
  lead: { id: string; name: string | null; company: string | null };
}
type Filter = 'all' | 'mentions' | 'mine';

/** What the team wrote on its leads, newest first; each opens its lead. */
export default function Notes() {
  const { t } = useTranslation('crm');
  const c = useColors();
  const { me } = useSession();
  const [filter, setFilter] = useState<Filter>('all');
  const { data, error, loading, refreshing, reload } = useApi<TeamNote[]>(`/leads/notes?filter=${filter}`);
  return (
    <Screen edges={[]} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={reload} tintColor={c.accent} colors={[c.accent]} />}>
      <Stack.Screen options={{ title: t('notes.heading') }} />
      <Segmented<Filter> value={filter} onChange={setFilter} options={(['all', 'mentions', 'mine'] as const).map((f) => ({ value: f, label: t(`notes.filters.${f}`) }))} />
      {error && !data ? <Notice tone="danger">{error}</Notice> : null}
      {loading && !data ? [0, 1, 2].map((i) => <Ghost key={i} height={110} />) : null}
      {data && !data.length ? <Empty icon="file-text" title={t(`notes.empty.${filter}`)} /> : null}
      {(data ?? []).map((n) => (
        <Pressable key={n.id} accessibilityRole="button" onPress={() => router.push(`/lead/${n.lead.id}`)}>
          <Card tile style={{ gap: 9 }}>
            <Row gap={11}>
              <Face name={n.author?.name} photo={n.author?.avatarUrl} size={36} />
              <Text weight="medium" style={{ flex: 1 }} numberOfLines={1}>
                {n.author ? (n.author.id === me?.id ? t('notes.you') : n.author.name) : t('notes.someone')}
              </Text>
              <Text size="xs" tone="faint">
                {relative(n.createdAt)}
              </Text>
            </Row>
            <Text>{splitMentions(n.note, n.mentions).map((p, i) => (p.mention ? <Text key={i} tone="accent" weight="medium">{p.text}</Text> : p.text))}</Text>
            <Text size="sm" tone="accent" weight="medium" numberOfLines={1}>
              {[n.lead.name || t('notes.unnamedLead'), n.lead.company].filter(Boolean).join(' · ')}
            </Text>
          </Card>
        </Pressable>
      ))}
    </Screen>
  );
}
