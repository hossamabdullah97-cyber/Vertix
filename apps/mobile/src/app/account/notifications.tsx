import { useEffect, useState } from 'react';
import { KeyboardAvoidingView, Linking, Platform, View } from 'react-native';
import { Stack } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Hint, Setting } from '@/components/Setting';
import { Quiet } from '@/components/studio/parts';
import { toast } from '@/components/Toast';
import { Button, Card, Divider, Field, Notice, Row, Screen, SectionTitle, Text, ToggleRow } from '@/components/ui';
import { api, ApiError } from '@/lib/api';
import { currentLang } from '@/lib/i18n';
import { enablePush, pushState, type PushState } from '@/lib/push';
import { isManager, useSession } from '@/lib/session';
import { useApi } from '@/lib/use-api';
import { PREFS, prefDefault, type Pref } from '@/web/notifications';

interface Alerts {
  email: boolean;
  whatsapp: boolean;
  phone: string | null;
  address: string | null;
  whatsappReady: boolean;
  weeklyReport: boolean | null;
  tips: boolean;
}

/** Which notifications come, and where: here, on this phone, by email and on WhatsApp. */
export default function NotificationSettings() {
  const { t } = useTranslation('notifications');
  const { workspace } = useSession();
  const prefs = useApi<{ category: string; inApp: boolean }[]>('/notifications/preferences');
  const alerts = useApi<Alerts>('/notifications/lead-alerts');
  const [push, setPush] = useState<PushState>('unavailable');
  const [phone, setPhone] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [said, setSaid] = useState<{ ok: boolean; text: string } | null>(null);
  useEffect(() => void pushState().then(setPush), []);

  const on = (category: Pref) => prefs.data?.find((p) => p.category === category)?.inApp ?? prefDefault(category);
  function flip(category: string, inApp: boolean) {
    const before = prefs.data;
    prefs.setData((list) => [...(list ?? []).filter((p) => p.category !== category), { category, inApp }]);
    void api('/notifications/preferences', { method: 'PATCH', json: { category, inApp } }).catch(() => prefs.setData(before));
  }

  const a = alerts.data;
  async function save(change: Partial<Pick<Alerts, 'email' | 'whatsapp' | 'phone' | 'weeklyReport' | 'tips'>>) {
    if (!a) return;
    alerts.setData({ ...a, ...change });
    setSaid(null);
    try {
      alerts.setData(await api<Alerts>('/notifications/lead-alerts', { method: 'PATCH', json: { ...change, lang: currentLang() } }));
      setPhone(null);
    } catch {
      alerts.setData(a);
      setSaid({ ok: false, text: t('alerts.saveFailed') });
    }
  }
  async function send(key: string, path: string, json: unknown, done: string) {
    setBusy(key);
    setSaid(null);
    try {
      await api(path, { method: 'POST', json });
      setSaid({ ok: true, text: done });
    } catch (e) {
      setSaid({ ok: false, text: t(e instanceof ApiError && e.status === 429 ? 'alerts.tooMany' : 'alerts.testFailed') });
    } finally {
      setBusy(null);
    }
  }
  const address = a?.address ?? '';
  const weekly = a ? a.weeklyReport ?? (workspace?.role === 'OWNER' || workspace?.role === 'ADMIN') : false;
  const typed = phone ?? (a?.phone ? `+${a.phone}` : '');

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
      <Screen edges={[]}>
        <Stack.Screen options={{ title: t('settings') }} />
        {push !== 'unavailable' && (
          <Card padded={false}>
            <Setting
              icon="phone"
              title={t('push.label')}
              now={t(`translation:more.push.${push}`)}
              trailing={
                push === 'on' ? (
                  <Quiet label={t('push.test')} onPress={() => void send('push', '/notifications/push/test', {}, t('push.testSent'))} />
                ) : (
                  <Quiet label={t(push === 'denied' ? 'translation:more.push.openSettings' : 'translation:more.push.turnOn')} onPress={() => void (push === 'denied' ? Linking.openSettings() : enablePush(true).then(setPush, () => undefined))} />
                )
              }
            />
          </Card>
        )}
        <Card padded={false}>
          {PREFS.map((k, i) => (
            <View key={k}>
              {i > 0 && <Divider />}
              <ToggleRow title={t(`categories.${k}`)} hint={t(`prefs.${k}`)} value={on(k)} onChange={(v) => flip(k, v)} disabled={!prefs.data} testID={`pref-${k}`} />
            </View>
          ))}
        </Card>
        <Hint>{t('prefs.intro')}</Hint>

        <SectionTitle>{t('alerts.title')}</SectionTitle>
        <Text tone="muted" style={{ marginTop: -8 }}>
          {t('alerts.intro')}
        </Text>
        {said ? <Notice tone={said.ok ? 'success' : 'danger'}>{said.text}</Notice> : null}
        <Card padded={false}>
          <ToggleRow title={t('alerts.email')} hint={address} value={!!a?.email} onChange={(v) => void save({ email: v })} disabled={!a} testID="alert-email" />
          {a?.email ? (
            <Row style={{ paddingHorizontal: 18, paddingBottom: 12 }}>
              <Quiet label={t('alerts.testEmail')} disabled={busy === 'email'} onPress={() => void send('email', '/notifications/lead-alerts/test', { channel: 'email', lang: currentLang() }, t('alerts.testEmailSent', { address }))} />
            </Row>
          ) : null}
          {isManager(workspace?.role) && (
            <>
              <Divider />
              <ToggleRow title={t('alerts.weekly')} hint={t('alerts.weeklyHint')} value={weekly} onChange={(v) => void save({ weeklyReport: v })} disabled={!a} />
              <Row style={{ paddingHorizontal: 18, paddingBottom: 12 }}>
                <Quiet label={t('alerts.weeklyNow')} disabled={busy === 'report'} onPress={() => void send('report', '/reports/weekly/preview', {}, t('alerts.reportSent', { address }))} />
              </Row>
            </>
          )}
          <Divider />
          <ToggleRow title={t('alerts.tips')} hint={t('alerts.tipsHint')} value={a?.tips ?? true} onChange={(v) => void save({ tips: v })} disabled={!a} />
          <Divider />
          <ToggleRow title={t('alerts.whatsapp')} hint={t(a && !a.whatsappReady ? 'alerts.notReady' : 'alerts.whatsappHint')} value={!!a?.whatsapp} onChange={(v) => void save({ whatsapp: v })} disabled={!a || !a.whatsappReady || (!a.phone && !a.whatsapp)} />
          {a?.whatsappReady ? (
            <View style={{ paddingHorizontal: 18, paddingBottom: 18, gap: 10 }}>
              <Field label={t('alerts.number')} value={typed} onChangeText={setPhone} keyboardType="phone-pad" placeholder="+20 100 123 4567" style={{ textAlign: 'left' }} />
              {phone !== null ? <Button label={t('alerts.save')} small onPress={() => void save({ phone: phone.trim() || null }).then(() => toast(t('alerts.saved')))} /> : a.phone ? <Quiet label={t('alerts.test')} onPress={() => void send('wa', '/notifications/lead-alerts/test', { channel: 'whatsapp', lang: currentLang() }, t('alerts.testSent'))} /> : null}
            </View>
          ) : null}
        </Card>
      </Screen>
    </KeyboardAvoidingView>
  );
}
