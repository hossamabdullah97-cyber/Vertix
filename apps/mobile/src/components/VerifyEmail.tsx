import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { api } from '@/lib/api';
import { ltr } from '@/lib/card-editor';
import { useSession } from '@/lib/session';
import { Button, Card, Row, Text } from './ui';

/** Until the address is confirmed: why it matters, and the link again. Nothing once it is. */
export function VerifyEmail() {
  const { t } = useTranslation('common');
  const { me, refresh } = useSession();
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState<string | null>(null);
  if (!me || me.emailVerified !== false) return null;
  async function resend() {
    setBusy(true);
    try {
      const r = await api<{ alreadyVerified?: boolean; emailSent?: boolean }>('/auth/verify-email/resend', { method: 'POST' });
      if (r.alreadyVerified) await refresh();
      else setSaid(r.emailSent === false ? t('verifyEmail.notSent') : t('verifyEmail.sent', { email: ltr(me!.email) }));
    } catch (e) {
      setSaid((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <Card tile style={{ gap: 6 }}>
      <Text weight="semibold">{t('verifyEmail.title')}</Text>
      <Text tone="muted">{said ?? t(me.workspaceKind === 'PERSONAL' ? 'verifyEmail.bodyPersonal' : 'verifyEmail.body')}</Text>
      <Row style={{ marginTop: 6 }}>
        <Button label={t('verifyEmail.resend')} icon="mail" kind="secondary" small busy={busy} onPress={() => void resend()} testID="verify-resend" />
      </Row>
    </Card>
  );
}
