import { useState } from 'react';
import { RefreshControl, View } from 'react-native';
import { router, Stack, type Href } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Quiet } from '@/components/studio/parts';
import { Badge, Button, Card, Divider, Field, Ghost, ListItem, Notice, Row, Screen, SectionTitle, Text } from '@/components/ui';
import { toast } from '@/components/Toast';
import { api } from '@/lib/api';
import { ltr } from '@/lib/card-editor';
import { sure } from '@/lib/say';
import { date, number } from '@/lib/format';
import { currentLang } from '@/lib/i18n';
import { useSession } from '@/lib/session';
import { useColors } from '@/lib/theme';
import { useApi } from '@/lib/use-api';
import { formatMoneyExact } from '@/web/format';
import { can } from '@/web/permissions';

type Resource = 'cards' | 'members' | 'nfcTags';
interface Usage {
  plan: string;
  limits: Record<Resource, number | null>;
  usage: Record<Resource, number>;
  status: string;
  periodEnd: string | null;
  subscribed: boolean;
}
interface Invoice {
  id: string;
  number: string;
  paidAt: string;
  amountCents: number;
  currency: string;
}
const WHERE: Record<Resource, Href> = { cards: '/', members: '/team', nfcTags: '/chips' };

/**
 * The plan, how much of it is used, and its invoices. A plan is chosen on the
 * website: the app stores do not let an app sell one any other way than theirs.
 */
