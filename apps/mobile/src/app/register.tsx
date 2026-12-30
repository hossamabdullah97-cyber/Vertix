import { useEffect, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, View } from 'react-native';
import { router } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useTranslation } from 'react-i18next';
import { AuthTop, useAuthSheet } from '@/components/AuthTop';
import { Small } from '@/components/studio/CardPoster';
import { Button, Card, Field, Notice, Row, Screen, Text } from '@/components/ui';
import { ApiError, register, signInWays } from '@/lib/api';
import { WEB_BASE } from '@/lib/config';
import { cardOf, firstCardNow } from '@/lib/first-card';
import { beginFirstRun } from '@/lib/first-run';
import { currentLang } from '@/lib/i18n';
import { useSession } from '@/lib/session';
import { signInOnWebsite } from '@/lib/web-sign-in';

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** A new account without leaving the app: what saves the card just made, or one for oneself or a team. */
export default function Register() {
  const sheet = useAuthSheet();
  const { t } = useTranslation();
  const { refresh } = useSession();
  const [kind, setKind] = useState<'personal' | 'team'>('personal');
  // The card made a moment ago, waiting for an account; it already says whose it is.
  const [card] = useState(() => (firstCardNow()?.ready ? firstCardNow() : null));
  const [form, setForm] = useState({ name: card?.fullName.trim() ?? '', org: card?.company.trim() ?? '', email: card?.apps.EMAIL?.trim() ?? '', password: '' });
  const [google, setGoogle] = useState(false);
  useEffect(() => {
    if (card && Platform.OS !== 'web') void signInWays().then((w) => setGoogle(!!w.google), () => undefined);
  }, [card]);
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

  async function withGoogle() {
    setBusy(true);
    setError(null);
    try {
      if (await signInOnWebsite()) await refresh();
    } catch (e) {
      setError(e instanceof ApiError && e.status === 401 ? t('login.errors.website') : (e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
      <Screen edges={['bottom']} hero={<AuthTop title={t(card ? 'first.account.title' : 'register.title')} body={t(card ? 'first.account.body' : 'register.subtitle')} />} contentStyle={sheet}>
        <Card style={{ gap: 16 }}>
          {card ? (
            <Row gap={16}>
              <Small card={cardOf(card, currentLang())} />
              <View style={{ flex: 1, gap: 2 }}>
                <Text size="lg" weight="semibold" numberOfLines={2}>
                  {card.fullName.trim()}
                </Text>
                {card.title.trim() || card.company.trim() ? (
                  <Text tone="muted" numberOfLines={2}>
                    {[card.title.trim(), card.company.trim()].filter(Boolean).join(' · ')}
                  </Text>
                ) : null}
              </View>
            </Row>
          ) : (
            <Row gap={10}>
              {(['personal', 'team'] as const).map((k) => (
                <Button key={k} label={t(`register.${k}`)} kind={kind === k ? 'primary' : 'secondary'} onPress={() => setKind(k)} style={{ flex: 1 }} testID={`register-${k}`} />
              ))}
            </Row>
          )}
          {error ? <Notice tone="danger">{error}</Notice> : null}
          {google && (
            <View style={{ gap: 12 }}>
              <Button kind="secondary" label={t('first.account.google')} onPress={() => void withGoogle()} disabled={busy} testID="register-google" />
              <Text size="sm" tone="muted" style={{ textAlign: 'center' }}>
                {t('first.account.or')}
              </Text>
            </View>
          )}
          <View style={{ gap: 14 }}>
            {!card && <Field label={t('register.name')} value={form.name} onChangeText={set('name')} autoComplete="name" textContentType="name" error={shown('name')} testID="register-name" />}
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
            <Button label={t(card ? 'first.account.submit' : 'register.submit')} onPress={submit} busy={busy} testID="register-submit" />
            {card && (
              <Pressable accessibilityRole="button" onPress={() => setKind(kind === 'team' ? 'personal' : 'team')} style={{ minHeight: 44, justifyContent: 'center' }} testID="register-kind">
                <Text size="sm" tone="accent" style={{ textAlign: 'center' }}>
                  {t(kind === 'team' ? 'first.account.personal' : 'first.account.team')}
                </Text>
              </Pressable>
            )}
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
          <Pressable accessibilityRole="link" onPress={() => router.dismissTo('/login')} hitSlop={10} testID="register-login">
            <Text tone="accent" weight="medium">
              {t('login.title')}
            </Text>
          </Pressable>
        </Row>
      </Screen>
    </KeyboardAvoidingView>
  );
}
