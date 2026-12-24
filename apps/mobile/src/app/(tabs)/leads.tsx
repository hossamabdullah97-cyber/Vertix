import { useEffect, useMemo, useState } from 'react';
import { FlatList, Pressable, RefreshControl, ScrollView, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { ConnectionBar } from '@/components/ConnectionBar';
import { FilterSheet, NOTHING, type Narrow } from '@/components/lead/Tools';
import { LeadCard } from '@/components/people';
import { TAB_ROOM } from '@/components/TabBar';
import { Top } from '@/components/Top';
import { Button, Empty, Forward, Ghost, Icon, Notice, Row, SearchField, Text } from '@/components/ui';
import { awaitsReply, filterLeads, partOf, search, type Lead, type LeadFilter, type Task } from '@/lib/crm';
import { cap, date } from '@/lib/format';
import { tick } from '@/lib/haptic';
import { useLeads, useReturn } from '@/lib/leads';
import { useColors } from '@/lib/theme';
import { useApi } from '@/lib/use-api';

/** Everyone, and the two groups worth going to first; the rest is in the filter. */
const FILTERS = ['all', 'waiting', 'hot'] as const;

/** Every person who left their details or was added: found, and narrowed to who needs an answer. */
export default function Leads() {
  const { t } = useTranslation();
  const c = useColors();
  const params = useLocalSearchParams<{ filter?: LeadFilter; q?: string }>();
  const [filter, setFilter] = useState<LeadFilter>(params.filter ?? 'all');
  const [q, setQ] = useState(params.q ?? '');
  const [narrow, setNarrow] = useState<Narrow>(NOTHING);
  const [open, setOpen] = useState(false);
  const tasks = useApi<Task[]>('/tasks');
  const { data, by, error, loading, refreshing, reload, savedAt } = useLeads();

  useEffect(() => {
    if (params.filter) setFilter(params.filter);
  }, [params.filter]);
  useEffect(() => {
    if (params.q) {
      setQ(params.q);
      setFilter('all');
    }
  }, [params.q]);
  // Back from a lead that was changed, or one just added.
  useReturn(() => (void tasks.reload(), reload()));
  const waiting = (data ?? []).filter((l) => awaitsReply(l)).length;
  const due = (tasks.data ?? []).filter((x) => !x.completed && x.dueDate && new Date(x.dueDate).getTime() <= new Date().setHours(23, 59, 59, 999)).length;

  const shown = useMemo(() => {
    const list = search(filterLeads(data ?? [], filter, Date.now(), (l) => by.get(l.id)?.warmth ?? l.temperature), q).filter((l) => (!narrow.source || l.source === narrow.source) && l.value >= narrow.minValue);
    // Newest first, as they came; narrowed to some, the most interested of them first.
    return filter === 'all' ? list : [...list].sort((a, b) => (by.get(b.id)?.score ?? 0) - (by.get(a.id)?.score ?? 0));
  }, [data, by, filter, q, narrow]);
  // As they came, under the day or the month they came in; a search or a filter is one list.
  const parted = filter === 'all' && !q.trim();
  const rows = useMemo(() => {
    const out: (Lead | string)[] = [];
    let last = '';
    for (const l of shown) {
      const part = parted ? partOf(l.createdAt) : last;
      if (part !== last) out.push((last = part));
      out.push(l);
    }
    return out;
  }, [shown, parted]);
  const partName = (p: string) => (/^\d/.test(p) ? cap(date(`${p}-15T12:00:00`, { month: 'long', year: p.startsWith(String(new Date().getFullYear())) ? undefined : 'numeric' })) : t(`leads.parts.${p}`));
  const narrows = Number(!!narrow.source) + Number(narrow.minValue > 0);
  const narrowed = !!q || filter !== 'all' || narrows > 0;

  return (
    <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: c.page }}>
      <FlatList
        data={rows}
        keyExtractor={(x) => (typeof x === 'string' ? x : x.id)}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={reload} tintColor={c.accent} colors={[c.accent]} />}
        contentContainerStyle={{ paddingHorizontal: 18, paddingTop: 8, paddingBottom: TAB_ROOM + 60 }}
        ListHeaderComponent={
          <View style={{ gap: 12, paddingBottom: 14 }}>
            <Top title={t('leads.title')} />
            <ConnectionBar savedAt={savedAt} />
            {data?.length || narrowed ? (
              <>
                <SearchField value={q} onChange={setQ} label={t('leads.search')} testID="leads-search" />
                <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -18, flexGrow: 0 }} contentContainerStyle={{ gap: 8, paddingHorizontal: 18 }} keyboardShouldPersistTaps="handled">
                  {FILTERS.map((v) => (
                    <Chip key={v} on={filter === v} label={t(`leads.filters.${v}`)} count={v === 'waiting' ? waiting : undefined} onPress={() => (tick(), setFilter(v))} testID={`filter-${v}`} />
                  ))}
                  <Chip on={narrows > 0 || !FILTERS.includes(filter as (typeof FILTERS)[number])} icon="filter" label={t('leads.filters.more')} onPress={() => setOpen(true)} testID="leads-filter" />
                </ScrollView>
              </>
            ) : null}
            {due > 0 ? (
              <Pressable accessibilityRole="button" onPress={() => router.push('/tasks')} testID="leads-tasks" style={{ backgroundColor: c.soft, borderRadius: 14, paddingHorizontal: 14, minHeight: 44, justifyContent: 'center' }}>
                <Row gap={12}>
                  <Icon name="check" size={17} color={c.accentText} />
                  <Text size="sm" weight="medium" style={{ flex: 1 }}>
                    {t('leads.tasksToday', { count: due })}
                  </Text>
                  <Forward color={c.faint} size={14} />
                </Row>
              </Pressable>
            ) : null}
            {error && !data ? <Notice tone="danger">{error}</Notice> : null}
          </View>
        }
        ListEmptyComponent={
          error && !data ? null : loading && !data ? (
            <View style={{ gap: 10 }}>
              {[0, 1, 2, 3, 4].map((i) => (
                <Ghost key={i} height={52} />
              ))}
            </View>
          ) : (
            <Empty
              icon="people"
              title={narrowed ? t('leads.noMatch') : t('leads.empty')}
              body={narrowed ? undefined : t('leads.emptyBody')}
              action={narrowed ? undefined : <Row style={{ marginTop: 8 }}><Button label={t('cards.share')} icon="qr" kind="secondary" onPress={() => router.push('/share')} /></Row>}
            />
          )
        }
        renderItem={({ item, index }) => {
          if (typeof item === 'string')
            return (
              <Text size="xs" weight="medium" tone="faint" accessibilityRole="header" style={{ marginTop: index ? 16 : 0, marginBottom: 2 }}>
                {partName(item)}
              </Text>
            );
          return <LeadCard lead={item} interest={by.get(item.id)} reach={filter === 'waiting'} />;
        }}
      />
      {/* The one thing done from here, wherever the list is. */}
      <Pressable accessibilityRole="button" accessibilityLabel={t('leads.add')} onPress={() => router.push('/lead/new')} testID="leads-add" style={({ pressed }) => ({ position: 'absolute', bottom: 16, end: 18, width: 54, height: 54, borderRadius: 27, backgroundColor: c.accent, transform: [{ scale: pressed ? 0.94 : 1 }], alignItems: 'center', justifyContent: 'center', boxShadow: '0 8px 18px -6px rgba(11, 26, 63, 0.45)' })}>
        <Icon name="plus" size={23} color={c.onAccent} />
      </Pressable>
      <FilterSheet open={open} value={narrow} onChange={setNarrow} filter={filter} onFilter={setFilter} onClose={() => setOpen(false)} />
    </SafeAreaView>
  );
}

function Chip({ on, label, count, icon, onPress, testID }: { on: boolean; label: string; count?: number; icon?: string; onPress: () => void; testID?: string }) {
  const c = useColors();
  const ink = on ? c.page : c.ink;
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ selected: on }} onPress={onPress} testID={testID} hitSlop={{ top: 6, bottom: 6 }} style={{ minHeight: 34, borderRadius: 17, paddingHorizontal: 13, flexDirection: 'row', alignItems: 'center', gap: 7, backgroundColor: on ? c.ink : c.canvas }}>
      {icon ? <Icon name={icon} size={14} color={ink} /> : null}
      <Text weight={on ? 'medium' : 'regular'} style={{ color: ink, fontSize: 13, lineHeight: 20 }}>
        {label}
      </Text>
      {count ? (
        <Text weight="medium" style={{ color: on ? ink : c.danger, fontSize: 13, lineHeight: 20 }}>
          {count}
        </Text>
      ) : null}
    </Pressable>
  );
}
