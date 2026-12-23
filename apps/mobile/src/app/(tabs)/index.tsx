import { useCallback, useMemo, useRef, useState } from 'react';
import { Pressable, RefreshControl, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { CardTile } from '@/components/CardTile';
import { ConnectionBar } from '@/components/ConnectionBar';
import { LeadRow, RowLine } from '@/components/LeadRow';
import { setDone, TaskRow } from '@/components/Tasks';
import { TopBar } from '@/components/TopBar';
import { Button, Card, Divider, Icon, Loading, Row, Screen, SectionTitle, Text } from '@/components/ui';
import type { FullCard } from '@/lib/card-editor';
import { returnedAt, waitingHours, type Lead, type Task } from '@/lib/crm';
import { number, relative } from '@/lib/format';
import { useSession } from '@/lib/session';
import { radius, useColors } from '@/lib/theme';
import { useApi } from '@/lib/use-api';

const DAY = 86_400_000;
/** As many as are read at a glance; the rest are a tap away. */
const ROWS = 4;
/** Whole UTC days, the last two weeks: the same range as the website's home. */
function twoWeeks() {
  const from = new Date();
  from.setUTCHours(0, 0, 0, 0);
  from.setUTCDate(from.getUTCDate() - 13);
  return `?from=${encodeURIComponent(from.toISOString())}`;
}

/** The person's own card and how it does, then what needs them today. */
export default function Home() {
  const { t } = useTranslation();
  const c = useColors();
  const { me } = useSession();
  const [range] = useState(twoWeeks);
  const cards = useApi<FullCard[]>('/cards');
  const numbers = useApi<{ totals: Record<string, number> }>(`/analytics/overview${range}`);
  const leads = useApi<Lead[]>('/leads');
  const tasks = useApi<Task[]>('/tasks');

  // Back from a card, a lead or a task: read again what may have changed there.
  const reload = () => {
    void cards.reload();
    void numbers.reload();
    void leads.reload();
    void tasks.reload();
  };
  const reloadRef = useRef(reload);
  reloadRef.current = reload;
  const seen = useRef(false);
  useFocusEffect(
    useCallback(() => {
      if (seen.current) reloadRef.current();
      seen.current = true;
    }, []),
  );

  const now = Date.now();
  const view = useMemo(() => {
    const list = leads.data ?? [];
    const endOfDay = new Date();
    endOfDay.setHours(23, 59, 59, 999);
    const waiting = list.filter((l) => {
      const h = waitingHours(l, now);
      return h !== null && h <= 14 * 24;
    });
    return {
      waiting,
      back: list.filter((l) => returnedAt(l, now) && !waiting.includes(l)),
      // Ticked off just now stays in sight, struck through, until the next visit.
      due: (tasks.data ?? []).filter((x) => x.dueDate && new Date(x.dueDate).getTime() <= endOfDay.getTime() && (!x.completed || now - new Date(x.completedAt ?? 0).getTime() < DAY / 24)),
    };
  }, [leads.data, tasks.data, now]);

  async function toggleTask(task: Task) {
    const completed = !task.completed;
    tasks.setData((list) => list?.map((x) => (x.id === task.id ? { ...x, completed, completedAt: completed ? new Date().toISOString() : null } : x)) ?? null);
    await setDone(task, completed).catch(() => tasks.setData((list) => list?.map((x) => (x.id === task.id ? task : x)) ?? null));
  }

  const mine = cards.data?.find((x) => x.ownerId === me?.id) ?? cards.data?.[0];
  const totals = numbers.data?.totals;
  const calm = !view.waiting.length && !view.back.length && !view.due.length;

  return (
    <Screen refreshControl={<RefreshControl refreshing={leads.refreshing} onRefresh={reload} tintColor={c.accent} />}>
      <TopBar />
      <ConnectionBar savedAt={leads.savedAt} />

      {cards.loading && !cards.data ? (
        <View style={{ height: 268, borderRadius: radius.xl, backgroundColor: c.surface }} />
      ) : mine ? (
        <CardTile
          testID="my-card"
          card={mine}
          height={268}
          onPress={() => router.push(`/card/${mine.id}`)}
          footer={
            <Row gap={20}>
              {mine.isPublished ? (
                <>
                  <Number value={totals ? number(totals.VIEW ?? 0) : '…'} label={t('home.opened')} />
                  <Number value={totals ? number(totals.SAVE ?? 0) : '…'} label={t('home.saved')} />
                </>
              ) : (
                <Text weight="medium" style={{ color: '#fff', flex: 1 }}>
                  {t('home.draft')}
                </Text>
              )}
              {mine.isPublished && <View style={{ flex: 1 }} />}
              <Pressable
                accessibilityRole="button"
                onPress={() => (mine.isPublished ? router.push('/add') : router.push(`/card/edit/${mine.id}`))}
                style={({ pressed }) => ({ minHeight: 48, paddingHorizontal: 22, borderRadius: radius.md, backgroundColor: '#fff', justifyContent: 'center', opacity: pressed ? 0.8 : 1 })}
                testID="home-share"
              >
                <Text weight="semibold" style={{ color: '#14171C' }}>
                  {t(mine.isPublished ? 'home.share' : 'home.finish')}
                </Text>
              </Pressable>
            </Row>
          }
        />
      ) : (
        <Pressable accessibilityRole="button" onPress={() => router.push('/cards?new=1')} style={{ height: 200, borderRadius: radius.xl, backgroundColor: c.accent, padding: 22, justifyContent: 'space-between' }}>
          <Icon name="plus" size={28} color="#fff" />
          <View>
            <Text size="xl" weight="semibold" tone="onAccent">
              {t('cards.newFirst')}
            </Text>
            <Text tone="onAccent" style={{ opacity: 0.9 }}>
              {t('home.makeBody')}
            </Text>
          </View>
        </Pressable>
      )}

      <Row gap={10}>
        <Button label={t('home.meet')} icon="user-plus" kind="secondary" onPress={() => router.push({ pathname: '/add', params: { mode: 'number' } })} style={{ flex: 1 }} testID="home-meet" />
        <Button label={t('home.chip')} icon="nfc" kind="secondary" onPress={() => router.push(mine ? { pathname: '/chip', params: { cardId: mine.id } } : '/chip')} style={{ flex: 1 }} />
      </Row>

      {leads.loading && !leads.data ? (
        <Loading />
      ) : (
        <>
          {view.waiting.length > 0 && (
            <View>
              <SectionTitle action={<More label={t('home.allLeads')} onPress={() => router.push('/leads')} />}>{t('home.waitingTitle', { count: view.waiting.length })}</SectionTitle>
              {view.waiting.slice(0, ROWS).map((l, i) => (
                <View key={l.id}>
                  {i > 0 && <RowLine />}
                  <LeadRow lead={l} testID="home-waiting-lead" onReached={() => void leads.reload()} />
                </View>
              ))}
            </View>
          )}

          {view.back.length > 0 && (
            <View style={{ gap: 10 }}>
              <SectionTitle>{t('home.backTitle')}</SectionTitle>
              <Card padded={false}>
                {view.back.slice(0, 3).map((l, i) => (
                  <View key={l.id}>
                    {i > 0 && <Divider />}
                    <Pressable accessibilityRole="button" onPress={() => router.push(`/lead/${l.id}`)} style={{ paddingHorizontal: 18, paddingVertical: 13 }}>
                      <Text weight="medium" numberOfLines={1}>
                        {l.name || l.email || t('leads.unknown')}
                      </Text>
                      <Text size="sm" tone="muted">
                        {t('home.backOn', { when: relative(returnedAt(l)!) })}
                      </Text>
                    </Pressable>
                  </View>
                ))}
              </Card>
            </View>
          )}

          {view.due.length > 0 && (
            <View style={{ gap: 10 }}>
              <SectionTitle action={<More label={t('home.allTasks')} onPress={() => router.push('/tasks')} testID="home-all-tasks" />}>{t('home.dueTitle')}</SectionTitle>
              <Card padded={false}>
                {view.due.slice(0, 5).map((task, i) => (
                  <View key={task.id}>
                    {i > 0 && <Divider />}
                    <TaskRow task={task} onToggle={toggleTask} />
                  </View>
                ))}
              </Card>
            </View>
          )}

          {calm && (
            <Card style={{ gap: 4 }}>
              <Text size="lg" weight="semibold">
                {t('home.calmTitle')}
              </Text>
              <Text tone="muted">{t('home.calmBody')}</Text>
              <Row gap={10} style={{ marginTop: 12 }}>
                <Button label={t('home.allTasks')} kind="secondary" small onPress={() => router.push('/tasks')} testID="home-all-tasks" />
                <Button label={t('home.allLeads')} kind="secondary" small onPress={() => router.push('/leads')} />
              </Row>
            </Card>
          )}
        </>
      )}
    </Screen>
  );
}

function Number({ value, label }: { value: string; label: string }) {
  return (
    <View>
      <Text size="xl" weight="semibold" style={{ color: '#fff', lineHeight: 30 }}>
        {value}
      </Text>
      <Text size="sm" style={{ color: 'rgba(255,255,255,0.86)' }}>
        {label}
      </Text>
    </View>
  );
}

function More({ label, onPress, testID }: { label: string; onPress: () => void; testID?: string }) {
  return (
    <Pressable accessibilityRole="link" onPress={onPress} hitSlop={12} testID={testID}>
      <Text tone="accent">{label}</Text>
    </Pressable>
  );
}
