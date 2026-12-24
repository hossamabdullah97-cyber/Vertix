import { useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, View } from 'react-native';
import { router } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useTranslation } from 'react-i18next';
import { AuthTop, useAuthSheet } from '@/components/AuthTop';
import { Button, Card, Field, Notice, Row, Screen, Text } from '@/components/ui';
import { ApiError, register } from '@/lib/api';
import { WEB_BASE } from '@/lib/config';
import { beginFirstRun } from '@/lib/first-run';
import { useSession } from '@/lib/session';

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** A new account without leaving the app: for oneself, or for a company or team. */
export default function Register() {
  const sheet = useAuthSheet();
  const { t } = useTranslation();
  const { refresh } = useSession();
  const [kind, setKind] = useState<'personal' | 'team'>('personal');
  const [form, setForm] = useState({ name: '', org: '', email: '', password: '' });
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const set = (k: keyof typeof form) => (v: string) => setForm((f) => ({ ...f, [k]: v }));
  const problems = {
    name: form.name.trim() ? null : t('register.errors.name'),
    org: kind === 'personal' || form.org.trim() ? null : t('register.errors.org'),
    email: EMAIL.test(form.email.trim()) ? null : t('register.errors.email'),
    password: form.password.length >= 8 ? null : t('register.errors.password'),
  };
  const shown = (k: keyof typeof problems) => (tried ? problems[k] : null);

  async function submit() {
    setTried(true);
    if (Object.values(problems).some(Boolean)) return;
    setBusy(true);
    setError(null);
    try {
      await register({ kind, email: form.email, password: form.password, name: form.name, organizationName: form.org });
      beginFirstRun();
      await refresh();
    } catch (e) {
      setError(e instanceof ApiError && e.status === 409 ? t('register.errors.taken') : e instanceof ApiError && e.status === 429 ? t('login.errors.tooMany') : (e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
      <Screen edges={['bottom']} hero={<AuthTop title={t('register.title')} body={t('register.subtitle')} />} contentStyle={sheet}>
        <Card style={{ gap: 16 }}>
          <Row gap={10}>
            {(['personal', 'team'] as const).map((k) => (
              <Button key={k} label={t(`register.${k}`)} kind={kind === k ? 'primary' : 'secondary'} onPress={() => setKind(k)} style={{ flex: 1 }} testID={`register-${k}`} />
            ))}
          </Row>
          {error ? <Notice tone="danger">{error}</Notice> : null}
          <View style={{ gap: 14 }}>
            <Field label={t('register.name')} value={form.name} onChangeText={set('name')} autoComplete="name" textContentType="name" error={shown('name')} testID="register-name" />
            {kind === 'team' && <Field label={t('register.org')} value={form.org} onChangeText={set('org')} hint={t('register.orgHint')} error={shown('org')} testID="register-org" />}
            <Field label={t('login.email')} value={form.email} onChangeText={set('email')} keyboardType="email-address" autoCapitalize="none" autoComplete="email" textContentType="username" error={shown('email')} testID="register-email" />
            <Field
              label={t('login.password')}
              value={form.password}
              onChangeText={set('password')}
              secureTextEntry
              autoComplete="new-password"
              textContentType="newPassword"
              hint={t('register.passwordHint')}
              error={shown('password')}
              testID="register-password"
            />
            <Button label={t('register.submit')} onPress={submit} busy={busy} testID="register-submit" />
          </View>
        </Card>
        <Text size="sm" tone="muted" style={{ textAlign: 'center' }}>
          {t('register.agree')}{' '}
          <Text size="sm" tone="accent" onPress={() => void WebBrowser.openBrowserAsync(`${WEB_BASE}/legal/terms`)} accessibilityRole="link">
            {t('register.terms')}
          </Text>{' '}
          {t('register.and')}
          <Text size="sm" tone="accent" onPress={() => void WebBrowser.openBrowserAsync(`${WEB_BASE}/legal/privacy`)} accessibilityRole="link">
            {t('register.privacy')}
          </Text>
        </Text>
        <Row gap={6} style={{ justifyContent: 'center', paddingVertical: 8 }}>
          <Text tone="muted">{t('register.have')}</Text>
          <Pressable accessibilityRole="link" onPress={() => (router.canGoBack() ? router.back() : router.replace('/login'))} hitSlop={10}>
            <Text tone="accent" weight="medium">
              {t('login.title')}
            </Text>
          </Pressable>
        </Row>
      </Screen>
    </KeyboardAvoidingView>
  );
}
