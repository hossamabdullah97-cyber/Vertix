import { useState } from 'react';
import { KeyboardAvoidingView, Platform, View } from 'react-native';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { AuthTop } from '@/components/AuthTop';
import { Button, Field, Notice, Screen, Text } from '@/components/ui';
import { publicApi } from '@/lib/api';

/** Asks for the link that sets a new password; whether the account exists is never said. */
export default function Forgot() {
  const { t } = useTranslation();
  const [email, setEmail] = useState('');
  const [state, setState] = useState<'ask' | 'busy' | 'sent'>('ask');
  const [error, setError] = useState<string | null>(null);

  async function send() {
    if (!email.trim()) return;
    setState('busy');
    setError(null);
    try {
      await publicApi('/auth/forgot-password', { method: 'POST', json: { email: email.trim() } });
      setState('sent');
    } catch (e) {
      setError((e as Error).message);
      setState('ask');
    }
  }

  const back = () => (router.canGoBack() ? router.back() : router.replace('/login'));
  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
      <Screen edges={['top', 'bottom']} contentStyle={{ flexGrow: 1, paddingHorizontal: 22, gap: 20 }}>
        <AuthTop />
        <View style={{ gap: 6, marginTop: 12 }}>
          <Text size="xxl" weight="semibold">
            {t(state === 'sent' ? 'forgot.sentTitle' : 'forgot.title')}
          </Text>
          <Text tone="muted">{state === 'sent' ? t('forgot.sent', { email: email.trim() }) : t('forgot.body')}</Text>
        </View>
        {error ? <Notice tone="danger">{error}</Notice> : null}
        {state !== 'sent' && (
          <>
            <Field label={t('login.email')} value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" autoComplete="email" returnKeyType="send" onSubmitEditing={send} testID="forgot-email" />
            <Button label={t('forgot.send')} onPress={send} busy={state === 'busy'} disabled={!email.trim()} testID="forgot-send" />
          </>
        )}
        <Button label={t('forgot.back')} kind={state === 'sent' ? 'primary' : 'ghost'} onPress={back} />
      </Screen>
    </KeyboardAvoidingView>
  );
}
