import { useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { api } from '@/lib/api';
import { number, relative } from '@/lib/format';
import { sure } from '@/lib/say';
import { useColors } from '@/lib/theme';
import { useApi } from '@/lib/use-api';
import { EVENT_GROUPS } from '@/web/integrations';
import { CheckRow, Fold, Quiet } from '../studio/parts';
import { Badge, Button, Card, Divider, Empty, Field, Ghost, Notice, Row, Sheet, Text, Toggle } from '../ui';
import { CODE, eventLabel, LTR, Secret, Section, type Handoff } from './shared';

interface Endpoint {
  id: string;
  url: string;
  description: string | null;
  events: string[];
  enabled: boolean;
}
interface Health {
  endpointId: string;
  status: 'healthy' | 'warning' | 'degraded' | 'error' | 'idle';
}
interface Delivery {
  id: string;
  event: string;
  status: 'PENDING' | 'SUCCESS' | 'FAILED';
  attempts: number;
  responseStatus: number | null;
  error: string | null;
  durationMs: number | null;
  createdAt: string;
}
type Form = { id?: string; url: string; description: string; events: string[] };

/** Addresses told of what happens, signed; how well they answer, and what was sent. */
export function Webhooks({ manage, handoff, onHandled }: { manage: boolean; handoff: Handoff | null; onHandled: () => void }) {
  const { t } = useTranslation('integrations');
  const c = useColors();
  const list = useApi<Endpoint[]>('/webhooks');
  const health = useApi<Health[]>('/integrations/health');
  const totals = useApi<{ deliveries: { total: number; failed: number; successRate: number } }>('/integrations/analytics');
  const [form, setForm] = useState<Form | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [secret, setSecret] = useState('');
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (handoff?.kind !== 'webhook') return;
    if (manage) setForm({ url: '', description: '', events: ['lead.created'] });
    onHandled();
  }, [handoff, manage, onHandled]);
  const reload = () => Promise.all([list.refresh(), health.refresh(), totals.refresh()]);
  const standing = (id: string) => health.data?.find((h) => h.endpointId === id)?.status ?? 'idle';
  const color = { healthy: c.success, warning: c.warning, degraded: c.warning, error: c.danger, idle: c.lineStrong };
  async function flip(e: Endpoint) {
    const set = (enabled: boolean) => list.setData((l) => l?.map((x) => (x.id === e.id ? { ...x, enabled } : x)) ?? null);
    set(!e.enabled);
    setError(null);
    try {
      await api(`/webhooks/${e.id}`, { method: 'PATCH', json: { enabled: !e.enabled } });
    } catch (x) {
      set(e.enabled);
      setError((x as Error).message);
    }
  }
  const sent = totals.data?.deliveries;
  const chosen = list.data?.find((e) => e.id === open) ?? null;
  return (
    <>
      <Text tone="muted">{t('webhooks.intro')}</Text>
      {error || (list.error && !list.data) ? <Notice tone="danger">{error ?? list.error}</Notice> : null}
      {!list.data && !list.error ? <Ghost height={120} /> : null}
      {list.data && !list.data.length ? <Empty icon="send" title={t('webhooks.emptyTitle')} body={t('webhooks.emptyBody')} /> : null}
      {list.data && manage ? <Button label={t('webhooks.add')} icon="plus" onPress={() => setForm({ url: '', description: '', events: [] })} testID="webhook-new" /> : null}
      {list.data?.length && sent ? (
        <Card>
          <Row gap={14} align="flex-start">
            {[
              { key: 'deliveries', value: number(sent.total) },
              { key: 'success', value: sent.total ? `${Math.round(sent.successRate)}%` : '—' },
              { key: 'failed', value: number(sent.failed) },
            ].map((x) => (
              <View key={x.key} style={{ flex: 1 }}>
                <Text size="xl" weight="bold" tone={x.key === 'failed' && sent.failed ? 'danger' : undefined}>
                  {x.value}
                </Text>
                <Text size="sm" tone="muted">
                  {t(`webhooks.stats.${x.key}`)}
                </Text>
              </View>
            ))}
          </Row>
        </Card>
      ) : null}
      {(list.data ?? []).map((e) => (
        <Card key={e.id}>
          <Row gap={12}>
            <View style={{ width: 9, height: 9, borderRadius: 5, backgroundColor: color[standing(e.id)] }} />
            <Pressable accessibilityRole="button" onPress={() => setOpen(e.id)} style={{ flex: 1, gap: 3 }} testID="webhook">
              <Text weight="medium" numberOfLines={1} ellipsizeMode="middle" tone={e.enabled ? undefined : 'muted'} style={LTR}>
                {e.url}
              </Text>
              <Text size="sm" tone="muted" numberOfLines={2}>
                {[e.description, e.events.includes('*') ? t('webhooks.allEvents') : e.events.length === 1 ? eventLabel(t, e.events[0]!) : t('webhooks.events', { count: e.events.length }), t(`webhooks.health.${standing(e.id)}`)].filter(Boolean).join(' · ')}
              </Text>
            </Pressable>
            <Toggle value={e.enabled} disabled={!manage} label={t('webhooks.toggle', { url: e.url })} onChange={() => void flip(e)} testID="webhook-on" />
          </Row>
        </Card>
      ))}
      <Fold title={t('webhooks.verify.title')} icon="shield">
        <Text tone="muted">{t('webhooks.verify.body')}</Text>
        <View style={{ borderRadius: 14, backgroundColor: c.canvas, padding: 14, marginTop: 10 }}>
          <Text size="xs" selectable style={LTR}>
            {'X-Vertex-Signature: t=1760000000,v1=5257a869e7…\n\nexpected = HMAC_SHA256(secret, t + "." + rawBody)'}
          </Text>
        </View>
      </Fold>
      {chosen ? <One endpoint={chosen} manage={manage} onClose={() => setOpen(null)} onEdit={() => (setOpen(null), setForm({ id: chosen.id, url: chosen.url, description: chosen.description ?? '', events: [...chosen.events] }))} onSecret={(s) => (setOpen(null), setSecret(s))} onChange={reload} /> : null}
      {form ? <Edit start={form} onClose={() => setForm(null)} onSaved={async (s) => (setForm(null), s && setSecret(s), await reload())} /> : null}
      <Secret value={secret} title={t('secretDialog.secretTitle')} onDone={() => setSecret('')} />
    </>
  );
}

