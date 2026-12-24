import { useEffect, useMemo, useState } from 'react';
import { Linking, Pressable, RefreshControl, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { GlassButton, Hero } from '@/components/hero';
import { leave } from '@/components/Blue';
import { Compose } from '@/components/lead/Compose';
import { LeadFields } from '@/components/lead/Fields';
import { meetingAsked, MeetingRequest, TheirWords, wroteItself } from '@/components/lead/Request';
import { Story } from '@/components/lead/Story';
import { Press, Rise } from '@/components/motion';
import { leadName, Ring, RoundAction, Score, useSign } from '@/components/people';
import { TimeField } from '@/components/studio/TimeField';
import { Avatar, Button, Card, Divider, Icon, ListItem, LoadingPage, Notice, Row, Screen, SectionTitle, Sheet, Text } from '@/components/ui';
import { write } from '@/lib/outbox';
import { toast } from '@/components/Toast';
import { canSaveContacts, saveContact } from '@/lib/phone';
import { reachOut, type Channel } from '@/lib/reach';
import { ConnectionBar } from '@/components/ConnectionBar';
import { waitingHours, whatsappHref, type Interest, type Lead, type Stage, type Task } from '@/lib/crm';
import { identityOf, type FullCard } from '@/lib/card-editor';
import { useReturn } from '@/lib/leads';
import { AddTask, setDone, TaskRow } from '@/components/Tasks';
import { date, relative } from '@/lib/format';
import { useColors, useShadow } from '@/lib/theme';
import { remindAt } from '@/lib/tasks';
import { currentLang } from '@/lib/i18n';
import { useApi } from '@/lib/use-api';
import { useSession, useWorkspaceFromLink } from '@/lib/session';
import type { LeadActivity, Task as WebTask } from '@/web/crm';
import { can } from '@/web/permissions';
import type { CustomFieldValue } from '@/web/shared';
import { activitiesOf, type CreatedItem, type TimelineResponse, type VisitItem } from '@/web/timeline';
import type { Group } from '../crm/duplicates';

/** One lead: reach them in a tap, write down what happened, and see the whole story. */
export default function LeadScreen() {
  const { id, org } = useLocalSearchParams<{ id: string; org?: string }>();
  const inWorkspace = useWorkspaceFromLink(org);
  const { t } = useTranslation();
  const c = useColors();
  const lead = useApi<Lead & { stageId: string | null }>(`/leads/${id}`);
  const timeline = useApi<TimelineResponse>(`/leads/${id}/timeline`);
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
  const [reminding, setReminding] = useState(false);
  /** When the reminder just set comes. */
  const [reminded, setReminded] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  /** Something written here waits on the phone for a connection. */
  const [kept, setKept] = useState(false);

  const [writing, setWriting] = useState(false);
  const [meeting, setMeeting] = useState<string | null>(null);

  const l = lead.data;

  async function reach(channel: Channel, text?: string) {
    if (!l) return;
    await reachOut(l, channel, text, (r) => !r.queued && void timeline.reload()).catch(() => setError(t('lead.cannotOpen')));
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

  async function patch(change: { stageId?: string; customFields?: Record<string, CustomFieldValue | null> }) {
    if (!l) return;
    const customFields = { ...l.customFields, ...change.customFields } as Lead['customFields'];
    lead.setData({ ...l, stageId: change.stageId ?? l.stageId, customFields });
    try {
      const r = await write(`/leads/${id}`, { method: 'PATCH', json: change });
      if (r.queued) setKept(true);
      else if (change.stageId) void timeline.reload();
    } catch (e) {
      lead.setData(l);
      setError((e as Error).message);
    }
  }

  const fixed = useMemo(() => (timeline.data?.items ?? []).filter((i): i is VisitItem | CreatedItem => i.kind === 'visit' || i.kind === 'created'), [timeline.data]);
  // Kept here as they change; read again with the timeline.
  const [activities, setActivities] = useState<LeadActivity[]>([]);
  useEffect(() => setActivities(timeline.data ? activitiesOf(timeline.data) : []), [timeline.data]);
  const twins = useApi<Group[]>('/leads/duplicates');
  const twin = twins.data?.find((g) => g.leads.some((x) => x.id === id));

  if (!inWorkspace || (lead.loading && !l)) return <LoadingPage />;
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

  const request = meetingAsked(activities);
  const asked = request ? null : activities.map(wroteItself).find(Boolean) ?? null;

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
              <Button label={t('lead.otherMessages')} kind="ghost" small onPress={() => setWriting(true)} testID="lead-compose" style={{ marginTop: -6, marginBottom: -8 }} />
            </>
          ) : (
            <Button label={t('lead.addNumber')} icon="phone" onPress={() => router.push(`/lead/edit/${id}`)} />
          )}
        </Card>
      </Rise>
      {request ? <MeetingRequest lead={l} request={request} onChange={(a) => setActivities((list) => list.map((x) => (x.id === a.id ? a : x)))} /> : null}
      {asked ? <TheirWords text={asked} when={relative(l.createdAt)} /> : null}
      {twin ? (
        <Press onPress={() => router.push({ pathname: '/crm/duplicates', params: { lead: id } })} testID="lead-twins" style={{ backgroundColor: c.warningSoft, borderRadius: 20, padding: 15 }}>
          <Row gap={12}>
            <Icon name="users" size={21} color={c.warning} />
            <Text style={{ flex: 1, color: c.warning }} weight="medium">
              {t('crm:duplicates.hint', { names: twin.leads.filter((x) => x.id !== id).map((x) => leadName(x, t('leads.unknown'))).join(currentLang() === 'ar' ? '، ' : ', ') })}
            </Text>
            <Text weight="semibold" style={{ color: c.warning }}>
              {t('crm:duplicates.review')}
            </Text>
          </Row>
        </Press>
      ) : null}
      <ConnectionBar savedAt={lead.savedAt} />
      {kept ? <Notice>{t('offline.kept')}</Notice> : null}
      {error ? <Notice tone="danger">{error}</Notice> : null}

      {canSaveContacts && (l.phone || l.email) ? (
        <Card padded={false}>
          <ListItem title={t('lead.saveContact')} leading={<Icon name="user-plus" size={21} color={c.accentText} />} onPress={() => void saveContact(l).then((done) => done && toast(t('lead.savedContact')), () => setError(t('lead.cannotOpen')))} testID="lead-save-contact" />
        </Card>
      ) : null}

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
                  onPress={() => s.id !== l.stageId && void patch({ stageId: s.id })}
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

      <Story leadId={id} fixed={fixed} activities={asked ? activities.filter((a) => !wroteItself(a)) : activities} setActivities={setActivities} tasks={(tasks.data ?? []) as WebTask[]} stages={stages.data ?? []} onKept={() => setKept(true)} />

      <LeadFields values={l.customFields} onChange={(field, value) => void patch({ customFields: { [field]: value } })} canManage={can(me, 'leads', 'full')} />

      <Compose open={writing} lead={l} first={message} onClose={() => setWriting(false)} onSent={() => void timeline.reload()} />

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
