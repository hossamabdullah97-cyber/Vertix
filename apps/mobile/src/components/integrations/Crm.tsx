import { useCallback, useEffect, useState } from 'react';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { api } from '@/lib/api';
import { relative } from '@/lib/format';
import { useColors } from '@/lib/theme';
import type { Provider } from '@/web/integrations';
import { Quiet } from '../studio/parts';
import { Button, Card, Divider, Field, Ghost, Notice, Row, Text, ToggleRow } from '../ui';
import { CODE, CopyField, iso, LTR, PickOne, Section, type Said } from './shared';

/** The company's own app on the other side, for those that let one be used. */
export function OwnApp({ app, onSaved, onRemove }: { app: Provider; onSaved: () => Promise<unknown>; onRemove: () => Promise<unknown> }) {
  const { t } = useTranslation('integrations');
  const [info, setInfo] = useState<{ configured: boolean; clientId: string | null; redirectUri: string } | null>(null);
  const [clientId, setClientId] = useState('');
  const [secret, setSecret] = useState('');
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState<Said>(null);
  useEffect(() => {
    api<NonNullable<typeof info>>(`/integrations/${app.key}/oauth-app`).then((r) => (setInfo(r), setClientId(r.clientId ?? '')), () => undefined);
  }, [app.key, app.oauthAppConfigured]);
  async function save() {
    if (!clientId.trim() || !secret.trim()) return setSaid({ tone: 'danger', text: t('apps.ownApp.both') });
    setBusy(true);
    setSaid(null);
    try {
      await api(`/integrations/${app.key}/oauth-app`, { method: 'PUT', json: { clientId: clientId.trim(), clientSecret: secret.trim() } });
      setSecret('');
      setSaid({ tone: 'success', text: t('apps.ownApp.saved') });
      await onSaved();
    } catch (e) {
      setSaid({ tone: 'danger', text: (e as Error).message });
    } finally {
      setBusy(false);
    }
  }
  return (
    <Section title={t('apps.ownApp.title', { name: app.name })} hint={t('apps.ownApp.body', { name: app.name })}>
      {info ? (
        <View style={{ gap: 6 }}>
          <Text size="sm" weight="medium">
            {t('apps.ownApp.redirect')}
          </Text>
          <CopyField value={info.redirectUri} />
        </View>
      ) : null}
      <Field label={t('apps.ownApp.clientId')} value={clientId} onChangeText={setClientId} {...CODE} style={LTR} testID="own-id" />
      <Field label={t('apps.ownApp.clientSecret')} value={secret} onChangeText={setSecret} secureTextEntry hint={info?.configured ? t('apps.ownApp.secretKept') : undefined} {...CODE} testID="own-secret" />
      {said ? <Notice tone={said.tone}>{said.text}</Notice> : null}
      <Button label={t('save')} kind="secondary" busy={busy} onPress={() => void save()} testID="own-save" />
      {info?.configured ? <Quiet label={t('apps.ownApp.remove')} tone="danger" onPress={() => void onRemove()} /> : null}
    </Section>
  );
}

interface Config {
  syncEnabled: boolean;
  fieldMapping: Record<string, string>;
  /** Mailchimp: the audience leads join. */
  listId?: string | null;
  listName?: string | null;
}
interface Sent {
  id: string;
  externalId: string | null;
  status: string;
  error: string | null;
  syncedAt: string;
}

