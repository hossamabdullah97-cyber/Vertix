import { useEffect, useState } from 'react';
import { Linking, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { api } from '@/lib/api';
import { number } from '@/lib/format';
import { KEY_PAGE } from '@/web/integrations';
import { Quiet } from '../studio/parts';
import { Button, Card, Field, Ghost, Notice, Row, Text, ToggleRow } from '../ui';
import { CODE, iso, LTR, PickOne, Section, type Said } from './shared';

interface List {
  id: string;
  name: string;
}
interface Settings {
  listId: string | null;
  listName: string | null;
  autoSync: boolean;
  sent: { synced: number; failed: number; skipped: number };
}

/** Joining an email tool: its key (and ActiveCampaign's address), then the list leads go to. */
export function AudienceSetup({ app, name, onDone }: { app: string; name: string; onDone: () => Promise<unknown> }) {
  const { t } = useTranslation('integrations');
  const ac = app === 'activecampaign';
  const [apiKey, setApiKey] = useState('');
  const [accountUrl, setAccountUrl] = useState('');
  const [account, setAccount] = useState<string | null>(null);
  const [lists, setLists] = useState<List[]>([]);
  const [listId, setListId] = useState('');
  const [autoSync, setAutoSync] = useState(true);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState<string | null>(null);
  const creds = { apiKey: apiKey.trim(), ...(ac ? { accountUrl: accountUrl.trim() } : {}) };
  const run = async (what: string, work: () => Promise<unknown>) => {
    setBusy(what);
    setError(null);
    try {
      await work();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy('');
    }
  };
  const check = () =>
    run('check', async () => {
      const r = await api<{ account: string; lists: List[] }>(`/integrations/${app}/audience/check`, { method: 'POST', json: creds });
      setAccount(r.account);
      setLists(r.lists);
      setListId((id) => (r.lists.some((l) => l.id === id) ? id : (r.lists[0]?.id ?? '')));
    });
  const connect = () =>
    run('connect', async () => {
      await api(`/integrations/${app}/audience`, { method: 'PUT', json: { ...creds, listId, autoSync } });
      await onDone();
    });
  return (
    <Section title={t('apps.audience.setUp', { name })}>
      {error ? <Notice tone="danger">{error}</Notice> : null}
      <Text>{t(`apps.audience.where.${app}`)}</Text>
      {KEY_PAGE[app] ? <Button small kind="secondary" icon="external-link" label={t('apps.audience.openKeys', { name })} onPress={() => void Linking.openURL(KEY_PAGE[app]!)} /> : null}
      {ac ? <Field label={t('apps.audience.accountUrl')} value={accountUrl} onChangeText={setAccountUrl} keyboardType="url" placeholder="https://youraccount.api-us1.com" {...CODE} style={LTR} /> : null}
      <Field label={t('apps.audience.key')} hint={t('apps.audience.keyHint')} value={apiKey} onChangeText={setApiKey} secureTextEntry {...CODE} testID="audience-key" />
      <Button kind="secondary" label={t(account ? 'apps.audience.recheck' : 'apps.audience.check')} busy={busy === 'check'} disabled={!creds.apiKey || (ac && !accountUrl.trim()) || !!busy} onPress={() => void check()} testID="audience-check" />
      {account !== null ? (
        <>
          <Notice tone="success">{t('apps.audience.account', { account: iso(account) })}</Notice>
          {lists.length ? (
            <>
              <Section title={t('apps.audience.list')}>
                <PickOne items={lists} value={listId} onPick={setListId} />
              </Section>
              <Card>
                <ToggleRow title={t('apps.audience.autoSync')} value={autoSync} onChange={setAutoSync} />
              </Card>
              <Text size="sm" tone="muted">
                {t('apps.audience.consent')}
              </Text>
              <Button label={t('apps.audience.connect')} icon="link" busy={busy === 'connect'} disabled={!listId || !!busy} onPress={() => void connect()} testID="audience-connect" />
            </>
          ) : (
            <Notice>{t('apps.audience.noLists')}</Notice>
          )}
        </>
      ) : null}
    </Section>
  );
}

/** A joined email tool: its list, new leads on or off, the recent ones, and how it went. */
export function AudienceSettings({ app, manage, onChange }: { app: string; manage: boolean; onChange: () => Promise<unknown> }) {
  const { t } = useTranslation('integrations');
  const [s, setS] = useState<Settings | null>(null);
  const [lists, setLists] = useState<List[] | null>(null);
  const [busy, setBusy] = useState('');
  const [said, setSaid] = useState<Said>(null);
  const path = `/integrations/${app}/audience`;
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
  useEffect(() => {
    void run('', async () => setS(await api<Settings>(path)));
  }, [path]);
  const save = (json: { listId?: string; autoSync?: boolean }) => run('save', async () => (setS(await api<Settings>(path, { method: 'PATCH', json })), setLists(null)));
  const recent = () =>
    run('sync', async () => {
      const r = await api<Settings['sent']>(`${path}/sync`, { method: 'POST' });
      setS(await api<Settings>(path));
      setSaid({ tone: r.failed ? 'danger' : 'success', text: t('apps.audience.synced', { ...r }) });
      await onChange();
    });
  return (
    <Section title={t('apps.audience.settings')}>
      {said ? <Notice tone={said.tone}>{said.text}</Notice> : null}
      {!s ? (
        said ? null : <Ghost height={180} />
      ) : (
        <>
          <Card style={{ gap: 4 }}>
            <Text>{t('apps.audience.addsTo', { list: iso(s.listName ?? '—') })}</Text>
            {manage && !lists ? <Quiet label={t('apps.audience.change')} disabled={!!busy} onPress={() => void run('lists', async () => setLists(await api<List[]>(`${path}/lists`)))} /> : null}
          </Card>
          {lists ? <PickOne items={lists} value={s.listId} onPick={(listId) => void save({ listId })} /> : null}
          <Card>
            <ToggleRow title={t('apps.audience.autoSync')} value={s.autoSync} disabled={!manage || !!busy} onChange={(autoSync) => void save({ autoSync })} />
          </Card>
          <Row gap={10}>
            {(['synced', 'skipped', 'failed'] as const).map((k) => (
              <Card key={k} style={{ flex: 1, paddingVertical: 13 }}>
                <View>
                  <Text size="xl" weight="bold">
                    {number(s.sent[k])}
                  </Text>
                  <Text size="sm" tone="muted">
                    {t(`apps.audience.counts.${k}`)}
                  </Text>
                </View>
              </Card>
            ))}
          </Row>
          {s.sent.skipped ? (
            <Text size="sm" tone="muted">
              {t('apps.audience.skippedWhy')}
            </Text>
          ) : null}
          {manage ? <Button kind="secondary" icon="refresh" label={t('apps.audience.syncRecent')} busy={busy === 'sync'} disabled={!!busy} onPress={() => void recent()} /> : null}
        </>
      )}
    </Section>
  );
}
