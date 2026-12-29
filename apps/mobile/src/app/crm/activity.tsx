import { useCallback, useEffect, useRef, useState } from 'react';
import { RefreshControl, View } from 'react-native';
import { router, Stack } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Face } from '@/components/Face';
import { Button, Card, Empty, Ghost, Icon, ListItem, Notice, Screen, SectionTitle, Segmented } from '@/components/ui';
import { api } from '@/lib/api';
import { cap, date, time } from '@/lib/format';
import { useColors } from '@/lib/theme';
import { useApi } from '@/lib/use-api';
import { ACTIVITY_META, sourceMeta, stageKey, type ActivityType, type Stage } from '@/web/crm';
import { byDay, TIMELINE_FILTERS, type TimelineFilter } from '@/web/timeline';

type LeadRef = { id: string; name: string | null; company: string | null };
type Person = { id: string; name: string; avatarUrl: string | null };
type Item =
  | { kind: 'activity'; id: string; at: string; lead: LeadRef; type: ActivityType; metadata: Record<string, unknown> | null; author: Person | null }
  | { kind: 'captured'; id: string; at: string; lead: LeadRef; source: string | null; card: string | null }
  | { kind: 'returned'; id: string; at: string; lead: LeadRef; card: string | null }
  | { kind: 'task'; id: string; at: string; lead: LeadRef; title: string; by: Person | null };
type Page = { items: Item[]; next: string | null };

/** What happened with everyone, newest first: what was said, who came in, who came back (apps/web/components/crm/ActivitiesTimeline.tsx). */
export default function Activity() {
  const { t } = useTranslation('crm');
  const c = useColors();
  const [kind, setKind] = useState<TimelineFilter>('all');
  const first = useApi<Page>(`/leads/activity?kind=${kind}`);
  const stages = useApi<Stage[]>('/leads/stages');
  // The pages after the first; another filter, or a fresh first page, starts them again.
  const [later, setLater] = useState<Page | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const turn = useRef(0);
  useEffect(() => {
    turn.current++;
    setLater(null);
  }, [kind, first.data]);

  const next = later ? later.next : (first.data?.next ?? null);
  const more = useCallback(async () => {
    if (!next) return;
    const mine = turn.current;
    setBusy(true);
    setError(null);
    try {
      const p = await api<Page>(`/leads/activity?kind=${kind}&before=${encodeURIComponent(next)}`);
      if (mine === turn.current) setLater((had) => ({ items: [...(had?.items ?? []), ...p.items], next: p.next }));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }, [next, kind]);

  // Pages meet at a shared moment: nothing is shown twice.
  const all = [...new Map([...(first.data?.items ?? []), ...(later?.items ?? [])].map((i) => [i.id, i])).values()];
  const stage = (id: unknown) => {
    const s = (stages.data ?? []).find((x) => x.id === id);
    return s ? t(stageKey(s.name), { defaultValue: s.name }) : t('feed.noStage');
  };
  const today = byDay([{ at: new Date().toISOString() }])[0]!.day;
  const yesterday = byDay([{ at: new Date(Date.now() - 86_400_000).toISOString() }])[0]!.day;
  const dayName = (day: string) => (day === today ? t('timeline.today') : day === yesterday ? t('timeline.yesterday') : cap(date(`${day}T12:00:00`, { weekday: 'long', day: 'numeric', month: 'long' })));
  const say = (i: Item): { icon: string; text: string } => {
    if (i.kind === 'captured') return { icon: 'user-plus', text: [t('feed.captured', { source: t(`sources.${i.source}`, { defaultValue: sourceMeta(i.source ?? '').label }) }), i.card && t('timeline.onCard', { card: i.card })].filter(Boolean).join(' · ') };
    if (i.kind === 'returned') return { icon: 'eye', text: i.card ? t('timeline.cameBack', { card: i.card }) : t('timeline.cameBackYours') };
    if (i.kind === 'task') return { icon: 'check', text: [t('timeline.taskDone'), i.title, i.by?.name].filter(Boolean).join(' · ') };
    const m = i.metadata ?? {};
    const what = i.type === 'STAGE_CHANGE' ? t('feed.moved', { from: stage(m.from), to: stage(m.to) }) : t(`activity.types.${i.type}`, { defaultValue: t('activity.fallback') });
    return { icon: ACTIVITY_META[i.type]?.icon ?? 'message', text: [[what, i.author?.name].filter(Boolean).join(' · '), typeof m.note === 'string' ? m.note : ''].filter(Boolean).join('\n') };
  };

  return (
    <Screen edges={[]} refreshControl={<RefreshControl refreshing={first.refreshing} onRefresh={first.reload} tintColor={c.accent} colors={[c.accent]} />}>
      <Stack.Screen options={{ title: t('activity.title') }} />
      <Segmented<TimelineFilter> value={kind} onChange={setKind} options={TIMELINE_FILTERS.map((f) => ({ value: f, label: t(`timeline.filters.${f}`) }))} />
      {first.error && !first.data ? <Notice tone="danger">{first.error}</Notice> : null}
      {first.loading && !first.data ? [0, 1, 2, 3].map((i) => <Ghost key={i} height={72} />) : null}
      {first.data && !all.length ? <Empty icon="clock" title={t('activity.noMatch')} /> : null}
      {byDay(all).map((d) => (
        <View key={d.day} style={{ gap: 10 }}>
          <SectionTitle>{dayName(d.day)}</SectionTitle>
          <Card padded={false}>
            {d.items.map((i) => {
              const x = say(i);
              const name = i.lead.name || t('table.unknownLead');
              return (
                <ListItem
                  key={i.id}
                  title={name}
                  subtitle={`${time(i.at)} · ${x.text}`}
                  subtitleLines={3}
                  leading={
                    <View>
                      <Face name={name} size={42} />
                      <View style={{ position: 'absolute', bottom: -4, end: -5, width: 21, height: 21, borderRadius: 11, borderWidth: 2, borderColor: c.surface, backgroundColor: c.accent, alignItems: 'center', justifyContent: 'center' }}>
                        <Icon name={x.icon} size={11} color="#FFFFFF" />
                      </View>
                    </View>
                  }
                  onPress={() => router.push(`/lead/${i.lead.id}`)}
                  testID="activity-row"
                />
              );
            })}
          </Card>
        </View>
      ))}
      {error ? <Notice tone="danger">{error}</Notice> : null}
      {next ? <Button label={t('feed.more')} kind="secondary" busy={busy} onPress={() => void more()} testID="activity-more" /> : null}
    </Screen>
  );
}
