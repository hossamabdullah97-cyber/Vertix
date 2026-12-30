import { useEffect, useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, View, type TextInput } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { AuthTop, useAuthSheet } from '@/components/AuthTop';
import { Welcome } from '@/components/Welcome';
import { Button, Card, Field, Notice, Row, Screen, Text } from '@/components/ui';
import { AppleSignIn, type AppleCredential } from '@/components/AppleSignIn';
import { ApiError, appleLogin, completeTwoStep, login } from '@/lib/api';
import { firstCardNow } from '@/lib/first-card';
import { signInOnWebsite } from '@/lib/web-sign-in';
import { useSession } from '@/lib/session';

/** The server's refusal, in the reader's language where we know it. */
export function explain(e: unknown, t: (k: string) => string): string {
  if (e instanceof ApiError) {
    if (e.status === 401) return t('login.errors.wrong');
    if (e.status === 429) return t('login.errors.tooMany');
    if (e.status === 403 && /verify/i.test(e.said)) return t('login.errors.verify');
    return e.message;
  }
  return t('login.errors.network');
}

const WELCOMED = 'vertex_welcomed';

/** Someone new to the app is first shown what it does; whoever has been here goes straight to signing in. */
export default function Entry() {
  const [welcomed, setWelcomed] = useState<boolean | null>(null);
  useEffect(() => {
    void AsyncStorage.getItem(WELCOMED).then((v) => setWelcomed(!!v), () => setWelcomed(true));
  }, []);
  if (welcomed === null) return null;
  if (welcomed) return <Login />;
  return (
    <Welcome
      onDone={() => {
        void AsyncStorage.setItem(WELCOMED, '1').catch(() => undefined);
        setWelcomed(true);
      }}
    />
  );
}

function Login() {
  const sheet = useAuthSheet();
  const { t } = useTranslation();
  const { refresh } = useSession();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [mfa, setMfa] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const passwordRef = useRef<TextInput>(null);

  async function signIn() {
    if (!email.trim() || !password) return;
    setBusy(true);
    setError(null);
    try {
      const challenge = await login(email, password);
      if (challenge) setMfa(challenge.mfaToken);
      else await refresh();
    } catch (e) {
      setError(explain(e, t));
    } finally {
      setBusy(false);
    }
  }

  async function withApple(cred: AppleCredential) {
    setBusy(true);
    setError(null);
    try {
      const challenge = await appleLogin(cred.identityToken, cred.nonce, cred.name);
      if (challenge) setMfa(challenge.mfaToken);
      else await refresh();
    } catch (e) {
      setError(e instanceof ApiError && e.status === 401 ? t('login.errors.apple') : explain(e, t));
    } finally {
      setBusy(false);
    }
  }

  async function withWebsite() {
    setBusy(true);
    setError(null);
    try {
      if (await signInOnWebsite()) await refresh();
    } catch (e) {
      setError(e instanceof ApiError && e.status === 401 ? t('login.errors.website') : explain(e, t));
    } finally {
      setBusy(false);
    }
  }

  async function confirm() {
    if (!mfa || !code.trim()) return;
    setBusy(true);
    setError(null);
    try {
      await completeTwoStep(mfa, code);
      await refresh();
    } catch (e) {
      setError(e instanceof ApiError && e.status === 401 ? t('login.errors.code') : explain(e, t));
    } finally {
      setBusy(false);
    }
  }

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
      <Screen edges={['bottom']} hero={<AuthTop title={t(mfa ? 'login.twoStepTitle' : 'login.title')} body={t(mfa ? 'login.twoStepBody' : 'login.subtitle')} />} contentStyle={sheet}>
        <Card style={{ gap: 14 }}>
          {error ? <Notice tone="danger">{error}</Notice> : null}

          {mfa ? (
            <View style={{ gap: 14 }}>
              <Field label={t('login.code')} value={code} onChangeText={setCode} keyboardType="number-pad" autoComplete="one-time-code" textContentType="oneTimeCode" autoFocus hint={t('login.codeHint')} onSubmitEditing={confirm} testID="login-code" />
              <Button label={t('login.confirm')} onPress={confirm} busy={busy} testID="login-confirm" />
              <Button
                label={t('login.back')}
                kind="ghost"
                onPress={() => {
                  setMfa(null);
                  setCode('');
                  setError(null);
                }}
              />
            </View>
          ) : (
            <View style={{ gap: 14 }}>
              <Field
                label={t('login.email')}
                value={email}
                onChangeText={setEmail}
                keyboardType="email-address"
                autoCapitalize="none"
                autoComplete="email"
                textContentType="username"
                returnKeyType="next"
                onSubmitEditing={() => passwordRef.current?.focus()}
                testID="login-email"
              />
              <Field ref={passwordRef} label={t('login.password')} value={password} onChangeText={setPassword} secureTextEntry autoComplete="current-password" textContentType="password" returnKeyType="go" onSubmitEditing={signIn} testID="login-password" />
              <Button label={t('login.submit')} onPress={signIn} busy={busy} disabled={!email.trim() || !password} testID="login-submit" />
              <AppleSignIn onCredential={withApple} onError={() => setError(t('login.errors.apple'))} />
              {Platform.OS !== 'web' && <Button label={t('login.otherWays')} kind="secondary" icon="globe" onPress={withWebsite} disabled={busy} testID="login-website" />}
              <Pressable accessibilityRole="link" onPress={() => router.push('/forgot')} style={{ alignSelf: 'center', padding: 8 }}>
                <Text tone="accent">{t('login.forgot')}</Text>
              </Pressable>
            </View>
          )}
        </Card>

        {!mfa && (
          <Row gap={6} style={{ justifyContent: 'center', paddingVertical: 8 }}>
            <Text tone="muted">{t('login.noAccount')}</Text>
            <Pressable accessibilityRole="link" onPress={() => router.push(firstCardNow()?.ready ? '/register' : '/start')} hitSlop={10} testID="login-register">
              <Text tone="accent" weight="medium">
                {t('login.register')}
              </Text>
            </Pressable>
          </Row>
        )}
      </Screen>
    </KeyboardAvoidingView>
  );
}
