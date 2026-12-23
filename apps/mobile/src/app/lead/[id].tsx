import { useMemo, useState } from 'react';
import { Linking, Pressable, RefreshControl, TextInput, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { GlassButton, Hero } from '@/components/hero';
import { leave } from '@/components/Blue';
import { Rise } from '@/components/motion';
import { leadName, Ring, RoundAction, Score, useSign } from '@/components/people';
import { TimeField } from '@/components/studio/TimeField';
import { Avatar, Button, Card, Divider, Icon, Loading, Notice, Row, Screen, SectionTitle, Sheet, Text } from '@/components/ui';
import { write } from '@/lib/outbox';
import { ConnectionBar } from '@/components/ConnectionBar';
import { waitingHours, whatsappHref, type Interest, type Lead, type Stage, type Task } from '@/lib/crm';
import { identityOf, type FullCard } from '@/lib/card-editor';
import { useReturn } from '@/lib/leads';
import { AddTask, setDone, TaskRow } from '@/components/Tasks';
import { date, relative, time } from '@/lib/format';
import { fonts, useColors, useShadow } from '@/lib/theme';
import { remindAt } from '@/lib/tasks';
import { currentLang } from '@/lib/i18n';
import { useApi } from '@/lib/use-api';
import { useSession, useWorkspaceFromLink } from '@/lib/session';

type Item =
  | { kind: 'visit'; id: string; at: string; card: { name: string } | null; returning: boolean; tapped: boolean; actions: { type: string; action?: string }[] }
  | { kind: 'created'; id: string; at: string; source: string | null; card: { name: string } | null }
  | { kind: 'activity'; id: string; at: string; type: string; metadata: Record<string, unknown> | null; author: { name: string } | null }
  | { kind: 'task'; id: string; at: string; event: 'created' | 'completed'; title: string };

interface Timeline {
  items: Item[];
  summary: { visits: number; returns: number; lastVisitAt: string | null; contacts: number; openTasks: number };
}

const CONTACT_ICON: Record<string, string> = { CALL: 'phone', WHATSAPP: 'whatsapp', EMAIL: 'mail', MEETING: 'calendar', NOTE: 'file-text', STAGE_CHANGE: 'chart-bar', MERGE: 'users' };

/** One lead: reach them in a tap, write down what happened, and see the whole story. */
export default function LeadScreen() {
  const { id, org } = useLocalSearchParams<{ id: string; org?: string }>();
  const inWorkspace = useWorkspaceFromLink(org);
  const { t } = useTranslation();
  const c = useColors();
  const lead = useApi<Lead & { stageId: string | null }>(`/leads/${id}`);
  const timeline = useApi<Timeline>(`/leads/${id}/timeline`);
  const stages = useApi<Stage[]>('/leads/stages');
  const tasks = useApi<Task[]>(`/tasks?leadId=${encodeURIComponent(id)}`);
  const interest = useApi<Interest[]>(`/leads/interest?id=${encodeURIComponent(id)}`);
  const cards = useApi<FullCard[]>('/cards');
  const { me } = useSession();
  const shadow = useShadow();
  const say = useSign();
  // Back from editing the lead: read it again.
  useReturn(() => (interest.reload(), lead.reload()));

  async function toggleTask(task: Task) {
    const completed = !task.completed;
    tasks.setData((list) => list?.map((x) => (x.id === task.id ? { ...x, completed, completedAt: completed ? new Date().toISOString() : null } : x)) ?? null);
    try {
      if (!(await setDone(task, completed)).queued) void timeline.reload();
    } catch {
      tasks.setData((list) => list?.map((x) => (x.id === task.id ? task : x)) ?? null);
    }
  }
  const [note, setNote] = useState('');
  const [reminding, setReminding] = useState(false);
  /** When the reminder just set comes. */
  const [reminded, setReminded] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  /** Something written here waits on the phone for a connection. */
  const [kept, setKept] = useState(false);

  const [meeting, setMeeting] = useState<string | null>(null);

  const l = lead.data;
  const stageName = (sid: unknown) => stages.data?.find((s) => s.id === sid)?.name ?? '—';

  async function reach(channel: 'CALL' | 'WHATSAPP' | 'EMAIL', text?: string) {
    if (!l) return;
    const url = channel === 'CALL' ? `tel:${l.phone}` : channel === 'EMAIL' ? `mailto:${l.email}${text ? `?body=${encodeURIComponent(text)}` : ''}` : whatsappHref(l.phone ?? '', text);
    if (!url) return;
    // Reaching out is logged on the lead: the follow-up reminders wait for it.
    void write(`/leads/${id}/contact`, { method: 'POST', json: { channel } })
      .then((r) => {
        if (!r.queued) void timeline.reload();
      })
      .catch(() => undefined);
    await Linking.openURL(url).catch(() => setError(t('lead.cannotOpen')));
  }

  async function addNote() {
    if (!note.trim()) return;
    setSaving(true);
    setError(null);
    try {
      const r = await write(`/leads/${id}/activities`, { method: 'POST', json: { type: 'NOTE', note: note.trim() } });
      setNote('');
      if (r.queued) setKept(true);
      else await timeline.reload();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSaving(false);
    }
  }

  /** A task with an hour to it: it reaches the phone when it comes. */
  async function remind(at: Date, title: 'lead.remind.task' | 'lead.meet.task' = 'lead.remind.task') {
    if (!l) return;
    setReminding(true);
    setError(null);
    try {
      const r = await write<Task>('/tasks', { method: 'POST', json: { title: t(title, { name: l.name || l.email || l.phone }), leadId: id, dueDate: at.toISOString() } });
      if (r.queued) setKept(true);
      else tasks.setData((list) => [...(list ?? []), r.data]);
      setReminded(date(at, { weekday: 'long', day: 'numeric', month: 'long', hour: 'numeric', minute: '2-digit' }));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setReminding(false);
    }
  }

  async function moveTo(stageId: string) {
    if (!l || stageId === l.stageId) return;
    lead.setData({ ...l, stageId });
    try {
      const r = await write(`/leads/${id}`, { method: 'PATCH', json: { stageId } });
      if (!r.queued) void timeline.reload();
    } catch (e) {
      lead.setData(l);
      setError((e as Error).message);
    }
  }

  const items = useMemo(() => (timeline.data?.items ?? []).filter((i) => !(i.kind === 'activity' && i.type === 'NOTE' && !i.metadata?.note)), [timeline.data]);

  if (!inWorkspace || (lead.loading && !l)) return <Loading />;
  if (!l)
    return (
      <Screen>
        <Notice tone="danger">{lead.error ?? t('lead.notFound')}</Notice>
        <Button label={t('lead.back')} kind="secondary" onPress={leave} />
      </Screen>
    );

  const waiting = waitingHours(l);
  const wa = l.phone ? whatsappHref(l.phone) : null;
  const seen = interest.data?.[0] ?? null;
  const name = leadName(l, t('leads.unknown'));

  // A message ready to send: who writes it, and why now. It can be changed before it goes.
  const mine = cards.data?.find((x) => x.ownerId === me?.id) ?? cards.data?.[0];
  const company = mine ? identityOf(mine).company.trim() : '';
  const from = (me?.name ?? '').trim().split(/\s+/)[0] ?? '';
  const kind = seen?.sign.kind;
  const message = [
    l.name ? t('lead.say.hello', { name: l.name.trim().split(/\s+/)[0] }) : t('lead.say.helloOnly'),
    from ? t(company ? 'lead.say.meFrom' : 'lead.say.me', { me: from, company }) : '',
    t(`lead.say.${kind === 'met' ? 'met' : kind === 'left' ? 'left' : kind === 'added' || !kind ? 'added' : 'interest'}`),
  ].filter(Boolean).join(' ');

  const hero = (
    <Hero lap={74}>
      <Row style={{ justifyContent: 'space-between' }}>
        <GlassButton icon="back" flip label={t('lead.back')} onPress={leave} testID="lead-back" />
        <GlassButton icon="pen" label={t('edit.title')} onPress={() => router.push(`/lead/edit/${id}`)} testID="lead-edit" />
      </Row>
      <View style={{ alignItems: 'center', marginTop: -26 }}>
        <Ring score={seen?.score ?? 0} size={96}>
          <Avatar name={name} size={78} />
        </Ring>
        <Text weight="bold" numberOfLines={2} style={{ color: '#FFFFFF', fontSize: 26, lineHeight: 38, textAlign: 'center', marginTop: 8 }}>
          {name}
        </Text>
        <Text numberOfLines={1} style={{ color: '#FFFFFF', opacity: 0.9, textAlign: 'center' }}>
          {[l.company, t(`sources.${l.source}`, { defaultValue: l.source })].filter(Boolean).join(' · ')}
        </Text>
      </View>
      <Row gap={6} align="flex-start" style={{ marginTop: 18 }}>
        <RoundAction dark icon={<Icon name="phone" size={23} color="#FFFFFF" />} label={t('lead.call')} disabled={!l.phone} onPress={() => void reach('CALL')} testID="lead-call" />
        <RoundAction dark icon={<Icon name="whatsapp" size={24} color="#FFFFFF" />} label={t('lead.whatsapp')} disabled={!wa} onPress={() => void reach('WHATSAPP')} testID="lead-whatsapp" />
        <RoundAction dark icon={<Icon name="mail" size={23} color="#FFFFFF" />} label={t('lead.email')} disabled={!l.email} onPress={() => void reach('EMAIL')} testID="lead-email" />
        <RoundAction dark icon={<Icon name="calendar" size={23} color="#FFFFFF" />} label={t('lead.meet.title')} onPress={() => setMeeting(remindAt('tomorrow').toISOString())} testID="lead-meet" />
      </Row>
    </Hero>
  );

  return (
    <Screen edges={[]} hero={hero} contentStyle={{ marginTop: -74 }} refreshControl={<RefreshControl refreshing={timeline.refreshing} onRefresh={() => (void lead.reload(), void interest.reload(), void timeline.reload())} tintColor="#FFFFFF" colors={[c.accent]} />}>
      <Rise>
        <Card style={{ gap: 14 }}>
          <Row gap={13}>
            {seen ? <Score interest={seen} size={56} /> : null}
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text size="lg" weight="semibold">
                {t(waiting !== null && waiting >= 24 ? 'lead.now.waiting' : seen?.warmth === 'HOT' ? 'lead.now.hot' : waiting !== null ? 'lead.now.fresh' : 'lead.now.keep')}
              </Text>
              <Text size="sm" tone="muted">
                {[seen ? `${say(seen.sign)}${currentLang() === 'ar' ? '، ' : ', '}${relative(seen.sign.at)}` : null, waiting !== null && waiting >= 24 ? t('lead.waiting', { count: Math.floor(waiting / 24) }) : null].filter(Boolean).join('. ')}
              </Text>
            </View>
          </Row>
          {wa || l.email ? (
            <>
              <View style={{ backgroundColor: c.canvas, borderRadius: 16, paddingHorizontal: 14, paddingVertical: 11 }}>
                <Text size="sm">{message}</Text>
              </View>
              <Button label={t('lead.ready')} icon={wa ? 'whatsapp' : 'mail'} kind={wa ? 'whatsapp' : 'primary'} onPress={() => void reach(wa ? 'WHATSAPP' : 'EMAIL', message)} testID="lead-ready" />
            </>
          ) : (
            <Button label={t('lead.addNumber')} icon="phone" onPress={() => router.push(`/lead/edit/${id}`)} />
          )}
        </Card>
      </Rise>
      <ConnectionBar savedAt={lead.savedAt} />
      {kept ? <Notice>{t('offline.kept')}</Notice> : null}
      {error ? <Notice tone="danger">{error}</Notice> : null}

      {stages.data && stages.data.length > 0 && (
        <View style={{ gap: 10 }}>
          <SectionTitle>{t('lead.stage')}</SectionTitle>
          <Row gap={8} style={{ flexWrap: 'wrap' }}>
            {stages.data.map((s) => {
              const on = s.id === l.stageId;
              return (
                <Pressable
                  key={s.id}
                  accessibilityRole="button"
                  accessibilityState={{ selected: on }}
                  onPress={() => moveTo(s.id)}
                  style={{ paddingHorizontal: 16, minHeight: 42, justifyContent: 'center', borderRadius: 21, backgroundColor: on ? c.ink : c.surface, boxShadow: on ? undefined : shadow }}
                >
                  <Text style={{ color: on ? c.canvas : c.ink, fontSize: 14 }} weight={on ? 'medium' : 'regular'}>
                    {t(`stages.${s.name.toLowerCase()}`, { defaultValue: s.name })}
                  </Text>
                </Pressable>
              );
            })}
          </Row>
        </View>
      )}

      <View style={{ gap: 10 }}>
        <SectionTitle>{t('lead.remind.title')}</SectionTitle>
        <Row gap={8} style={{ flexWrap: 'wrap' }}>
          {(['hour', 'tomorrow', 'week'] as const).map((k) => (
            <Pressable key={k} accessibilityRole="button" disabled={reminding} onPress={() => void remind(remindAt(k))} testID={`remind-${k}`} style={({ pressed }) => ({ paddingHorizontal: 16, minHeight: 42, justifyContent: 'center', borderRadius: 21, backgroundColor: pressed ? c.elevated : c.surface, boxShadow: shadow })}>
              <Text style={{ fontSize: 14 }}>{t(`lead.remind.${k}`)}</Text>
            </Pressable>
          ))}
        </Row>
        {reminded ? <Notice tone="success">{t('lead.remind.done', { when: reminded })}</Notice> : null}
      </View>

      <Card>
        <TextInput
          value={note}
          onChangeText={setNote}
          placeholder={t('lead.notePlaceholder')}
          placeholderTextColor={c.faint}
          multiline
          accessibilityLabel={t('lead.notePlaceholder')}
          style={{ minHeight: 64, color: c.ink, fontFamily: fonts.regular, fontSize: 15, textAlignVertical: 'top', textAlign: 'auto' }}
          testID="lead-note"
        />
        <Row style={{ justifyContent: 'flex-end', marginTop: 8 }}>
          <Button label={t('lead.addNote')} small onPress={addNote} busy={saving} disabled={!note.trim()} testID="lead-add-note" />
        </Row>
      </Card>

      <View style={{ gap: 8 }}>
        <SectionTitle>{t('tasks.title')}</SectionTitle>
        <Card padded={false}>
          {(tasks.data ?? [])
            .filter((x) => !x.completed || Date.now() - new Date(x.completedAt ?? 0).getTime() < 86_400_000)
            .map((task, i) => (
              <View key={task.id}>
                {i > 0 && <Divider />}
                <TaskRow task={task} onToggle={toggleTask} showLead={false} />
              </View>
            ))}
          <View style={{ padding: 16, paddingTop: tasks.data?.length ? 8 : 16 }}>
            <AddTask
              leadId={id}
              onAdded={(task) => {
                tasks.setData((list) => [...(list ?? []), task]);
                void timeline.reload();
              }}
              onKept={() => setKept(true)}
            />
          </View>
        </Card>
      </View>

      {timeline.data && (
        <Row gap={10}>
          <Mini label={t('lead.visits')} value={timeline.data.summary.visits} />
          <Mini label={t('lead.contacts')} value={timeline.data.summary.contacts} />
          <Mini label={t('lead.openTasks')} value={timeline.data.summary.openTasks} />
        </Row>
      )}

      <View style={{ gap: 8 }}>
        <SectionTitle>{t('lead.history')}</SectionTitle>
        <Card style={{ paddingVertical: 10 }}>
          {items.map((it, i) => (
            <HistoryRow key={it.id} item={it} stageName={stageName} first={i === 0} last={i === items.length - 1} />
          ))}
        </Card>
      </View>

      <Button label={t('lead.openOnWeb')} kind="secondary" icon="external-link" onPress={() => router.push({ pathname: '/web', params: { path: `/leads?lead=${id}` } })} />

      <Sheet visible={!!meeting} title={t('lead.meet.heading', { name })} onClose={() => setMeeting(null)} closeLabel={t('common.close')}>
        <Text tone="muted">{t('lead.meet.body')}</Text>
        <TimeField kind="datetime" label={t('lead.meet.when')} value={meeting ? localStamp(new Date(meeting)) : ''} onChange={(v) => setMeeting(new Date(v).toISOString())} testID="meet-when" />
        <Button
          label={t('lead.meet.save')}
          busy={reminding}
          testID="meet-save"
          onPress={async () => {
            await remind(new Date(meeting!), 'lead.meet.task');
            setMeeting(null);
          }}
        />
      </Sheet>
    </Screen>
  );
}

/** A moment as the date field holds it, on the phone's own clock: "2026-12-24T10:00". */
function localStamp(d: Date): string {
  return new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
}

function Mini({ label, value }: { label: string; value: number }) {
  const c = useColors();
  const shadow = useShadow();
  return (
    <View style={{ flex: 1, backgroundColor: c.surface, borderRadius: 20, paddingHorizontal: 14, paddingVertical: 12, boxShadow: shadow }}>
      <Text size="lg" weight="bold">
        {value}
      </Text>
      <Text size="xs" tone="muted">
        {label}
      </Text>
    </View>
  );
}

/** One thing that happened, on the line that joins it to the ones around it. */
function HistoryRow({ item, stageName, first, last }: { item: Item; stageName: (id: unknown) => string; first: boolean; last: boolean }) {
  const { t } = useTranslation();
  const c = useColors();
  let icon = 'sparkle';
  let title = '';
  let body = '';
  switch (item.kind) {
    case 'visit':
      icon = 'eye';
      title = item.returning ? t('history.cameBack') : t('history.viewed');
      body = [item.tapped ? t('history.byTap') : t('history.byLink'), ...item.actions.map((a) => t(`history.did.${a.type === 'CLICK' ? a.action ?? 'link' : a.type}`, { defaultValue: t('history.did.link') }))].join(' · ');
      break;
    case 'created':
      icon = 'user-plus';
      title = t('history.created');
      body = [t(`sources.${item.source}`, { defaultValue: item.source ?? '' }), item.card?.name].filter(Boolean).join(' · ');
      break;
    case 'activity':
      icon = CONTACT_ICON[item.type] ?? 'sparkle';
      title = item.type === 'STAGE_CHANGE' ? t('history.moved', { from: stageName(item.metadata?.from), to: stageName(item.metadata?.to) }) : t(`history.types.${item.type}`, { defaultValue: item.type });
      body = [typeof item.metadata?.note === 'string' ? item.metadata.note : '', item.author?.name].filter(Boolean).join(' · ');
      break;
    case 'task':
      icon = item.event === 'completed' ? 'check' : 'plus';
      title = item.event === 'completed' ? t('history.taskDone') : t('history.taskAdded');
      body = item.title;
      break;
  }
  const theirs = item.kind === 'visit' || item.kind === 'created';
  return (
    <Row gap={13} align="flex-start" style={{ paddingVertical: 10 }}>
      {!(first && last) && <View style={{ position: 'absolute', start: 16, width: 2, top: first ? 24 : 0, bottom: last ? undefined : 0, height: last ? 24 : undefined, backgroundColor: c.line }} />}
      <View style={{ width: 34, height: 34, borderRadius: 17, backgroundColor: theirs ? c.accentSoft : c.elevated, alignItems: 'center', justifyContent: 'center' }}>
        <Icon name={icon} size={17} color={theirs ? c.accentText : c.muted} />
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Row style={{ justifyContent: 'space-between' }} gap={8}>
          <Text weight="medium" style={{ flex: 1 }}>
            {title}
          </Text>
          <Text size="xs" tone="faint">
            {date(item.at, { day: 'numeric', month: 'short' })} {time(item.at)}
          </Text>
        </Row>
        {body ? (
          <Text size="sm" tone="muted">
            {body}
          </Text>
        ) : null}
      </View>
    </Row>
  );
}