export default function Billing() {
  const { t } = useTranslation('billing');
  const c = useColors();
  const { me } = useSession();
  const plan = useApi<Usage>('/billing/subscription');
  const invoices = useApi<Invoice[]>(can(me, 'billing', 'full') ? '/billing/invoices' : null);
  const u = plan.data;
  const owns = can(me, 'billing', 'full');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  /** Renewals stop; what was paid for stays until its day. */
  async function cancel() {
    if (!u) return;
    const name = t(`plans.${u.plan}`, { defaultValue: u.plan });
    if (!(await sure(t('cancel.title'), t('cancel.confirm'), u.periodEnd ? t('cancel.body', { plan: name, date: date(u.periodEnd) }) : t('cancel.bodyNoDate', { plan: name })))) return;
    setBusy(true);
    setError(null);
    try {
      await api('/billing/cancel', { method: 'POST' });
      await plan.refresh();
      toast(t('notices.cancelled', { date: u.periodEnd ? date(u.periodEnd) : '' }));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <Screen edges={[]} refreshControl={<RefreshControl refreshing={plan.refreshing} onRefresh={plan.reload} tintColor={c.accent} colors={[c.accent]} />}>
      <Stack.Screen options={{ title: t('title') }} />
      {plan.error && !u ? <Notice tone="danger">{plan.error}</Notice> : null}
      {!u && !plan.error ? <Ghost height={260} /> : null}
      {u ? (
        <>
          <Card style={{ gap: 4 }}>
            <Text size="sm" tone="muted">
              {t('current.label')}
            </Text>
            <Row style={{ justifyContent: 'space-between' }}>
              <Text size="xl" weight="bold">
                {t(`plans.${u.plan}`, { defaultValue: u.plan })}
              </Text>
              {u.plan !== 'FREE' && u.status !== 'NONE' ? <Badge label={t(`status.${u.status}`, { defaultValue: u.status })} tone={u.status === 'PAST_DUE' ? 'danger' : u.status === 'ACTIVE' ? 'success' : 'neutral'} /> : null}
            </Row>
            <Text tone="muted">{t(`taglines.${u.plan}`, { defaultValue: '' })}</Text>
            {u.periodEnd ? (
              <Text size="sm" tone="muted">
                {t(u.subscribed ? 'current.renews' : 'current.endsOn', { date: date(u.periodEnd) })}
              </Text>
            ) : null}
          </Card>
          <Card style={{ gap: 18 }}>
            {(['cards', 'members', 'nfcTags'] as const).map((k) => {
              const [used, limit] = [u.usage[k], u.limits[k]];
              const full = limit !== null && used >= limit;
              return (
                <View key={k} style={{ gap: 7 }}>
                  <Row style={{ justifyContent: 'space-between' }}>
                    <Text weight="medium">{t(`usage.${k}`)}</Text>
                    <Text tone={full ? 'warning' : 'muted'}>{limit === null ? t('usage.unlimited', { used: number(used) }) : t('usage.of', { used: number(used), limit: number(limit) })}</Text>
                  </Row>
                  {limit !== null && (
                    <View style={{ height: 9, borderRadius: 5, backgroundColor: c.canvas, overflow: 'hidden' }}>
                      <View style={{ width: `${Math.min(100, (used / Math.max(1, limit)) * 100)}%`, height: '100%', borderRadius: 5, backgroundColor: full ? c.warning : c.accent }} />
                    </View>
                  )}
                  {full && (
                    <Text size="sm" tone="warning">
                      {t(`nudge.${k}`)}
                    </Text>
                  )}
                  <Quiet label={t('usage.open', { page: t(`usage.${k}`) })} onPress={() => router.push(WHERE[k])} />
                </View>
              );
            })}
          </Card>
          <Notice>{t('translation:plan.onWeb')}</Notice>
          {error ? <Notice tone="danger">{error}</Notice> : null}
          {owns && u.subscribed ? <Quiet tone="danger" disabled={busy} label={t('current.cancel')} onPress={() => void cancel()} testID="billing-cancel" /> : null}
          {owns ? <Details /> : null}
          {invoices.data?.length ? (
            <>
              <SectionTitle>{t('invoices.title')}</SectionTitle>
              <Card padded={false}>
                {invoices.data.map((x, i) => (
                  <View key={x.id}>
                    {i > 0 && <Divider />}
                    <ListItem title={ltr(x.number)} subtitle={date(x.paidAt)} trailing={<Text weight="medium">{formatMoneyExact(x.amountCents, currentLang(), x.currency)}</Text>} onPress={() => router.push({ pathname: '/web', params: { path: `/billing/invoices/${x.id}`, title: x.number } })} />
                  </View>
                ))}
              </Card>
            </>
          ) : null}
        </>
      ) : null}
    </Screen>
  );
}

const PARTS = ['legalName', 'taxId', 'address', 'email'] as const;
type BillTo = Partial<Record<(typeof PARTS)[number], string | null>>;

/** Whom the invoices are made out to. */
function Details() {
  const { t } = useTranslation('billing');
  const kept = useApi<BillTo>('/billing/details');
  const [draft, setDraft] = useState<BillTo>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (!kept.data) return kept.error ? null : <Ghost height={220} />;
  const now = { ...kept.data, ...draft };
  const changed = PARTS.some((k) => (now[k] ?? '') !== (kept.data?.[k] ?? ''));
  async function save() {
    setBusy(true);
    setError(null);
    try {
      kept.setData(await api<BillTo>('/billing/details', { method: 'PUT', json: Object.fromEntries(PARTS.map((k) => [k, (now[k] ?? '').trim()])) }));
      setDraft({});
      toast(t('details.saved'));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <SectionTitle>{t('details.title')}</SectionTitle>
      <Card style={{ gap: 12 }}>
        <Text size="sm" tone="muted">
          {t('details.hint')}
        </Text>
        {PARTS.map((k) => (
          <Field key={k} label={t(`details.${k}`)} value={now[k] ?? ''} onChangeText={(v) => setDraft((d) => ({ ...d, [k]: v }))} multiline={k === 'address'} maxLength={k === 'taxId' ? 40 : k === 'address' ? 400 : 200} keyboardType={k === 'email' ? 'email-address' : 'default'} autoCapitalize={k === 'email' ? 'none' : 'sentences'} testID={`bill-${k}`} />
        ))}
        {error ? <Notice tone="danger">{error}</Notice> : null}
        <Button label={t('details.save')} busy={busy} disabled={!changed} onPress={() => void save()} testID="bill-save" />
      </Card>
    </>
  );
}
