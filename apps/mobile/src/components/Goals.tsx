import { View } from 'react-native';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { number } from '@/lib/format';
import { currentLang } from '@/lib/i18n';
import { useColors } from '@/lib/theme';
import { formatMoney } from '@/web/crm';
import { Face } from './Face';
import { Card, Divider, Row, SectionTitle, Text } from './ui';
import { Quiet } from './studio/parts';

export const GOAL_METRICS = ['LEADS', 'TAPS', 'MEETINGS', 'WON_DEALS', 'WON_VALUE'] as const;
export type GoalMetric = (typeof GOAL_METRICS)[number];
export type GoalPeriod = 'WEEK' | 'MONTH';
export type GoalScope = 'TEAM' | 'EACH' | 'MEMBER';
type Person = { id: string; name: string | null; email: string; avatarUrl: string | null };
export interface Goal {
  id: string;
  metric: GoalMetric;
  period: GoalPeriod;
  scope: GoalScope;
  target: number;
  window: { from: string; to: string };
  elapsed: number;
  value?: number;
  user?: Person | null;
  members?: { user: Person; value: number }[];
}
export type Goals = { goals: Goal[]; canEdit: boolean };

/** Where a number stands against its target and the time gone (apps/web/components/goals/GoalsPanel.tsx). */
export function paceOf(value: number, target: number, elapsed: number): 'done' | 'ahead' | 'behind' {
  if (value >= target) return 'done';
  return value >= Math.floor(target * elapsed * 0.9) ? 'ahead' : 'behind';
}
export const amount = (metric: GoalMetric, n: number) => (metric === 'WON_VALUE' ? formatMoney(n, currentLang()) : number(n));

/** The team's goals for this week and month: how far each has come. Nothing for those with none and who may not set one. */
export function GoalsPanel({ data }: { data: Goals | null }) {
  const { t } = useTranslation('dashboard');
  if (!data || !data.goals.length) return null;
  return (
    <View style={{ gap: 10 }}>
      <SectionTitle action={data.canEdit ? <Quiet label={t('goals.edit')} onPress={() => router.push('/crm/goals')} testID="goals-edit" /> : undefined}>{t('goals.title')}</SectionTitle>
      <Card padded={false}>
        {data.goals.map((g, i) => (
          <View key={g.id}>
            {i > 0 && <Divider />}
            <One goal={g} />
          </View>
        ))}
      </Card>
    </View>
  );
}

function One({ goal: g }: { goal: Goal }) {
  const { t } = useTranslation('dashboard');
  const left = Math.max(0, Math.ceil((new Date(g.window.to).getTime() - Date.now()) / 86_400_000));
  const who = g.scope === 'MEMBER' ? g.user?.name || g.user?.email || '' : t(`goals.scope.${g.scope}`);
  const rows = [...(g.members ?? [])].sort((a, b) => b.value - a.value);
  const value = g.value ?? 0;
  const pace = paceOf(value, g.target, g.elapsed);
  const each = g.scope === 'EACH';
  return (
    <View style={{ padding: 16, gap: 8 }}>
      <Row style={{ justifyContent: 'space-between' }}>
        <View style={{ flex: 1 }}>
          <Text weight="semibold">
            {t(`goals.metric.${g.metric}`)} · {t(`goals.period.${g.period}`)}
          </Text>
          <Text size="sm" tone="muted">
            {who}
          </Text>
        </View>
        {!each && (
          <Text weight="semibold">
            {`\u2066${amount(g.metric, value)} / ${amount(g.metric, g.target)}\u2069`}
          </Text>
        )}
      </Row>
      {each ? (
        <>
          <Text size="sm" tone="muted">
            {t('goals.eachDone', { done: rows.filter((r) => r.value >= g.target).length, count: rows.length, target: amount(g.metric, g.target) })}
          </Text>
          {rows.slice(0, 6).map((r) => (
            <Row key={r.user.id} gap={10}>
              <Face name={r.user.name || r.user.email} photo={r.user.avatarUrl} size={26} />
              <View style={{ flex: 1 }}>
                <Bar value={r.value} target={g.target} elapsed={g.elapsed} />
              </View>
              <Text size="sm">{amount(g.metric, r.value)}</Text>
            </Row>
          ))}
        </>
      ) : (
        <>
          <Bar value={value} target={g.target} elapsed={g.elapsed} />
          <Text size="sm" tone={pace === 'behind' ? 'warning' : pace === 'done' ? 'success' : 'muted'}>
            {pace === 'done' ? t('goals.reached') : t(pace === 'ahead' ? 'goals.onPace' : 'goals.behind', { togo: amount(g.metric, g.target - value), count: left })}
          </Text>
        </>
      )}
    </View>
  );
}

/** Filled to the value, with a tick where it should be by now. */
function Bar({ value, target, elapsed }: { value: number; target: number; elapsed: number }) {
  const c = useColors();
  const pace = paceOf(value, target, elapsed);
  return (
    <View style={{ height: 9, borderRadius: 5, backgroundColor: c.canvas }}>
      <View style={{ width: `${Math.min(100, (value / target) * 100)}%`, height: '100%', borderRadius: 5, backgroundColor: pace === 'done' ? c.success : pace === 'behind' ? c.warning : c.accent }} />
      {value < target && <View style={{ position: 'absolute', top: -3, bottom: -3, width: 2, borderRadius: 1, backgroundColor: c.ink, opacity: 0.45, start: `${Math.min(99, elapsed * 100)}%` }} />}
    </View>
  );
}
