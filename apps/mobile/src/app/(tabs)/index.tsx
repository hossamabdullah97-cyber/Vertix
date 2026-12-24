import { useMemo, type ReactNode } from 'react';
import { Pressable, RefreshControl, View } from 'react-native';
import { router, type Href } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { CardTile } from '@/components/CardTile';
import { NumberTile } from '@/components/charts';
import { ConnectionBar } from '@/components/ConnectionBar';
import { GoalsPanel, type Goals } from '@/components/Goals';
import { GlassButton, Hero } from '@/components/hero';
import { Press, Rise } from '@/components/motion';
import { LeadCard, RoundAction } from '@/components/people';
import { TAB_ROOM } from '@/components/TabBar';
import { setDone, TaskRow } from '@/components/Tasks';
import { Face } from '@/components/Face';
import { Button, Card, Divider, Ghost, Icon, Row, Screen, SectionTitle, Text } from '@/components/ui';
import type { FullCard } from '@/lib/card-editor';
import { today, type Task } from '@/lib/crm';
import { cap, number } from '@/lib/format';
import { useLeads, useReturn } from '@/lib/leads';
import { useNumbers } from '@/lib/numbers';
import { useSession } from '@/lib/session';
import { radius, useColors } from '@/lib/theme';
import { useApi } from '@/lib/use-api';

/** As many as are read at a glance; the rest are a tap away. */
const ROWS = 3;
/** How far the card climbs onto the blue. */
const LAP = 92;

