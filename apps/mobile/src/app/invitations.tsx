import { useState } from 'react';
import { Stack } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Avatar, Button, Card, Empty, Ghost, Notice, Row, Screen, Text } from '@/components/ui';
import { View } from 'react-native';
import { api } from '@/lib/api';
import { relative } from '@/lib/format';
import { useSession } from '@/lib/session';
import { useApi } from '@/lib/use-api';

interface Invite {
  org: { id: string; name: string };
  role: string;
  invitedAt: string;
}

/** Workspaces that asked this person to join. Nothing changes until they answer. */
export default function Invitations() {
  const { t } = useTranslation('nav');
  const { refresh, switchTo } = useSession();
  const { data, setData, error, loading } = useApi<Invite[]>('/invitations');
  const [busy, setBusy] = useState<string | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  async function answer(i: Invite, yes: boolean) {
    setBusy(i.org.id + yes);
    setFailed(null);
    try {
      await api(`/invitations/${i.org.id}/${yes ? 'accept' : 'decline'}`, { method: 'POST' });
      setData((list) => list?.filter((x) => x.org.id !== i.org.id) ?? null);
      if (yes) {
        await refresh();
        await switchTo(i.org.id);
      }
    } catch (e) {
      setFailed((e as Error).message);
    } finally {
      setBusy(null);
    }
  }
  return (
    <Screen edges={[]}>
      <Stack.Screen options={{ title: t('invitations.title') }} />
      {failed || (error && !data) ? <Notice tone="danger">{failed ?? error}</Notice> : null}
      {loading && !data ? <Ghost height={150} /> : null}
      {data && !data.length ? <Empty icon="people" title={t('invitations.emptyTitle')} body={t('invitations.emptyBody')} /> : null}
      {(data ?? []).map((i) => (
        <Card tile key={i.org.id} style={{ gap: 14 }}>
          <Row gap={13}>
            <Avatar name={i.org.name} size={48} />
            <View style={{ flex: 1 }}>
              <Text weight="semibold">{i.org.name}</Text>
              <Text size="sm" tone="muted">
                {[t('invitations.as', { role: t(`teams:roles.${i.role}.name`, { defaultValue: i.role }) }), relative(i.invitedAt)].join(' · ')}
              </Text>
            </View>
          </Row>
          <Row gap={10}>
            <Button label={t('invitations.accept')} busy={busy === i.org.id + true} disabled={!!busy} onPress={() => void answer(i, true)} style={{ flex: 1 }} testID="invite-accept" />
            <Button label={t('invitations.decline')} kind="secondary" busy={busy === i.org.id + false} disabled={!!busy} onPress={() => void answer(i, false)} style={{ flex: 1 }} testID="invite-decline" />
          </Row>
        </Card>
      ))}
    </Screen>
  );
}
