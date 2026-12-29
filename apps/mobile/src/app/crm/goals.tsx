import { useState } from 'react';
import { KeyboardAvoidingView, Platform, View } from 'react-native';
import { Stack } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { amount, GOAL_METRICS, type GoalMetric, type GoalPeriod, type Goals, type GoalScope } from '@/components/Goals';
import { Choice, Quiet } from '@/components/studio/parts';
import { Button, Card, Divider, Empty, Field, LoadingPage, Notice, Row, Screen, SectionTitle, Text } from '@/components/ui';
import { api } from '@/lib/api';
import { useSession } from '@/lib/session';
import { useApi } from '@/lib/use-api';

export interface Member {
  id: string;
  role: string;
  status: string;
  user: { id: string; name: string | null; email: string; avatarUrl: string | null };
}

/** Setting the team's goals: one for all, the same for each, or for one person. */
export default function GoalsScreen() {
  const { t } = useTranslation('dashboard');
  const goals = useApi<Goals>('/goals');
  const may = !!goals.data?.canEdit;
  const { workspace } = useSession();
  // Someone on their own has a goal, not a team's.
  const alone = workspace?.org.kind === 'PERSONAL';
  const members = useApi<Member[]>(may && !alone ? '/orgs/members' : null);
  const [metric, setMetric] = useState<GoalMetric>('LEADS');
  const [period, setPeriod] = useState<GoalPeriod>('WEEK');
  const [scope, setScope] = useState<GoalScope>('TEAM');
  const [userId, setUserId] = useState('');
  const [target, setTarget] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const run = async (work: () => Promise<unknown>) => {
    setBusy(true);
    setError(null);
    try {
      await work();
      await goals.refresh();
      setTarget('');
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const n = Number(target.replace(/[,\s]/g, ''));
  const ok = Number.isInteger(n) && n > 0 && (scope !== 'MEMBER' || !!userId);
  if (goals.loading && !goals.data) return <LoadingPage />;
  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
      <Screen edges={[]}>
        <Stack.Screen options={{ title: t(alone ? 'translation:more.rows.goals.title' : 'goals.editTitle') }} />
        <Text tone="muted">{t('goals.editSubtitle')}</Text>
        {error ? <Notice tone="danger">{error}</Notice> : null}
        {goals.data?.goals.length ? (
          <Card padded={false}>
            {goals.data.goals.map((g, i) => (
              <View key={g.id}>
                {i > 0 && <Divider />}
                <Row gap={12} style={{ padding: 16 }}>
                  <View style={{ flex: 1 }}>
                    <Text weight="medium">
                      {t(`goals.metric.${g.metric}`)} · {amount(g.metric, g.target)}
                    </Text>
                    <Text size="sm" tone="muted">
                      {t(`goals.period.${g.period}`)} · {g.scope === 'MEMBER' ? g.user?.name || g.user?.email : t(`goals.scope.${g.scope}`)}
                    </Text>
                  </View>
                  {may ? <Quiet label={t('goals.remove')} tone="danger" disabled={busy} onPress={() => void run(() => api(`/goals/${g.id}`, { method: 'DELETE' }))} /> : null}
                </Row>
              </View>
            ))}
          </Card>
        ) : null}
        {!may && !goals.data?.goals.length ? <Empty icon="bars-up" title={t('translation:more.goalsNone')} /> : null}
        {may ? <><SectionTitle>{t('goals.add')}</SectionTitle>
        <Card style={{ gap: 14 }}>
          <Choice label={t('goals.fields.metric')} value={metric} onChange={setMetric} options={GOAL_METRICS.map((m) => ({ value: m, label: t(`goals.metric.${m}`) }))} />
          <Choice label={t('goals.fields.period')} value={period} onChange={setPeriod} options={(['WEEK', 'MONTH'] as const).map((p) => ({ value: p, label: t(`goals.periodLong.${p}`) }))} />
          {alone ? null : <Choice label={t('goals.fields.scope')} value={scope} onChange={setScope} options={(['TEAM', 'EACH', 'MEMBER'] as const).map((s) => ({ value: s, label: t(`goals.scopeLong.${s}`) }))} />}
          {scope === 'MEMBER' && <Choice label={t('goals.fields.member')} value={userId} onChange={setUserId} options={[{ value: '', label: '—' }, ...(members.data ?? []).filter((m) => m.status === 'ACTIVE').map((m) => ({ value: m.user.id, label: m.user.name || m.user.email }))]} />}
          <Field label={t(metric === 'WON_VALUE' ? 'goals.fields.targetMoney' : 'goals.fields.target')} value={target} onChangeText={setTarget} keyboardType="number-pad" hint={t(`goals.counts.${metric}`)} testID="goal-target" />
          <Button label={t('goals.save')} busy={busy} disabled={!ok} onPress={() => void run(() => api('/goals', { method: 'PUT', json: { metric, period, scope, ...(scope === 'MEMBER' ? { userId } : {}), target: n } }))} testID="goal-save" />
        </Card></> : null}
      </Screen>
    </KeyboardAvoidingView>
  );
}
