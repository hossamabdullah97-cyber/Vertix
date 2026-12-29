import { useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, View } from 'react-native';
import { router, Stack } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Face } from '@/components/Face';
import { Setting } from '@/components/Setting';
import { Quiet } from '@/components/studio/parts';
import { VerifyEmail } from '@/components/VerifyEmail';
import { toast } from '@/components/Toast';
import { Button, Card, Divider, Field, Icon, Notice, Screen } from '@/components/ui';
import { api } from '@/lib/api';
import { saveFile } from '@/lib/save-file';
import { useSession } from '@/lib/session';
import { useColors } from '@/lib/theme';
import { pickAndUpload } from '@/lib/upload';

/** The person's own account, whatever workspace is open: their name and photo, how they sign in, and leaving. */
export default function Account() {
  const { t } = useTranslation('settings');
  const c = useColors();
  const { me, refresh } = useSession();
  const [name, setName] = useState(me?.name ?? '');
  const [busy, setBusy] = useState<'name' | 'photo' | 'data' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const run = async (what: 'name' | 'photo', work: () => Promise<unknown>) => {
    setBusy(what);
    setError(null);
    try {
      if ((await work()) === false) return;
      await refresh();
      toast(t('profileCard.saved', { defaultValue: t('translation:account.saved') }));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(null);
    }
  };
  /** Everything the account holds, as one file. */
  async function keepData() {
    setBusy('data');
    setError(null);
    try {
      const all = await api<unknown>('/account/export');
      if (await saveFile(`vertex-connect-my-data-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify(all, null, 2), 'application/json')) toast(t('translation:company.exported'));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(null);
    }
  }
  const photo = () =>
    run('photo', async () => {
      const url = await pickAndUpload('library', [1, 1]);
      if (!url) return false;
      return api('/auth/me', { method: 'PATCH', json: { avatarUrl: url } });
    });
  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
      <Screen edges={[]}>
        <Stack.Screen options={{ title: t('title') }} />
        <VerifyEmail />
        {error ? <Notice tone="danger">{error}</Notice> : null}
        <Card style={{ gap: 16 }}>
          <View style={{ alignItems: 'center', gap: 8 }}>
            <Pressable accessibilityRole="button" accessibilityLabel={t('translation:account.photo')} onPress={() => void photo()} disabled={!!busy} testID="account-photo">
              <Face name={me?.name || me?.email} photo={me?.avatarUrl} size={92} />
              <View style={{ position: 'absolute', bottom: 0, end: -4, width: 34, height: 34, borderRadius: 17, backgroundColor: c.accent, borderWidth: 3, borderColor: c.surface, alignItems: 'center', justifyContent: 'center' }}>
                <Icon name="camera" size={16} color="#FFFFFF" />
              </View>
            </Pressable>
            {me?.avatarUrl ? <View style={{ alignSelf: 'center' }}><Quiet label={t('translation:account.removePhoto')} tone="muted" onPress={() => void run('photo', () => api('/auth/me', { method: 'PATCH', json: { avatarUrl: null } }))} /></View> : null}
          </View>
          <Field label={t('translation:add.name')} value={name} onChangeText={setName} autoComplete="name" testID="account-name" />
          <Field label={t('translation:add.email')} value={me?.email ?? ''} editable={false} style={{ opacity: 0.7 }} />
          {name.trim() && name.trim() !== (me?.name ?? '') ? <Button label={t('translation:account.save')} busy={busy === 'name'} onPress={() => void run('name', () => api('/auth/me', { method: 'PATCH', json: { name: name.trim() } }))} testID="account-save" /> : null}
        </Card>
        <Card padded={false}>
          <Setting icon="bell" title={t('notifications:settings')} onPress={() => router.push('/account/notifications')} testID="account-notifications" />
          <Divider />
          <Setting icon="shield" title={t('twoStep.title')} now={me?.twoFactorEnabled === undefined ? null : t(me.twoFactorEnabled ? 'twoStep.on' : 'twoStep.off')} onPress={() => router.push('/account/two-step')} testID="account-two-step" />
          <Divider />
          <Setting icon="monitor" title={t('devices.title')} onPress={() => router.push('/account/devices')} testID="account-devices" />
          <Divider />
          <Setting icon="download" title={t(busy === 'data' ? 'data.preparing' : 'data.title')} now={t('data.body')} onPress={busy ? undefined : () => void keepData()} testID="account-data" />
        </Card>
        <Card padded={false}>
          <Setting icon="trash" tone="danger" title={t('delete.title')} onPress={() => router.push('/account/delete')} testID="account-delete" />
        </Card>
      </Screen>
    </KeyboardAvoidingView>
  );
}
