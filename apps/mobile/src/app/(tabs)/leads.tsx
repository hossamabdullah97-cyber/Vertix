import { memo, useCallback, useEffect, useMemo, useState } from 'react';
import { FlatList, Pressable, RefreshControl, ScrollView, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { ConnectionBar } from '@/components/ConnectionBar';
import { FilterSheet, NOTHING, type Narrow } from '@/components/lead/Tools';
import { Face } from '@/components/Face';
import { LeadCard, leadName } from '@/components/people';
import { Mark } from '@/components/Setting';
import { TAB_ROOM } from '@/components/TabBar';
import { Top } from '@/components/Top';
import { Button, Card, Empty, Forward, Ghost, ListItem, Notice, Row, SearchField, Text } from '@/components/ui';
import { awaitsReply, filterLeads, partOf, search, type Interest, type Lead, type LeadFilter, type Stage, type Task } from '@/lib/crm';
import { isDue, type FollowUp } from '@/lib/follow-ups';
import { cap, date, number } from '@/lib/format';
import { tick } from '@/lib/haptic';
import { useLeads, useReturn } from '@/lib/leads';
import { radius, useColors } from '@/lib/theme';
import { useApi } from '@/lib/use-api';

/** Every person who left their details or was added: found, and narrowed to who needs an answer. */
export default function Leads() {
  const { t } = useTranslation();
  const c = useColors();
  const params = useLocalSearchParams<{ filter?: LeadFilter; q?: string }>();
  const [filter, setFilter] = useState<LeadFilter>(params.filter ?? 'all');
  const [q, setQ] = useState(params.q ?? '');
  const [narrow, setNarrow] = useState<Narrow>(NOTHING);
  const [open, setOpen] = useState(false);
  const [searching, setSearching] = useState(false);
  const tasks = useApi<Task[]>('/tasks');
  const followUps = useApi<FollowUp[]>('/follow-ups');
  const { data, by, error, loading, refreshing, reload, refresh, savedAt } = useLeads();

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
  useReturn(() => (void tasks.refresh(), void followUps.refresh(), refresh()));
  const waiting = (data ?? []).filter((l) => awaitsReply(l)).length;
  const toWrite = (followUps.data ?? []).filter((f) => isDue(f)).length;
  const due = (tasks.data ?? []).filter((x) => !x.completed && x.dueDate && new Date(x.dueDate).getTime() <= new Date().setHours(23, 59, 59, 999)).length;

  // When they were last heard from: the time shown beside them.
  const stages = useApi<Stage[]>('/leads/stages');
  // One in no stage stands in the first, as on the website.
  const firstStage = useMemo(() => [...(stages.data ?? [])].sort((a, b) => a.order - b.order)[0]?.id, [stages.data]);
  const seenAt = useCallback((l: Lead) => by.get(l.id)?.sign.at ?? l.createdAt, [by]);
  const shown = useMemo(() => {
    const list = search(filterLeads(data ?? [], filter, Date.now(), (l) => by.get(l.id)?.warmth ?? l.temperature), q).filter((l) => (!narrow.source || l.source === narrow.source) && (!narrow.stage || (l.stageId ?? firstStage) === narrow.stage) && l.value >= narrow.minValue);
    // Those heard from last first; narrowed to some, the most interested of them first.
    if (filter === 'all') return [...list].sort((a, b) => seenAt(b).localeCompare(seenAt(a)));
    return [...list].sort((a, b) => (by.get(b.id)?.score ?? 0) - (by.get(a.id)?.score ?? 0));
  }, [data, by, seenAt, filter, q, narrow, firstStage]);
  // Under the day or the month they were last heard from; a search or a filter is one list.
  const parted = filter === 'all' && !q.trim();
  const rows = useMemo(() => {
    const out: (Lead | string)[] = [];
    let last = '';
    for (const l of shown) {
      const part = parted ? partOf(seenAt(l)) : last;
      if (part !== last) out.push((last = part));
      out.push(l);
    }
    return out;
  }, [shown, parted, seenAt]);
  const partName = (p: string) => (/^\d/.test(p) ? cap(date(`${p}-15T12:00:00`, { month: 'long', year: p.startsWith(String(new Date().getFullYear())) ? undefined : 'numeric' })) : t(`leads.parts.${p}`));
  const narrows = Number(!!narrow.source) + Number(!!narrow.stage) + Number(narrow.minValue > 0);
  const narrowed = !!q || filter !== 'all' || narrows > 0;

  const seen = data?.length || narrowed;
  const wide = q ? true : searching;
  const patient = useMemo(() => (data ?? []).filter((l) => awaitsReply(l)).slice(0, 12), [data]);
  return (
    <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: c.page }}>
      <FlatList
        data={rows}
        keyExtractor={(x) => (typeof x === 'string' ? x : x.id)}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={reload} tintColor={c.accent} colors={[c.accent]} />}
        contentContainerStyle={{ paddingTop: 10, paddingBottom: TAB_ROOM + 10 }}
        ListHeaderComponent={
          <View style={{ gap: 14, paddingBottom: 14 }}>
            <View style={{ paddingHorizontal: 18 }}>
              <Top
                title={t('leads.title')}
                bell={false}
                actions={[
                  ...(seen
                    ? [
                        { icon: 'filter', label: t('leads.filters.more'), onPress: () => setOpen(true), testID: 'leads-filter', dot: filter !== 'all' || narrows > 0 },
                        { icon: wide ? 'x' : 'search', label: t(wide ? 'common.close' : 'leads.searchOpen'), onPress: () => (setQ(''), setSearching(!wide)), testID: 'leads-search-open' },
                      ]
                    : []),
                  { icon: 'plus', label: t('leads.add'), onPress: () => router.push('/lead/new'), testID: 'leads-add', main: true },
                ]}
              />
            </View>
            <View style={{ paddingHorizontal: 16, gap: 12 }}>
              <ConnectionBar savedAt={savedAt} />
              {wide && seen ? <SearchField autoFocus value={q} onChange={setQ} label={t('leads.search')} testID="leads-search" /> : null}
              {filter !== 'all' || narrows > 0 ? (
                <Row>
                  <Button small icon="x" label={filter !== 'all' ? t(`leads.filters.${filter}`) : t('leads.clear')} onPress={() => (tick(), setFilter('all'), setNarrow(NOTHING))} testID="filter-all" />
                </Row>
              ) : null}
              {error && !data ? <Notice tone="danger">{error}</Notice> : null}
            </View>
            {/* Those waiting, first and by face. */}
            {!narrowed && patient.length > 0 ? (
              <View style={{ gap: 9 }}>
                <Pressable accessibilityRole="button" onPress={() => (tick(), setFilter('waiting'))} testID="filter-waiting" hitSlop={8} style={{ paddingHorizontal: 20, alignSelf: 'flex-start' }}>
                  <Row gap={6}>
                    <Text weight="semibold">{t('leads.waitingTitle')}</Text>
                    <Text weight="semibold" tone="accent">
                      {number(waiting)}
                    </Text>
                    <Forward color={c.faint} size={13} />
                  </Row>
                </Pressable>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 13, paddingHorizontal: 18 }}>
                  {patient.map((l) => (
                    <Waiting key={l.id} lead={l} />
                  ))}
                </ScrollView>
              </View>
            ) : null}
            {due + toWrite > 0 && !narrowed ? (
              <View style={{ paddingHorizontal: 16 }}>
                <Card padded={false}>
                  {toWrite > 0 ? <ListItem title={t('followUps.dueCount', { count: toWrite })} leading={<Mark icon="send" />} onPress={() => router.push('/follow-ups')} testID="leads-follow-ups" /> : null}
                  {due > 0 ? <ListItem title={t('leads.tasksToday', { count: due })} leading={<Mark icon="check" />} onPress={() => router.push('/tasks')} testID="leads-tasks" /> : null}
                </Card>
              </View>
            ) : null}
          </View>
        }
        ListEmptyComponent={
          error && !data ? null : loading && !data ? (
            <View style={{ gap: 10, paddingHorizontal: 16 }}>
              {[0, 1, 2, 3, 4].map((i) => (
                <Ghost key={i} height={70} />
              ))}
            </View>
          ) : (
            <View style={{ paddingHorizontal: 16 }}>
              <Card>
                <Empty
                  icon="people"
                  title={narrowed ? t('leads.noMatch') : t('leads.empty')}
                  body={narrowed ? undefined : t('leads.emptyBody')}
                  action={narrowed ? undefined : <Row style={{ marginTop: 8 }}><Button label={t('cards.shareLong')} icon="send" onPress={() => router.push('/share')} /></Row>}
                />
              </Card>
            </View>
          )
        }
        renderItem={({ item, index }) => {
          // One sheet for them all, however long: its first row and its last are rounded.
          const first = index === 0;
          const last = index === rows.length - 1;
          return typeof item === 'string' ? <Line first={first} last={last} part={partName(item)} /> : <Line first={first} last={last} lead={item} interest={by.get(item.id)} reach={filter === 'waiting'} under={parted ? partOf(seenAt(item)) : undefined} />;
        }}
      />
      <FilterSheet open={open} value={narrow} onChange={setNarrow} filter={filter} onFilter={setFilter} onClose={() => setOpen(false)} />
    </SafeAreaView>
  );
}

