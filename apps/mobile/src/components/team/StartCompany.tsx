import { useState } from 'react';
import { KeyboardAvoidingView, Platform, View } from 'react-native';
import { router, Stack } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { api } from '@/lib/api';
import { sure } from '@/lib/say';
import { useSession } from '@/lib/session';
import { Mark } from '../Setting';
import { Button, Card, Field, Notice, Row, Screen, Text } from '../ui';

const GAINS = [
  { key: 'people', icon: 'people' },
  { key: 'look', icon: 'palette' },
  { key: 'leads', icon: 'bars-up' },
  { key: 'roles', icon: 'shield' },
] as const;

/** For whoever is on their own: what a company gets here, and making theirs one. */
export function StartCompany() {
  const { t } = useTranslation();
  const { me, workspaces, refresh } = useSession();
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const other = workspaces.find((w) => w.org.kind !== 'PERSONAL');
  async function go() {
    if (!(await sure(t('company.start.sure'), t('company.start.go'), t('company.start.sureBody')))) return;
    setBusy(true);
    setError(null);
    try {
      await api('/orgs/current/convert', { method: 'POST', json: { name: name.trim() } });
      await refresh();
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  }
  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={{ flex: 1 }}>
      <Screen edges={[]} contentStyle={{ gap: 18 }}>
        <Stack.Screen options={{ title: t('company.title') }} />
        <View style={{ gap: 6 }}>
          <Text weight="bold" style={{ fontSize: 26, lineHeight: 40 }}>
            {t('company.start.title')}
          </Text>
          <Text tone="muted">{t('company.start.body')}</Text>
        </View>
        <Card style={{ gap: 18 }}>
          {GAINS.map((g) => (
            <Row key={g.key} gap={14} align="flex-start">
              <Mark icon={g.icon} />
              <View style={{ flex: 1 }}>
                <Text weight="semibold">{t(`company.start.gains.${g.key}.title`)}</Text>
                <Text size="sm" tone="muted">
                  {t(`company.start.gains.${g.key}.body`)}
                </Text>
              </View>
            </Row>
          ))}
        </Card>
        {other ? (
          <Card style={{ gap: 12 }}>
            <Text>{t('company.start.already', { name: other.org.name })}</Text>
            <Button kind="secondary" icon="swap" label={t('company.switch')} onPress={() => router.push('/workspaces')} testID="company-switch" />
          </Card>
        ) : null}
        {me?.role === 'OWNER' ? (
          <Card style={{ gap: 12 }}>
            {error ? <Notice tone="danger">{error}</Notice> : null}
            <Field label={t('organizations:convert.name')} value={name} onChangeText={setName} maxLength={120} testID="company-name" />
            <Button label={t('company.start.go')} busy={busy} disabled={!name.trim()} onPress={() => void go()} testID="company-start" />
            <Text size="sm" tone="muted">
              {t('company.start.keeps')}
            </Text>
          </Card>
        ) : null}
      </Screen>
    </KeyboardAvoidingView>
  );
}