/** The person's own card, the four things done most, who to talk to today, and how the week went. */
export default function Home() {
  const { t } = useTranslation();
  const c = useColors();
  const { me, workspace, workspaces } = useSession();
  const cards = useApi<FullCard[]>('/cards');
  const leads = useLeads();
  const tasks = useApi<Task[]>('/tasks');
  const week = useNumbers(7);
  const goals = useApi<Goals>('/goals');
  const unread = useApi<{ count: number }>('/notifications/unread-count');

  const reload = () => {
    void cards.reload();
    void leads.reload();
    void tasks.reload();
    void week.reload();
    void unread.reload();
    void goals.reload();
  };
  useReturn(reload);

  const now = Date.now();
  const people = useMemo(() => today(leads.data ?? [], leads.by), [leads.data, leads.by]);
  const due = useMemo(() => {
    const endOfDay = new Date();
    endOfDay.setHours(23, 59, 59, 999);
    // Ticked off just now stays in sight, struck through, until the next visit.
    return (tasks.data ?? []).filter((x) => x.dueDate && new Date(x.dueDate).getTime() <= endOfDay.getTime() && (!x.completed || now - new Date(x.completedAt ?? 0).getTime() < 3_600_000));
  }, [tasks.data, now]);

  async function toggleTask(task: Task) {
    const completed = !task.completed;
    tasks.setData((list) => list?.map((x) => (x.id === task.id ? { ...x, completed, completedAt: completed ? new Date().toISOString() : null } : x)) ?? null);
    await setDone(task, completed).catch(() => tasks.setData((list) => list?.map((x) => (x.id === task.id ? task : x)) ?? null));
  }

  const mine = cards.data?.find((x) => x.ownerId === me?.id) ?? cards.data?.[0];
  const first = (me?.name ?? '').trim().split(/\s+/)[0] || me?.email || '';
  const many = workspaces.length > 1;
  const hour = new Date().getHours();
  const hello = t(hour >= 4 && hour < 12 ? 'home.morning' : 'home.evening');
  const views = week.of('VIEW');
  const saves = week.of('SAVE');

  const hero = (
    <Hero lap={LAP}>
      <Row gap={12} style={{ minHeight: 48 }}>
        <Pressable accessibilityRole="button" accessibilityLabel={t('more.title')} onPress={() => router.push('/more')} testID="open-more" hitSlop={6} style={{ borderRadius: 26, borderWidth: 2, borderColor: 'rgba(255, 255, 255, 0.85)' }}>
          <Face name={me?.name || me?.email} photo={me?.avatarUrl} size={44} />
        </Pressable>
        <Pressable disabled={!many} onPress={() => router.push('/workspaces')} accessibilityRole={many ? 'button' : undefined} style={{ flex: 1, minWidth: 0 }} testID="workspace-switch">
          <Row gap={5}>
            <Text size="sm" numberOfLines={1} style={{ color: '#FFFFFF', opacity: 0.88, flexShrink: 1 }}>
              {many && workspace ? (workspace.org.kind === 'PERSONAL' ? t('workspaces.personal') : workspace.org.name) : hello}
            </Text>
            {many && <Icon name="chevron-down" size={14} color="#FFFFFF" />}
          </Row>
          <Text weight="bold" numberOfLines={1} style={{ color: '#FFFFFF', fontSize: 24, lineHeight: 34 }}>
            {first}
          </Text>
        </Pressable>
        <GlassButton icon="bell" label={unread.data?.count ? t('notifications.unread', { count: unread.data.count }) : t('notifications.title')} badge={unread.data?.count} onPress={() => router.push('/notifications')} testID="open-notifications" />
      </Row>
    </Hero>
  );

  return (
    <Screen edges={[]} hero={hero} contentStyle={{ marginTop: -LAP, paddingBottom: TAB_ROOM, gap: 22 }} refreshControl={<RefreshControl refreshing={leads.refreshing} onRefresh={reload} tintColor="#FFFFFF" colors={[c.accent]} />}>
      <Rise>
        {cards.loading && !cards.data ? (
          <Ghost height={210} style={{ borderRadius: radius.xl }} />
        ) : mine ? (
          <CardTile
            testID="my-card"
            card={mine}
            height={210}
            onPress={() => router.push(mine.isPublished ? { pathname: '/share', params: { cardId: mine.id } } : `/card/edit/${mine.id}`)}
            corner={
              <View style={{ minWidth: 54, height: 54, borderRadius: 18, paddingHorizontal: mine.isPublished ? 0 : 16, backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center' }}>
                {mine.isPublished ? (
                  <Icon name="qr" size={25} color={c.brand} />
                ) : (
                  <Text weight="semibold" style={{ color: '#10141C' }}>
                    {t('home.finish')}
                  </Text>
                )}
              </View>
            }
          />
        ) : (
          <Press onPress={() => router.push('/cards?new=1')} testID="home-first-card" style={{ minHeight: 210, borderRadius: radius.xl, backgroundColor: c.surface, padding: 22, justifyContent: 'space-between', boxShadow: '0 18px 36px -18px rgba(11, 26, 63, 0.55)' }}>
            <View style={{ width: 54, height: 54, borderRadius: 18, backgroundColor: c.accent, alignItems: 'center', justifyContent: 'center' }}>
              <Icon name="plus" size={26} color="#FFFFFF" />
            </View>
            <View>
              <Text size="xl" weight="bold">
                {t('cards.newFirst')}
              </Text>
              <Text tone="muted">{t('home.makeBody')}</Text>
            </View>
          </Press>
        )}
      </Rise>

      <Rise index={1}>
        <Row gap={6} align="flex-start">
          <RoundAction icon={<Icon name="scan" size={25} color={c.accentText} />} label={t('home.scan')} onPress={() => router.push('/scan')} testID="home-scan" />
          <RoundAction icon={<Icon name="qr" size={24} color={c.accentText} />} label={t('home.code')} onPress={() => router.push('/share')} testID="home-share" />
          <RoundAction icon={<Icon name="nfc" size={24} color={c.accentText} />} label={t('home.chip')} onPress={() => router.push({ pathname: '/share', params: { way: 'nfc' } })} testID="home-chip" />
          <RoundAction icon={<Icon name="user-plus" size={24} color={c.accentText} />} label={t('home.meet')} onPress={() => router.push('/lead/new')} testID="home-meet" />
        </Row>
      </Rise>

      <ConnectionBar savedAt={leads.savedAt} />

      <Rise index={2} style={{ gap: 10 }}>
        <SectionTitle action={<More label={t('home.allLeads')} to="/leads" />}>{t('home.todayTitle')}</SectionTitle>
        {leads.loading && !leads.data ? (
          [0, 1, 2].map((i) => <Ghost key={i} height={76} />)
        ) : people.length ? (
          <>
            {people.slice(0, ROWS).map((l) => (
              <LeadCard key={l.id} lead={l} interest={leads.by.get(l.id)} reach testID="home-lead" />
            ))}
            {people.length > ROWS && <Button label={t('home.moreToday', { count: people.length - ROWS })} kind="secondary" onPress={() => router.push('/leads')} />}
          </>
        ) : (
          <Card>
            <Row gap={14}>
              <View style={{ width: 48, height: 48, borderRadius: 16, backgroundColor: c.successSoft, alignItems: 'center', justifyContent: 'center' }}>
                <Icon name="check" size={24} color={c.success} />
              </View>
              <View style={{ flex: 1 }}>
                <Text weight="semibold">{t('home.calmTitle')}</Text>
                <Text size="sm" tone="muted">
                  {t('home.calmBody')}
                </Text>
              </View>
            </Row>
          </Card>
        )}
      </Rise>

      {due.length > 0 && (
        <Rise index={3} style={{ gap: 10 }}>
          <SectionTitle action={<More label={t('home.allTasks')} to="/tasks" testID="home-all-tasks" />}>{t('home.dueTitle')}</SectionTitle>
          <Card padded={false}>
            {due.slice(0, 5).map((task, i) => (
              <View key={task.id}>
                {i > 0 && <Divider />}
                <TaskRow task={task} onToggle={toggleTask} />
              </View>
            ))}
          </Card>
        </Rise>
      )}

      <GoalsPanel data={goals.data} />

      <Rise index={4} style={{ gap: 10 }}>
        <SectionTitle action={<More label={t('home.details')} to="/stats" />}>{t('home.weekTitle')}</SectionTitle>
        <Row gap={12}>
          <NumberTile icon="eye" label={cap(t('analytics:did.VIEW'))} value={number(views.total)} pct={views.pct} values={views.values} onPress={() => router.push('/stats')} />
          <NumberTile icon="bookmark" label={cap(t('analytics:did.SAVE'))} value={number(saves.total)} pct={saves.pct} values={saves.values} onPress={() => router.push('/stats?metric=SAVE')} />
        </Row>
        {goals.data?.canEdit && !goals.data.goals.length ? <Button label={t('dashboard:goals.set')} icon="plus" kind="secondary" onPress={() => router.push('/crm/goals')} testID="goals-set" /> : null}
      </Rise>
    </Screen>
  );
}

function More({ label, to, testID }: { label: ReactNode; to: Href; testID?: string }) {
  return (
    <Pressable accessibilityRole="link" onPress={() => router.push(to)} hitSlop={12} testID={testID}>
      <Text tone="accent" weight="medium">
        {label}
      </Text>
    </Pressable>
  );
}
