import { useEffect, useMemo, useState } from 'react';
import { FlatList, Pressable, RefreshControl, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { ConnectionBar } from '@/components/ConnectionBar';
import { LeadCard } from '@/components/people';
import { TAB_ROOM } from '@/components/TabBar';
import { Button, Empty, Ghost, Icon, Notice, Row, SearchField, Segmented, Text } from '@/components/ui';
import { filterLeads, search, type LeadFilter } from '@/lib/crm';
import { number } from '@/lib/format';
import { tick } from '@/lib/haptic';
import { useLeads, useReturn } from '@/lib/leads';
import { useColors } from '@/lib/theme';

const FILTERS = ['all', 'hot', 'warm', 'cold', 'waiting', 'back'] as const;

/** Every lead the person may see: searched, and narrowed to who needs them. */
export default function Leads() {
  const { t } = useTranslation();
  const c = useColors();
  const params = useLocalSearchParams<{ filter?: LeadFilter }>();
  const [filter, setFilter] = useState<LeadFilter>(params.filter ?? 'all');
  const [q, setQ] = useState('');
  const { data, by, error, loading, refreshing, reload, savedAt } = useLeads();

  useEffect(() => {
    if (params.filter) setFilter(params.filter);
  }, [params.filter]);
  // Back from a lead that was changed, or one just added.
  useReturn(reload);

  const shown = useMemo(() => {
    const list = search(filterLeads(data ?? [], filter, Date.now(), (l) => by.get(l.id)?.warmth ?? l.temperature), q);
    // Newest first, as they came; narrowed to some, the most interested of them first.
    return filter === 'all' ? list : [...list].sort((a, b) => (by.get(b.id)?.score ?? 0) - (by.get(a.id)?.score ?? 0));
  }, [data, by, filter, q]);
  const narrowed = !!q || filter !== 'all';

  return (
    <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: c.canvas }}>
      <FlatList
        data={shown}
        keyExtractor={(l) => l.id}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={reload} tintColor={c.accent} colors={[c.accent]} />}
        contentContainerStyle={{ paddingHorizontal: 18, paddingTop: 14, paddingBottom: TAB_ROOM, gap: 10 }}
        ListHeaderComponent={
          <View style={{ gap: 12, paddingBottom: 4 }}>
            <Row style={{ minHeight: 46 }} gap={10}>
              <Row gap={9} align="baseline" style={{ flex: 1 }}>
                <Text weight="bold" style={{ fontSize: 27, lineHeight: 40 }} accessibilityRole="header">
                  {t('leads.title')}
                </Text>
                {data ? (
                  <Text size="lg" tone="muted">
                    {number(data.length)}
                  </Text>
                ) : null}
              </Row>
              <Pressable accessibilityRole="button" accessibilityLabel={t('home.scan')} onPress={() => router.push('/scan')} testID="leads-scan" style={({ pressed }) => ({ width: 46, height: 46, borderRadius: 15, backgroundColor: pressed ? c.elevated : c.surface, alignItems: 'center', justifyContent: 'center' })}>
                <Icon name="scan" size={23} />
              </Pressable>
              <Pressable accessibilityRole="button" accessibilityLabel={t('home.meet')} onPress={() => router.push('/lead/new')} testID="leads-add" style={({ pressed }) => ({ width: 46, height: 46, borderRadius: 15, backgroundColor: c.accent, opacity: pressed ? 0.8 : 1, alignItems: 'center', justifyContent: 'center' })}>
                <Icon name="plus" size={24} color={c.onAccent} />
              </Pressable>
            </Row>
            <ConnectionBar savedAt={savedAt} />
            <SearchField value={q} onChange={setQ} label={t('leads.search')} testID="leads-search" />
            <Segmented
              value={filter}
              onChange={(v) => {
                tick();
                setFilter(v);
              }}
              options={FILTERS.map((v) => ({ value: v, label: t(`leads.filters.${v}`) }))}
            />
            {error && !data ? <Notice tone="danger">{error}</Notice> : null}
          </View>
        }
        ListEmptyComponent={
          error && !data ? null : loading && !data ? (
            <View style={{ gap: 10 }}>
              {[0, 1, 2, 3, 4].map((i) => (
                <Ghost key={i} height={76} />
              ))}
            </View>
          ) : (
            <Empty
              icon="inbox"
              title={narrowed ? t('leads.noMatch') : t('leads.empty')}
              body={narrowed ? undefined : t('leads.emptyBody')}
              action={narrowed ? undefined : <Row style={{ marginTop: 8 }}><Button label={t('tabs.share')} icon="qr" onPress={() => router.push('/share')} /></Row>}
            />
          )
        }
        renderItem={({ item }) => <LeadCard lead={item} interest={by.get(item.id)} />}
      />
    </SafeAreaView>
  );
}
