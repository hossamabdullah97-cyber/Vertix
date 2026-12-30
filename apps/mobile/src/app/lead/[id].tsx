import { useEffect, useMemo, useState } from 'react';
import { RefreshControl, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { leave } from '@/components/Blue';
import { GlassButton, LightBar } from '@/components/hero';
import { Stage as PersonStage } from '@/components/Stage';
import { Compose } from '@/components/lead/Compose';
import { LeadFollowUp } from '@/components/lead/FollowUp';
import { LeadFields } from '@/components/lead/Fields';
import { meetingAsked, MeetingRequest, TheirWords, wroteItself } from '@/components/lead/Request';
import { Story } from '@/components/lead/Story';
import { Later, Press, Rise } from '@/components/motion';
import { leadName, RoundAction, useSign } from '@/components/people';
import { Mark } from '@/components/Setting';
import { usePhoto } from '@/components/studio/PhotoField';
import { TimeField } from '@/components/studio/TimeField';
import { Badge, Button, Card, faceColor, Icon, initialsOf, ListItem, LoadingPage, Notice, Row, Screen, SectionTitle, Sheet, Text } from '@/components/ui';
import { write } from '@/lib/outbox';
import { toast } from '@/components/Toast';
import { canSaveContacts, saveContact } from '@/lib/phone';
import { reachOut, type Channel } from '@/lib/reach';
import { ConnectionBar } from '@/components/ConnectionBar';
import { waitingHours, whatsappHref, type Interest, type Lead, type Stage, type Task } from '@/lib/crm';
import { isDue, type FollowUp } from '@/lib/follow-ups';
import { identityOf, ltr, type FullCard } from '@/lib/card-editor';
import { useReturn } from '@/lib/leads';
import { AddTask, setDone, TaskRow } from '@/components/Tasks';
import { date, relative } from '@/lib/format';
import { useColors } from '@/lib/theme';
import { remindAt } from '@/lib/tasks';
import { currentLang } from '@/lib/i18n';
import { look } from '@/lib/cache';
import { useApi } from '@/lib/use-api';
import { useSession, useWorkspaceFromLink } from '@/lib/session';
import { isLostStage, type LeadActivity, type Task as WebTask } from '@/web/crm';
import { can } from '@/web/permissions';
import { LOST_REASONS, type CustomFieldValue, type LostReason } from '@/web/shared';
import { activitiesOf, type CreatedItem, type TimelineResponse, type VisitItem } from '@/web/timeline';
import type { Group } from '../crm/duplicates';

/** How far the sheet climbs over their colour. */
const LAP = 30;

/** One lead: reach them in a tap, write down what happened, and see the whole story. */
export default function LeadScreen() {
  const { id, org } = useLocalSearchParams<{ id: string; org?: string }>();
  const inWorkspace = useWorkspaceFromLink(org);
  const { t } = useTranslation();
  const c = useColors();
  const { top } = useSafeAreaInsets();
  // From the list it was opened in, what is known of them is there at once.
  const lead = useApi<Lead & { stageId: string | null }>(`/leads/${id}`, (org) => look<(Lead & { stageId: string | null })[]>(org, '/leads')?.data.find((x) => x.id === id));
  const timeline = useApi<TimelineResponse>(`/leads/${id}/timeline`);
  const stages = useApi<Stage[]>('/leads/stages');
  const tasks = useApi<Task[]>(`/tasks?leadId=${encodeURIComponent(id)}`, (org) => look<Task[]>(org, '/tasks')?.data.filter((x) => x.lead?.id === id));
  const interest = useApi<Interest[]>(`/leads/interest?id=${encodeURIComponent(id)}`, (org) => look<Interest[]>(org, '/leads/interest')?.data.filter((x) => x.id === id));
  const cards = useApi<FullCard[]>('/cards');
  const follow = useApi<{ followUp: FollowUp | null }>(`/follow-ups/lead/${id}`);
  const { me } = useSession();
  const say = useSign();
  // Back from editing the lead: read it again.
  useReturn(() => (interest.refresh(), follow.refresh(), lead.refresh()));

  async function toggleTask(task: Task) {
    const completed = !task.completed;
    tasks.setData((list) => list?.map((x) => (x.id === task.id ? { ...x, completed, completedAt: completed ? new Date().toISOString() : null } : x)) ?? null);
    try {
      if (!(await setDone(task, completed)).queued) void timeline.refresh();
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

  const photo = usePhoto(t('moment.addPhoto'), [1, 1], (photoUrl) => void patch({ photoUrl }));
  const [writing, setWriting] = useState(false);
  const [picking, setPicking] = useState<'stage' | 'lost' | 'remind' | null>(null);
  const [meeting, setMeeting] = useState<string | null>(null);

  const l = lead.data;

  async function reach(channel: Channel, text?: string) {
    if (!l) return;
    await reachOut(l, channel, text, (r) => !r.queued && void timeline.refresh()).catch(() => setError(t('lead.cannotOpen')));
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

  async function patch(change: { stageId?: string; lostReason?: LostReason; photoUrl?: string; customFields?: Record<string, CustomFieldValue | null> }) {
    if (!l) return;
    const customFields = { ...l.customFields, ...change.customFields } as Lead['customFields'];
    // Why it was lost goes with being lost, as on the server.
    const lostReason = change.lostReason ?? (change.stageId ? null : l.lostReason);
    lead.setData({ ...l, stageId: change.stageId ?? l.stageId, lostReason, photoUrl: change.photoUrl ?? l.photoUrl, customFields });
    try {
      const r = await write(`/leads/${id}`, { method: 'PATCH', json: change });
      if (r.queued) setKept(true);
      else if (change.stageId) void timeline.refresh();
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

  const followUp = follow.data?.followUp ?? null;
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

  const stage = (stages.data ?? []).find((x) => x.id === l.stageId);
  const stageName = (x: { name: string }) => t(`stages.${x.name.toLowerCase()}`, { defaultValue: x.name });
  const comma = currentLang() === 'ar' ? '، ' : ', ';
  const open = (tasks.data ?? []).filter((x) => !x.completed || Date.now() - new Date(x.completedAt ?? 0).getTime() < 86_400_000);

  const ways = [
    { key: 'whatsapp', icon: 'whatsapp', to: wa, go: () => void reach('WHATSAPP') },
    { key: 'call', icon: 'phone', to: l.phone, go: () => void reach('CALL') },
    { key: 'email', icon: 'mail', to: l.email, go: () => void reach('EMAIL') },
    { key: 'meet', icon: 'calendar-plus', to: 'any', go: () => setMeeting(remindAt('tomorrow').toISOString()) },
  ];
  const tall = Math.max(top, 14) + 290;
  const hero = (
    <PersonStage photo={l.photoUrl} color={faceColor(name)} initials={initialsOf(name)} height={tall} lift={LAP}>
      <LightBar />
      <Row style={{ paddingTop: Math.max(top, 12) + 6, paddingHorizontal: 16, justifyContent: 'space-between' }}>
        <GlassButton icon="back" flip label={t('lead.back')} onPress={leave} testID="lead-back" />
        <Row gap={8}>
          {l.photoUrl ? null : <GlassButton icon="camera" label={t('moment.addPhoto')} onPress={() => photo.open()} testID="lead-photo" />}
          <GlassButton icon="pen" word={t('lead.edit')} label={t('lead.edit')} onPress={() => router.push(`/lead/edit/${id}`)} testID="lead-edit" />
        </Row>
      </Row>
      <View style={{ position: 'absolute', start: 22, end: 22, bottom: LAP + 14 }}>
        <Text weight="bold" numberOfLines={1} accessibilityRole="header" style={{ color: '#FFFFFF', fontSize: 27, lineHeight: 40 }}>
          {name}
        </Text>
        <Text numberOfLines={1} style={{ color: '#FFFFFF', opacity: 0.92 }}>
          {[l.company, l.phone ? ltr(l.phone) : l.email].filter(Boolean).join(' · ') || t(`sources.${l.source}`, { defaultValue: l.source })}
        </Text>
      </View>
    </PersonStage>
  );

  return (
    <Screen edges={[]} hero={hero} contentStyle={{ marginTop: -LAP, borderTopStartRadius: LAP, borderTopEndRadius: LAP, backgroundColor: c.page, paddingHorizontal: 16, paddingTop: 18, gap: 14 }} refreshControl={<RefreshControl refreshing={timeline.refreshing} onRefresh={() => (void lead.reload(), void interest.reload(), void timeline.reload())} tintColor="#FFFFFF" progressViewOffset={top} colors={[c.accent]} />}>
      <Row gap={9}>
        {ways.map((w) => (
          <RoundAction key={w.key} icon={w.icon} label={t(w.key === 'meet' ? 'lead.meeting' : `lead.${w.key}`)} tone={w.key === 'whatsapp' && w.to ? c.whatsapp : undefined} disabled={!w.to} onPress={w.go} testID={`lead-${w.key}`} />
        ))}
      </Row>
      {/* What to do now, and the words to do it with: the follow-up's own, on its day. */}
      {followUp && isDue(followUp) ? null : <Rise>
        <Card style={{ gap: 12 }}>
          <Row gap={12}>
            <Mark icon={seen?.warmth === 'HOT' ? 'flame' : waiting !== null && waiting >= 24 ? 'clock' : 'message'} tone={seen?.warmth === 'HOT' ? 'danger' : 'accent'} size={44} />
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text weight="semibold" size="lg">
                {t(waiting !== null && waiting >= 24 ? 'lead.now.waiting' : seen?.warmth === 'HOT' ? 'lead.now.hot' : waiting !== null ? 'lead.now.fresh' : 'lead.now.keep')}
              </Text>
              <Text size="sm" tone="muted">
                {[seen ? `${say(seen.sign, l.metAt)}${comma}${relative(seen.sign.at)}` : null, waiting !== null && waiting >= 24 ? t('lead.waiting', { count: Math.floor(waiting / 24) }) : null].filter(Boolean).join('. ')}
              </Text>
            </View>
          </Row>
          {wa || l.email ? (
            <>
              <Text style={{ backgroundColor: c.canvas, borderRadius: 18, borderBottomStartRadius: 5, paddingHorizontal: 15, paddingVertical: 12, overflow: 'hidden' }}>
                {message}
              </Text>
              <Row gap={8} style={{ flexWrap: 'wrap' }}>
                <Button small style={{ flexGrow: 1 }} label={t(wa ? 'lead.readyWhatsapp' : 'lead.readyEmail')} icon="send" kind="soft" onPress={() => void reach(wa ? 'WHATSAPP' : 'EMAIL', message)} testID="lead-ready" />
                <Button small label={t('lead.otherMessages')} kind="ghost" onPress={() => setWriting(true)} testID="lead-compose" />
              </Row>
            </>
          ) : (
            <Button small label={t('lead.addNumber')} icon="phone" onPress={() => router.push(`/lead/edit/${id}`)} />
          )}
        </Card>
      </Rise>}
      {follow.data ? <LeadFollowUp item={followUp} leadId={id} reachable={!!(l.phone || l.email)} onChange={(next) => (next === 'kept' ? setKept(true) : (follow.setData({ followUp: next }), void timeline.refresh(), void lead.refresh()))} /> : null}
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

      {reminded ? <Notice tone="success">{t('lead.remind.done', { when: reminded })}</Notice> : null}

      {/* Everything else done with them: a row each, opening only when it is wanted. */}
      <Card padded={false}>
        {stages.data?.length ? (
          <>
            <ListItem title={t('lead.stage')} leading={<Mark icon="chart-bar" />} trailing={<Badge label={stage ? stageName(stage) : t('lead.noStage')} tone="accent" />} onPress={() => setPicking('stage')} testID="lead-stage" />
          </>
        ) : null}
        {stage && isLostStage(stage) ? <ListItem title={t('company:ask.why')} leading={<Mark icon="help" />} trailing={<Badge label={l.lostReason ? t(`company:lost.${l.lostReason}`) : t('company:ask.add')} tone={l.lostReason ? 'neutral' : 'warning'} />} onPress={() => setPicking('lost')} testID="lead-lost" /> : null}
        <ListItem title={t('lead.remind.title')} leading={<Mark icon="bell" />} onPress={() => setPicking('remind')} testID="lead-remind" />
        {canSaveContacts && (l.phone || l.email) ? (
          <>
            <ListItem title={t('lead.saveContact')} leading={<Mark icon="user-plus" />} onPress={() => void saveContact(l).then((done) => done && toast(t('lead.savedContact')), () => setError(t('lead.cannotOpen')))} testID="lead-save-contact" />
          </>
        ) : null}
      </Card>

      {open.length > 0 && (
        <View style={{ gap: 10 }}>
          <SectionTitle>{t('lead.toDo')}</SectionTitle>
          <Card padded={false}>
            {open.map((task, i) => (
              <View key={task.id}>
                <TaskRow task={task} onToggle={toggleTask} showLead={false} />
              </View>
            ))}
          </Card>
        </View>
      )}

      <Later>
      <Story leadId={id} fixed={fixed} activities={asked ? activities.filter((a) => !wroteItself(a)) : activities} setActivities={setActivities} tasks={(tasks.data ?? []) as WebTask[]} stages={stages.data ?? []} onKept={() => setKept(true)} />

      <LeadFields values={l.customFields} onChange={(field, value) => void patch({ customFields: { [field]: value } })} canManage={can(me, 'leads', 'full')} />
      </Later>

      {/* One sheet for both, so the question follows the choice without a second one opening. */}
      <Sheet visible={picking === 'stage' || picking === 'lost'} title={t(picking === 'lost' ? 'company:ask.title' : 'lead.stage')} onClose={() => setPicking(null)} closeLabel={t('common.close')}>
        {picking === 'lost' ? (
          <>
            <Card padded={false}>
              {LOST_REASONS.map((r) => (
                <ListItem
                  key={r}
                  title={t(`company:lost.${r}`)}
                  trailing={r === l.lostReason ? <Icon name="check" size={20} color={c.accentText} /> : <View />}
                  testID={`lost-${r}`}
                  onPress={() => {
                    void patch({ lostReason: r });
                    setPicking(null);
                  }}
                />
              ))}
            </Card>
            <Button kind="ghost" label={t('company:ask.skip')} onPress={() => setPicking(null)} testID="lost-skip" />
          </>
        ) : (
          <>
        <Text tone="muted">{t('lead.stageBody')}</Text>
        <Card padded={false}>
          {(stages.data ?? []).map((x, i) => (
            <View key={x.id}>
              <ListItem
                title={stageName(x)}
                trailing={x.id === l.stageId ? <Icon name="check" size={20} color={c.accentText} /> : <View />}
                testID={`stage-${x.name.toLowerCase()}`}
                onPress={() => {
                  if (x.id !== l.stageId) void patch({ stageId: x.id });
                  setPicking(x.id !== l.stageId && isLostStage(x) ? 'lost' : null);
                }}
              />
            </View>
          ))}
        </Card>
          </>
        )}
      </Sheet>

      <Sheet visible={picking === 'remind'} title={t('lead.remind.title')} onClose={() => setPicking(null)} closeLabel={t('common.close')}>
        <Text tone="muted">{t('lead.remind.body')}</Text>
        <Card padded={false}>
          {(['hour', 'tomorrow', 'week'] as const).map((k, i) => (
            <View key={k}>
              <ListItem title={t(`lead.remind.${k}`)} testID={`remind-${k}`} trailing={<View />} onPress={reminding ? undefined : () => (setPicking(null), void remind(remindAt(k)))} />
            </View>
          ))}
        </Card>
        <SectionTitle>{t('lead.remind.other')}</SectionTitle>
        <Card>
          <AddTask
            leadId={id}
            onAdded={(task) => {
              tasks.setData((list) => [...(list ?? []), task]);
              void timeline.refresh();
              setPicking(null);
            }}
            onKept={() => (setKept(true), setPicking(null))}
          />
        </Card>
      </Sheet>

      <Compose open={writing} lead={l} first={message} onClose={() => setWriting(false)} onSent={() => void timeline.refresh()} />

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
