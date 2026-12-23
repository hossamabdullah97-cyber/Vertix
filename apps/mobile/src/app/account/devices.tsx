import { useState } from 'react';
import { RefreshControl, View } from 'react-native';
import { Stack } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Mark } from '@/components/Setting';
import { Quiet } from '@/components/studio/parts';
import { toast } from '@/components/Toast';
import { Badge, Button, Card, Divider, Ghost, Notice, Row, Screen, Text } from '@/components/ui';
import { api } from '@/lib/api';
import { ltr } from '@/lib/card-editor';
import { date, relative } from '@/lib/format';
import { sure } from '@/lib/say';
import { useSession } from '@/lib/session';
import { useColors } from '@/lib/theme';
import { useApi } from '@/lib/use-api';
import { describeDevice } from '@/web/device';

interface Device {
  id: string;
  userAgent: string | null;
  ip: string | null;
  createdAt: string;
  lastSeenAt: string;
  current: boolean;
}

/** Every phone and browser signed in to the account, and signing any of them out. */
export default function Devices() {
  const { t } = useTranslation('settings');
  const c = useColors();
  const { signOut } = useSession();
  const { data, setData, error, refreshing, reload } = useApi<Device[]>('/auth/sessions');
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  const name = (d: Device) => {
    const { browser, os } = describeDevice(d.userAgent);
    return browser && os ? t('devices.on', { browser, os }) : browser ?? os ?? t('devices.unknown');
  };
  const run = async (work: () => Promise<unknown>) => {
    setBusy(true);
    setFailed(null);
    await work().catch((e: Error) => setFailed(e.message));
    setBusy(false);
  };
  const out = async (d: Device) => {
    if (!(await sure(t('devices.signOutNamed', { device: name(d) }), t('devices.signOut')))) return;
    if (d.current) return signOut();
    await run(async () => {
      await api(`/auth/sessions/${encodeURIComponent(d.id)}`, { method: 'DELETE' });
      setData((list) => list?.filter((x) => x.id !== d.id) ?? null);
      toast(t('devices.signedOutOne', { device: name(d) }));
    });
  };
  const others = data?.filter((d) => !d.current).length ?? 0;
  return (
    <Screen edges={[]} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={reload} tintColor={c.accent} colors={[c.accent]} />}>
      <Stack.Screen options={{ title: t('translation:account.devices') }} />
      <Text tone="muted">{t('devices.body')}</Text>
      {failed || (error && !data) ? <Notice tone="danger">{failed ?? error}</Notice> : null}
      {!data && !error ? <Ghost height={180} /> : null}
      {data ? (
        <Card padded={false}>
          {data.map((d, i) => (
            <View key={d.id}>
              {i > 0 && <Divider />}
              <Row gap={13} align="flex-start" style={{ padding: 16 }}>
                <Mark icon={describeDevice(d.userAgent).kind === 'desktop' ? 'monitor' : 'phone'} />
                <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                  <Row gap={8} style={{ flexWrap: 'wrap' }}>
                    <Text weight="medium">{name(d)}</Text>
                    {d.current && <Badge label={t('devices.thisDevice')} tone="success" />}
                  </Row>
                  <Text size="sm" tone="muted">
                    {[d.current || Date.now() - new Date(d.lastSeenAt).getTime() < 600_000 ? t('devices.activeNow') : t('devices.lastActive', { when: relative(d.lastSeenAt) }), d.ip && ltr(d.ip)].filter(Boolean).join(' · ')}
                  </Text>
                  <Text size="sm" tone="muted">
                    {t('devices.since', { date: date(d.createdAt) })}
                  </Text>
                  <Quiet label={t('devices.signOut')} tone="danger" disabled={busy} onPress={() => void out(d)} />
                </View>
              </Row>
            </View>
          ))}
        </Card>
      ) : null}
      {others > 0 && (
        <Button
          label={t('devices.signOutOthers')}
          kind="secondary"
          icon="logout"
          busy={busy}
          onPress={() =>
            void sure(t('devices.signOutOthers'), t('devices.confirm'), t('devices.confirmOthers', { count: others })).then(
              (yes) =>
                void (
                  yes &&
                  run(async () => {
                    const { count } = await api<{ count: number }>('/auth/sessions/revoke-others', { method: 'POST' });
                    setData((list) => list?.filter((x) => x.current) ?? null);
                    toast(t('devices.signedOutOthers', { count }));
                  })
                ),
            )
          }
          testID="devices-others"
        />
      )}
    </Screen>
  );
}
