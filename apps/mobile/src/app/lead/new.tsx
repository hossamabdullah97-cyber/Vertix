import { useState } from 'react';
import { KeyboardAvoidingView, Platform, View } from 'react-native';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { ConnectionBar } from '@/components/ConnectionBar';
import { Press } from '@/components/motion';
import { Button, Card, Field, Forward, Icon, Notice, Row, Screen, Text } from '@/components/ui';
import { buzz } from '@/lib/haptic';
import { useConnection, write } from '@/lib/outbox';
import { radius, useColors } from '@/lib/theme';

const EMPTY = { name: '', phone: '', email: '', company: '', title: '', note: '' };

/** Someone met just now, typed in; their paper card is read instead when they have one. */
export default function NewLead() {
  const { t } = useTranslation();
  const c = useColors();
  const [form, setForm] = useState(EMPTY);
  const [more, setMore] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  /** The last one was kept on the phone, to be sent once there is a connection. */
  const [kept, setKept] = useState(false);
  const { pending } = useConnection();
  const set = (k: keyof typeof EMPTY) => (v: string) => setForm((f) => ({ ...f, [k]: v }));
  const enough = !!(form.name.trim() || form.phone.trim() || form.email.trim());

  async function save() {
    if (!enough) return;
    setBusy(true);
    setError(null);
    setKept(false);
    try {
      const body: Record<string, string> = { source: 'in_person' };
      for (const [k, v] of Object.entries(form)) if (v.trim()) body[k] = v.trim();
      const res = await write<{ id: string }>('/leads', { method: 'POST', json: body });
      buzz('done');
      setForm(EMPTY);
      // No connection: ready for the next person, this one goes out later.
      if (res.queued) setKept(true);
      else router.replace(`/lead/${res.data.id}`);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
      <Screen edges={[]}>
        <Press onPress={() => router.replace('/scan')} testID="new-scan" style={{ backgroundColor: c.accent, borderRadius: radius.lg, padding: 16 }}>
          <Row gap={14}>
            <View style={{ width: 48, height: 48, borderRadius: 16, backgroundColor: 'rgba(255, 255, 255, 0.18)', alignItems: 'center', justifyContent: 'center' }}>
              <Icon name="scan" size={25} color="#FFFFFF" />
            </View>
            <View style={{ flex: 1 }}>
              <Text weight="semibold" tone="onAccent">
                {t('add.scanTitle')}
              </Text>
              <Text size="sm" tone="onAccent" style={{ opacity: 0.92 }}>
                {t('add.scanBody')}
              </Text>
            </View>
            <Forward color="#FFFFFF" />
          </Row>
        </Press>
        <ConnectionBar />
        {kept ? <Notice tone="success">{pending ? t('offline.leadKept') : t('offline.leadSent')}</Notice> : null}
        {error ? <Notice tone="danger">{error}</Notice> : null}
        <Card style={{ gap: 14 }}>
          <Field label={t('add.name')} value={form.name} onChangeText={set('name')} autoComplete="name" testID="add-name" />
          <Field label={t('add.phone')} value={form.phone} onChangeText={set('phone')} keyboardType="phone-pad" autoComplete="tel" testID="add-phone" />
          <Field label={t('add.note')} value={form.note} onChangeText={set('note')} multiline style={{ minHeight: 76, textAlignVertical: 'top', paddingTop: 14 }} placeholder={t('add.noteHint')} testID="add-note" />
          {more ? (
            <>
          <Field label={t('add.company')} value={form.company} onChangeText={set('company')} testID="add-company" />
          <Field label={t('add.jobTitle')} value={form.title} onChangeText={set('title')} />
          <Field label={t('add.email')} value={form.email} onChangeText={set('email')} keyboardType="email-address" autoCapitalize="none" autoComplete="email" testID="add-email" />
            </>
          ) : (
            <Button label={t('add.more')} icon="plus" kind="ghost" small onPress={() => setMore(true)} testID="add-more" style={{ marginVertical: -4 }} />
          )}
        </Card>
        <Button label={t('add.save')} icon="user-plus" onPress={save} busy={busy} disabled={!enough} testID="add-save" />
      </Screen>
    </KeyboardAvoidingView>
  );
}
