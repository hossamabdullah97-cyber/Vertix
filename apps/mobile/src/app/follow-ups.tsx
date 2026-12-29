import { useMemo, useState } from 'react';
import { RefreshControl, View } from 'react-native';
import { router, Stack } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { ConnectionBar } from '@/components/ConnectionBar';
import { Face } from '@/components/Face';
import { DueCard, Steps, useFollowUpActions, useWhen } from '@/components/lead/FollowUp';
import { PlanEditor } from '@/components/lead/PlanEditor';
import { Mark } from '@/components/Setting';
import { Button, Card, Empty, Ghost, ListItem, Notice, Row, Screen, SectionTitle } from '@/components/ui';
import { byTurn, type FollowUp } from '@/lib/follow-ups';
import { useReturn } from '@/lib/leads';
import { isManager, useSession } from '@/lib/session';
import { useColors } from '@/lib/theme';
import { useApi } from '@/lib/use-api';

/** Who to write to now, each with their message ready, and whose turn comes next. */
export default function FollowUps() {
  const { t } = useTranslation();
  const c = useColors();
  const { workspace } = useSession();
  const { data, setData, error, loading, refreshing, reload, refresh, savedAt } = useApi<FollowUp[]>('/follow-ups');
  const [planning, setPlanning] = useState(false);
  const [kept, setKept] = useState(false);
  const when = useWhen();
  useReturn(refresh);
  const { busy, send, stop } = useFollowUpActions((leadId, next) => {
    if (next === 'kept') setKept(true);
    setData((list) => list?.flatMap((f) => (f.leadId !== leadId ? [f] : next && next !== 'kept' && next.status === 'ON' ? [next] : [])) ?? null);
  });
  const { due, later } = useMemo(() => byTurn(data ?? []), [data]);
  const may = !!workspace && isManager(workspace.role);
  return (
    <Screen edges={[]} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={reload} tintColor={c.accent} colors={[c.accent]} />}>
      <Stack.Screen options={{ title: t('followUps.title') }} />
      <ConnectionBar savedAt={savedAt} />
      {kept ? <Notice>{t('offline.kept')}</Notice> : null}
      {error && !data ? <Notice tone="danger">{error}</Notice> : null}
      {loading && !data ? (
        <>
          <Ghost height={190} />
          <Ghost height={190} />
        </>
      ) : null}
      {data && !due.length && !later.length ? (
        <Card>
          <Empty icon="send" title={t('followUps.empty')} body={t('followUps.emptyBody')} action={<Row style={{ marginTop: 8 }}><Button label={t('followUps.meet')} icon="scan" onPress={() => router.push('/scan')} /></Row>} />
        </Card>
      ) : null}
      {due.length ? (
        <View style={{ gap: 11 }}>
          <SectionTitle>{t('followUps.due')}</SectionTitle>
          {due.map((f) => (
            <DueCard key={f.leadId} item={f} busy={busy === f.leadId} onSend={() => void send(f)} onReplied={() => void stop(f, 'replied')} />
          ))}
        </View>
      ) : null}
      {later.length ? (
        <View style={{ gap: 11 }}>
          <SectionTitle>{t('followUps.later')}</SectionTitle>
          <Card padded={false}>
            {later.map((f) => {
              const name = f.name || f.phone || f.email || t('leads.unknown');
              return <ListItem key={f.leadId} testID="follow-later" title={name} subtitle={when(f.nextAt!)} leading={<Face name={name} photo={f.photoUrl} size={44} />} trailing={<Row style={{ width: 22 * f.total }}><Steps step={f.step} total={f.total} /></Row>} onPress={() => router.push(`/lead/${f.leadId}`)} />;
            })}
          </Card>
        </View>
      ) : null}
      {may ? (
        <Card padded={false}>
          <ListItem title={t('followUps.plan.title')} subtitle={t('followUps.plan.row')} leading={<Mark icon="edit" />} onPress={() => setPlanning(true)} testID="follow-plan" />
        </Card>
      ) : null}
      <PlanEditor open={planning} onClose={() => setPlanning(false)} />
    </Screen>
  );
}