/** Sending leads to a joined CRM: on or off, which field goes where, and the latest. */
export function CrmSync({ app, name, manage }: { app: string; name: string; manage: boolean }) {
  const { t } = useTranslation('integrations');
  const c = useColors();
  const [cfg, setCfg] = useState<Config | null>(null);
  const [fields, setFields] = useState<string[]>([]);
  const [map, setMap] = useState<Record<string, string>>({});
  const [sent, setSent] = useState<Sent[]>([]);
  const [lists, setLists] = useState<{ id: string; name: string }[] | null>(null);
  const [busy, setBusy] = useState('');
  const [said, setSaid] = useState<Said>(null);
  const path = `/integrations/${app}`;
  const take = (x: Config) => (setCfg(x), setMap(x.fieldMapping));
  const run = async (what: string, work: () => Promise<unknown>) => {
    setBusy(what);
    setSaid(null);
    try {
      await work();
    } catch (e) {
      setSaid({ tone: 'danger', text: (e as Error).message });
    } finally {
      setBusy('');
    }
  };
  const load = useCallback(async () => {
    const [r, records] = await Promise.all([api<{ config: Config; meta: { vertexFields: string[] } }>(`${path}/sync-config`), api<Sent[]>(`${path}/sync-records`).catch(() => [])]);
    setFields(r.meta.vertexFields);
    take(r.config);
    setSent(records);
  }, [path]);
  useEffect(() => {
    void run('', load);
  }, [load]);
  const put = (json: Partial<Config>) => run('save', async () => take(await api<Config>(`${path}/sync-config`, { method: 'PUT', json })));
  const now = () =>
    run('sync', async () => {
      const r = await api<{ synced: number; failed: number; skipped?: number }>(`${path}/sync`, { method: 'POST' });
      await load();
      setSaid({ tone: r.failed ? 'danger' : 'success', text: t(r.skipped ? 'apps.sync.resultSkipped' : 'apps.sync.result', { ...r }) });
    });
  if (!cfg) return said ? <Notice tone={said.tone}>{said.text}</Notice> : <Ghost height={200} />;
  const listed = 'listId' in cfg;
  const waits = listed && !cfg.listId;
  const changed = fields.some((f) => (map[f] ?? '').trim() !== (cfg.fieldMapping[f] ?? ''));
  return (
    <Section title={t('apps.sync.title', { name })}>
      {said ? <Notice tone={said.tone}>{said.text}</Notice> : null}
      {listed ? (
        <Card style={{ gap: 4 }}>
          <Text tone={cfg.listName ? undefined : 'muted'}>{cfg.listName ? t('apps.audience.addsTo', { list: iso(cfg.listName) }) : t('apps.sync.chooseAudience')}</Text>
          {manage && !lists ? <Quiet label={t(cfg.listName ? 'apps.audience.change' : 'apps.sync.choose')} disabled={!!busy} onPress={() => void run('lists', async () => setLists(await api(`${path}/sync-lists`)))} /> : null}
        </Card>
      ) : null}
      {lists ? lists.length ? <PickOne items={lists} value={cfg.listId ?? null} onPick={(listId) => void put({ listId }).then(() => setLists(null))} /> : <Notice>{t('apps.audience.noLists')}</Notice> : null}
      <Card>
        <ToggleRow title={t('apps.sync.auto')} value={cfg.syncEnabled} disabled={!manage || waits || !!busy} onChange={(syncEnabled) => void put({ syncEnabled })} testID="sync-auto" />
      </Card>
      <Section title={t('apps.sync.mapping')} hint={t('apps.sync.mappingHint', { name })}>
        {fields.map((f) => (
          <Field key={f} label={t(`apps.sync.fields.${f}`, { defaultValue: f })} value={map[f] ?? ''} editable={manage} onChangeText={(v) => setMap((m) => ({ ...m, [f]: v }))} placeholder={t('apps.sync.notMapped')} {...CODE} style={LTR} />
        ))}
        {changed ? <Button label={t('save')} busy={busy === 'save'} onPress={() => void put({ fieldMapping: Object.fromEntries(fields.flatMap((f) => ((map[f] ?? '').trim() ? [[f, map[f]!.trim()]] : []))) })} testID="sync-save" /> : null}
      </Section>
      {manage ? <Button kind="secondary" icon="refresh" label={t('apps.sync.now')} busy={busy === 'sync'} disabled={waits || !!busy} onPress={() => void now()} testID="sync-now" /> : null}
      <Section title={t('apps.sync.recent')}>
        {sent.length ? (
          <Card style={{ gap: 0 }}>
            {sent.slice(0, 8).map((r, i) => (
              <View key={r.id}>
                {i > 0 && <Divider />}
                <Row gap={10} style={{ minHeight: 46 }}>
                  <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: r.status === 'SYNCED' ? c.success : r.status === 'SKIPPED' ? c.warning : c.danger }} />
                  <Text size="sm" tone="muted" numberOfLines={1} style={{ flex: 1 }}>
                    {r.status === 'SKIPPED' ? t('apps.sync.noEmail') : (r.externalId ?? r.error ?? '—')}
                  </Text>
                  <Text size="sm" tone="muted">
                    {relative(r.syncedAt)}
                  </Text>
                </Row>
              </View>
            ))}
          </Card>
        ) : (
          <Text size="sm" tone="muted">
            {t('apps.sync.none')}
          </Text>
        )}
      </Section>
    </Section>
  );
}