function Edit({ start, onClose, onSaved }: { start: Form; onClose: () => void; onSaved: (secret?: string) => Promise<unknown> }) {
  const { t } = useTranslation('integrations');
  const [f, setF] = useState(start);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const all = f.events.includes('*');
  async function save() {
    if (!f.url.trim()) return setError(t('webhooks.form.needUrl'));
    if (!f.events.length) return setError(t('webhooks.form.needEvents'));
    setBusy(true);
    setError(null);
    try {
      const r = await api<{ secret?: string }>(f.id ? `/webhooks/${f.id}` : '/webhooks', { method: f.id ? 'PATCH' : 'POST', json: { url: f.url.trim(), description: f.description.trim() || undefined, events: f.events } });
      await onSaved(f.id ? undefined : r.secret);
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  }
  return (
    <Sheet visible title={t(f.id ? 'webhooks.edit' : 'webhooks.add')} onClose={onClose} closeLabel={t('close')}>
      <Field label={t('webhooks.form.url')} hint={t('webhooks.form.urlHint')} value={f.url} onChangeText={(url) => setF({ ...f, url })} keyboardType="url" placeholder="https://example.com/hooks/vertex" {...CODE} style={LTR} testID="webhook-url" />
      <Field label={t('webhooks.form.description')} value={f.description} onChangeText={(description) => setF({ ...f, description })} placeholder={t('webhooks.form.descriptionPlaceholder')} maxLength={200} />
      <Section title={t('webhooks.form.events')}>
        <Card>
          <CheckRow on={all} onChange={(on) => setF({ ...f, events: on ? ['*'] : [] })} testID="webhook-all">
            {t('events.all')}
          </CheckRow>
        </Card>
        {all
          ? null
          : EVENT_GROUPS.map((g) => (
              <Card key={g.key} style={{ gap: 2 }}>
                <Text size="sm" tone="muted">
                  {t(`events.groups.${g.key}`)}
                </Text>
                {g.events.map((e) => (
                  <CheckRow key={e} on={f.events.includes(e)} onChange={(on) => setF({ ...f, events: on ? [...f.events, e] : f.events.filter((x) => x !== e) })} testID={`webhook-${e}`}>
                    {eventLabel(t, e)}
                  </CheckRow>
                ))}
              </Card>
            ))}
      </Section>
      {error ? <Notice tone="danger">{error}</Notice> : null}
      <Button label={t('save')} busy={busy} onPress={() => void save()} testID="webhook-save" />
    </Sheet>
  );
}

/** One address: what was sent to it and how it answered, and changing it. */
function One({ endpoint: e, manage, onClose, onEdit, onSecret, onChange }: { endpoint: Endpoint; manage: boolean; onClose: () => void; onEdit: () => void; onSecret: (s: string) => void; onChange: () => Promise<unknown> }) {
  const { t } = useTranslation('integrations');
  const log = useApi<Delivery[]>(`/webhooks/deliveries/log?endpointId=${e.id}`);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState<string | null>(null);
  const run = async (what: string, work: () => Promise<unknown>) => {
    setBusy(what);
    setError(null);
    try {
      await work();
    } catch (x) {
      setError((x as Error).message);
    } finally {
      setBusy('');
    }
  };
  const again = (d: Delivery) =>
    run(d.id, async () => {
      await api(`/webhooks/deliveries/${d.id}/replay`, { method: 'POST' });
      // It is sent behind the answer: a moment, then how it went.
      await new Promise((r) => setTimeout(r, 1500));
      await log.refresh();
    });
  const renew = async () => {
    if (await sure(t('webhooks.rotateTitle'), t('webhooks.rotate'), t('webhooks.rotateBody'))) await run('rotate', async () => onSecret((await api<{ secret: string }>(`/webhooks/${e.id}/rotate-secret`, { method: 'POST' })).secret));
  };
  const remove = async () => {
    if (await sure(t('webhooks.deleteTitle'), t('webhooks.delete'), t('webhooks.deleteBody', { url: e.url }))) await run('delete', async () => (await api(`/webhooks/${e.id}`, { method: 'DELETE' }), onClose(), await onChange()));
  };
  return (
    <Sheet visible title={e.description || t('webhooks.log.title')} onClose={onClose} closeLabel={t('close')}>
      <Text size="sm" tone="muted" selectable style={LTR}>
        {e.url}
      </Text>
      {error ? <Notice tone="danger">{error}</Notice> : null}
      {manage ? (
        <Row gap={10} style={{ flexWrap: 'wrap' }}>
          <Button small kind="secondary" icon="edit" label={t('webhooks.edit')} onPress={onEdit} style={{ flexGrow: 1 }} testID="webhook-edit" />
          <Button small kind="secondary" icon="refresh" label={t('webhooks.rotate')} busy={busy === 'rotate'} onPress={() => void renew()} style={{ flexGrow: 1 }} testID="webhook-rotate" />
        </Row>
      ) : null}
      <Section title={t('webhooks.log.title')}>
        {!log.data && !log.error ? <Ghost height={120} /> : null}
        {log.data && !log.data.length ? <Text tone="muted">{t('webhooks.log.empty')}</Text> : null}
        {log.data?.length ? (
          <Card style={{ gap: 0 }}>
            {log.data.slice(0, 40).map((d, i) => (
              <View key={d.id}>
                {i > 0 && <Divider />}
                <View style={{ paddingVertical: 12, gap: 5 }} testID="delivery">
                  <Row gap={10}>
                    <Text weight="medium" numberOfLines={1} style={{ flex: 1 }}>
                      {eventLabel(t, d.event)}
                    </Text>
                    <Badge label={t(`webhooks.log.status.${d.status}`)} tone={d.status === 'SUCCESS' ? 'success' : d.status === 'FAILED' ? 'danger' : 'neutral'} />
                  </Row>
                  <Text size="sm" tone="muted">
                    {[relative(d.createdAt), d.responseStatus === null ? '' : `HTTP ${d.responseStatus}`, t('webhooks.log.attempts', { count: d.attempts }), d.durationMs === null ? '' : `${number(d.durationMs)} ms`].filter(Boolean).join(' · ')}
                  </Text>
                  {d.error && d.error.trim() !== `HTTP ${d.responseStatus}` ? (
                    <Text size="sm" tone="danger">
                      {d.error}
                    </Text>
                  ) : null}
                  {d.status === 'FAILED' && manage ? <Quiet label={t(busy === d.id ? 'webhooks.log.replaying' : 'webhooks.log.replay')} disabled={!!busy} onPress={() => void again(d)} testID="delivery-again" /> : null}
                </View>
              </View>
            ))}
          </Card>
        ) : null}
      </Section>
      {manage ? <Button kind="danger" icon="trash" label={t('webhooks.delete')} disabled={!!busy} onPress={() => void remove()} testID="webhook-delete" /> : null}
    </Sheet>
  );
}