/** One line of the list, drawn again only when something in it changed. */
const Line = memo(function Line({ first, last, part, lead, interest, reach, under }: { first: boolean; last: boolean; part?: string; lead?: Lead; interest?: Interest; reach?: boolean; under?: string }) {
  const c = useColors();
  return (
    <View style={{ marginHorizontal: 16, backgroundColor: c.surface, overflow: 'hidden', borderTopStartRadius: first ? radius.lg : 0, borderTopEndRadius: first ? radius.lg : 0, borderBottomStartRadius: last ? radius.lg : 0, borderBottomEndRadius: last ? radius.lg : 0, paddingTop: first ? 8 : 0, paddingBottom: last ? 8 : 0 }}>
      {lead ? (
        <LeadCard lead={lead} interest={interest} reach={reach} under={under} />
      ) : (
        <Text size="sm" weight="medium" tone="faint" accessibilityRole="header" style={{ paddingHorizontal: 18, paddingTop: first ? 5 : 13, paddingBottom: 3 }}>
          {part}
        </Text>
      )}
    </View>
  );
});

/** Someone waiting: their face in a ring. */
function Waiting({ lead }: { lead: Lead }) {
  const { t } = useTranslation();
  const c = useColors();
  const name = leadName(lead, t('leads.unknown'));
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={name} onPress={() => router.push(`/lead/${lead.id}`)} testID="waiting-face" style={{ width: 74, alignItems: 'center', gap: 5 }}>
      <View style={{ padding: 3, borderRadius: 40, borderWidth: 2.5, borderColor: c.accent }}>
        <Face name={name} photo={lead.photoUrl} size={62} />
      </View>
      <Text size="sm" numberOfLines={1} style={{ textAlign: 'center' }}>
        {name.split(/\s+/)[0]}
      </Text>
    </Pressable>
  );
}
