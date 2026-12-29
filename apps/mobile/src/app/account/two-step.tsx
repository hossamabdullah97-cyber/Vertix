import { useState } from 'react';
import { KeyboardAvoidingView, Platform, View } from 'react-native';
import { Stack } from 'expo-router';
import * as Clipboard from 'expo-clipboard';
import QRCode from 'react-native-qrcode-svg';
import { useTranslation } from 'react-i18next';
import { Quiet } from '@/components/studio/parts';
import { toast } from '@/components/Toast';
import { Badge, Button, Card, Field, LoadingPage, Notice, Row, Screen, Text } from '@/components/ui';
import { api } from '@/lib/api';
import { ltr } from '@/lib/card-editor';
import { date } from '@/lib/format';
import { useSession } from '@/lib/session';
import { useApi } from '@/lib/use-api';

type Step = { at: 'rest' } | { at: 'scan'; secret: string; url: string } | { at: 'codes'; codes: string[] } | { at: 'confirm'; action: 'disable' | 'recovery-codes' };

/** Two-step sign-in: an authenticator app paired with a first code, and recovery codes kept somewhere safe. */
export default function TwoStep() {
  const { t } = useTranslation('settings');
  const { refresh } = useSession();
  const status = useApi<{ enabled: boolean; enabledAt: string | null; recoveryCodesLeft: number }>('/auth/2fa');
  const [step, setStep] = useState<Step>({ at: 'rest' });
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const run = async (work: () => Promise<unknown>) => {
    setBusy(true);
    setError(null);
    try {
      await work();
    } catch (e) {
      setError((e as Error).message);
      setCode('');
    } finally {
      setBusy(false);
    }
  };
  const settled = async (next: Step) => {
    setCode('');
    setStep(next);
    await Promise.all([status.refresh(), refresh()]);
  };
  const copy = (text: string) => void Clipboard.setStringAsync(text).then(() => toast(t('twoStep.copied')));
  const s = status.data;
  if (!s) return status.error ? <Notice tone="danger">{status.error}</Notice> : <LoadingPage />;
  const input = (go: () => void, recovery: boolean) => (
    <>
      <Field label={t('twoStep.codeLabel')} value={code} onChangeText={(v) => setCode(recovery ? v : v.replace(/\D/g, '').slice(0, 6))} keyboardType={recovery ? 'default' : 'number-pad'} autoCapitalize="none" autoComplete="one-time-code" placeholder="000000" style={{ textAlign: 'center', fontSize: 22, letterSpacing: 4 }} testID="two-step-code" />
      <Button label={t('twoStep.confirm')} busy={busy} disabled={!code.trim()} onPress={go} testID="two-step-confirm" />
      <Quiet label={t('twoStep.cancel')} tone="muted" onPress={() => (setStep({ at: 'rest' }), setCode(''), setError(null))} />
    </>
  );
  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
      <Screen edges={[]}>
        <Stack.Screen options={{ title: t('twoStep.title') }} />
        <Text tone="muted">{t('twoStep.body')}</Text>
        {error ? <Notice tone="danger">{error}</Notice> : null}
        <Card style={{ gap: 14 }}>
          {step.at === 'scan' ? (
            <>
              <Text weight="medium">1. {t('twoStep.scan1')}</Text>
              <Text size="sm" tone="muted">
                {t('translation:account.keyHint')}
              </Text>
              <Button label={ltr(step.secret)} icon="copy" kind="secondary" onPress={() => copy(step.secret)} testID="two-step-secret" />
              <View style={{ alignSelf: 'center', backgroundColor: '#FFFFFF', padding: 14, borderRadius: 18 }}>
                <QRCode value={step.url} size={160} color="#10141C" backgroundColor="#FFFFFF" />
              </View>
              <Text weight="medium">2. {t('twoStep.scan3')}</Text>
              {input(() => void run(async () => settled({ at: 'codes', codes: (await api<{ recoveryCodes: string[] }>('/auth/2fa/enable', { method: 'POST', json: { code: code.trim() } })).recoveryCodes })), false)}
            </>
          ) : step.at === 'codes' ? (
            <>
              <Text size="lg" weight="semibold">
                {t('twoStep.codesTitle')}
              </Text>
              <Text tone="muted">{t('twoStep.codesBody')}</Text>
              <Row gap={10} style={{ flexWrap: 'wrap' }}>
                {step.codes.map((x) => (
                  <Text key={x} weight="medium" style={{ width: '46%', textAlign: 'center', writingDirection: 'ltr' }} selectable>
                    {x}
                  </Text>
                ))}
              </Row>
              <Button label={t('twoStep.copy')} icon="copy" kind="secondary" onPress={() => copy(`${t('twoStep.fileHeading')}\n\n${step.codes.join('\n')}`)} />
              <Button label={t('twoStep.saved')} onPress={() => setStep({ at: 'rest' })} testID="two-step-saved" />
            </>
          ) : step.at === 'confirm' ? (
            <>
              <Text>{t(step.action === 'disable' ? 'twoStep.confirmDisable' : 'twoStep.confirmRegenerate')}</Text>
              {input(
                () =>
                  void run(async () => {
                    const r = await api<{ recoveryCodes?: string[] }>(`/auth/2fa/${step.action}`, { method: 'POST', json: { code: code.trim() } });
                    await settled(r.recoveryCodes ? { at: 'codes', codes: r.recoveryCodes } : { at: 'rest' });
                  }),
                true,
              )}
            </>
          ) : (
            <>
              <Row style={{ justifyContent: 'space-between' }}>
                <Text weight="semibold">{t('twoStep.title')}</Text>
                <Badge label={t(s.enabled ? 'twoStep.on' : 'twoStep.off')} tone={s.enabled ? 'success' : 'neutral'} />
              </Row>
              {s.enabled ? (
                <>
                  <Text size="sm" tone="muted">
                    {[s.enabledAt && t('twoStep.since', { date: date(s.enabledAt) }), t('twoStep.codesLeft', { count: s.recoveryCodesLeft })].filter(Boolean).join(' · ')}
                  </Text>
                  <Button label={t('twoStep.regenerate')} kind="secondary" onPress={() => setStep({ at: 'confirm', action: 'recovery-codes' })} />
                  <Button label={t('twoStep.disable')} kind="danger" onPress={() => setStep({ at: 'confirm', action: 'disable' })} testID="two-step-off" />
                </>
              ) : (
                <Button
                  label={t('twoStep.enable')}
                  icon="shield"
                  busy={busy}
                  onPress={() =>
                    void run(async () => {
                      const r = await api<{ secret: string; otpauthUrl: string }>('/auth/2fa/setup', { method: 'POST' });
                      setStep({ at: 'scan', secret: r.secret, url: r.otpauthUrl });
                    })
                  }
                  testID="two-step-on"
                />
              )}
            </>
          )}
        </Card>
      </Screen>
    </KeyboardAvoidingView>
  );
}
