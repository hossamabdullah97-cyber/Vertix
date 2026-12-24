import { useState } from 'react';
import { KeyboardAvoidingView, Platform, View } from 'react-native';
import { Stack } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Button, Card, Field, Icon, LoadingPage, Notice, Row, Screen, Text } from '@/components/ui';
import { api } from '@/lib/api';
import { ltr } from '@/lib/card-editor';
import { currentLang } from '@/lib/i18n';
import { useSession } from '@/lib/session';
import { useColors } from '@/lib/theme';
import { useApi } from '@/lib/use-api';

interface Plan {
  deletedWithIt: { id: string; name: string }[];
  blockers: { id: string; name: string; members: number }[];
  leaving: { id: string; name: string }[];
  hasPassword: boolean;
  twoFactor: boolean;
}

/** Closing the account for good: what goes with it first, then proof that it is them. */
export default function DeleteAccount() {
  const { t } = useTranslation('settings');
  const c = useColors();
  const { me, signOut } = useSession();
  const plan = useApi<Plan>('/account/deletion');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const p = plan.data;
  if (!p) return plan.error ? <Notice tone="danger">{plan.error}</Notice> : <LoadingPage />;
  const names = (list: { name: string }[]) => list.map((x) => x.name).join(currentLang() === 'ar' ? '، ' : ', ');
  const ready = !p.blockers.length && email.trim().toLowerCase() === (me?.email ?? '').toLowerCase() && (!p.hasPassword || password) && (!p.twoFactor || code.trim());
  async function remove() {
    setBusy(true);
    setError(null);
    try {
      await api('/account/delete', { method: 'POST', json: { confirmEmail: email.trim(), ...(password ? { password } : {}), ...(code.trim() ? { code: code.trim() } : {}) } });
      await signOut();
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  }
  const say = (icon: string, text: string) => (
    <Row gap={12} align="flex-start">
      <Icon name={icon} size={19} color={c.danger} />
      <Text style={{ flex: 1 }}>{text}</Text>
    </Row>
  );
  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
      <Screen edges={[]}>
        <Stack.Screen options={{ title: t('delete.title') }} />
        <Text tone="muted">{t('delete.body')}</Text>
        {p.blockers.length > 0 ? (
          <Card style={{ gap: 8 }}>
            <Text weight="semibold">{t('delete.blockedTitle')}</Text>
            {p.blockers.map((b) => (
              <Text key={b.id}>• {t('delete.blocker', { name: b.name, count: b.members })}</Text>
            ))}
            <Text size="sm" tone="muted">
              {t('delete.blockedHow')}
            </Text>
          </Card>
        ) : null}
        <Card style={{ gap: 13 }}>
          {p.deletedWithIt.length > 0 && say('trash', t('delete.withIt', { names: names(p.deletedWithIt) }))}
          {p.leaving.length > 0 && say('logout', t('delete.leaving', { names: names(p.leaving) }))}
          {say('user', t('delete.erased'))}
        </Card>
        {!p.blockers.length && (
          <Card style={{ gap: 14 }}>
            <Field label={t('delete.typeEmail', { email: ltr(me?.email ?? '') })} value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" testID="delete-email" />
            {p.hasPassword && <Field label={t('delete.password')} value={password} onChangeText={setPassword} secureTextEntry autoComplete="current-password" testID="delete-password" />}
            {p.twoFactor && <Field label={t('delete.code')} value={code} onChangeText={setCode} autoCapitalize="none" />}
            {error ? <Notice tone="danger">{error}</Notice> : null}
            <View>
              <Button label={t('delete.confirm')} kind="danger" busy={busy} disabled={!ready} onPress={() => void remove()} testID="delete-confirm" />
            </View>
          </Card>
        )}
      </Screen>
    </KeyboardAvoidingView>
  );
}
