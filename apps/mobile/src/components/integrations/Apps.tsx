import { useEffect, useMemo, useState } from 'react';
import { Platform, ScrollView, View } from 'react-native';
import * as WebBrowser from 'expo-web-browser';
import type { TFunction } from 'i18next';
import { useTranslation } from 'react-i18next';
import { api } from '@/lib/api';
import { relative } from '@/lib/format';
import { sure } from '@/lib/say';
import { useColors } from '@/lib/theme';
import { useApi } from '@/lib/use-api';
import { textOn } from '@/web/color';
import { AUDIENCE_APPS, BRAND, CHANNEL_APPS, RANK, stateOf, VIA_AUTOMATION, VIA_WEBHOOK, type AppState, type Provider } from '@/web/integrations';
import { Word } from '../studio/parts';
import { Button, Card, Divider, Empty, Field, Ghost, Icon, ListItem, Notice, Row, SearchField, SectionTitle, Sheet, Text } from '../ui';
import { AudienceSettings, AudienceSetup } from './Audience';
import { ChannelSettings, ChannelSetup } from './Channel';
import { CrmSync, OwnApp } from './Crm';
import { CODE, iso, LTR, Section, type Handoff } from './shared';
import { Zapier } from './Zapier';

/** Where the server sends the browser back to, once the other side has agreed. */
const RETURN = 'vertexconnect://company/integrations';

/** The other software the company can join: what is connected first, then the rest by what it is for. */
export function Apps({ manage, connected, failed, onHandOff }: { manage: boolean; connected?: string; failed?: string; onHandOff: (h: Handoff) => void }) {
  const { t } = useTranslation('integrations');
  const list = useApi<Provider[]>('/integrations');
  const meta = useApi<{ categories: Record<string, string> }>('/integrations/providers');
  const [q, setQ] = useState('');
  const [cat, setCat] = useState('all');
  const [open, setOpen] = useState<string | null>(null);
  const [back, setBack] = useState<{ connected?: string; error?: string }>({ connected, error: failed });
  useEffect(() => {
    if (connected || failed) setBack({ connected, error: failed });
  }, [connected, failed]);

  const all = useMemo(() => [...(list.data ?? [])].sort((a, b) => RANK[stateOf(a)] - RANK[stateOf(b)] || Number(!!b.popular) - Number(!!a.popular) || a.name.localeCompare(b.name)), [list.data]);
  const about = (p: Provider) => t(`apps.descriptions.${p.key}`, { defaultValue: p.description });
  const word = q.trim().toLowerCase();
  const shown = all.filter((p) => (cat === 'all' || p.category === cat) && (!word || `${p.name} ${about(p)}`.toLowerCase().includes(word)));
  const live = cat === 'all' && !word ? shown.filter((p) => RANK[stateOf(p)] <= 1) : [];
  const categories = Object.keys(meta.data?.categories ?? {}).filter((x) => all.some((p) => p.category === x));
  const groups = [{ key: '', items: live }, ...(categories.length ? categories : [...new Set(all.map((p) => p.category))]).map((k) => ({ key: k, items: shown.filter((p) => p.category === k && !live.includes(p)) }))].filter((g) => g.items.length);
  const app = all.find((p) => p.key === open) ?? null;

  return (
    <>
      {back.connected ? <Notice tone="success">{t('apps.returned.connected', { name: iso(all.find((p) => p.key === back.connected)?.name ?? back.connected) })}</Notice> : back.error ? <Notice tone="danger">{t('apps.returned.failed', { error: iso(back.error) })}</Notice> : null}
      {list.error && !list.data ? <Notice tone="danger">{list.error}</Notice> : null}
      <SearchField value={q} onChange={setQ} label={t('apps.search')} testID="apps-search" />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0, marginHorizontal: -18 }} contentContainerStyle={{ gap: 8, paddingHorizontal: 18, paddingVertical: 2 }}>
        {['all', ...categories].map((x) => (
          <Word key={x} on={cat === x} onPick={() => setCat(x)} testID={`apps-in-${x}`}>
            {t(`categories.${x}`, { defaultValue: x })}
          </Word>
        ))}
      </ScrollView>
      {!list.data && !list.error ? [0, 1, 2, 3].map((i) => <Ghost key={i} height={72} />) : null}
      {list.data && !shown.length ? <Empty icon="search" title={t('apps.noMatch', { q: iso(q.trim()) })} /> : null}
      {groups.map((g) => (
        <View key={g.key || 'live'} style={{ gap: 10 }}>
          <SectionTitle>{g.key ? t(`categories.${g.key}`, { defaultValue: g.key }) : t('apps.connected')}</SectionTitle>
          <Card padded={false}>
            {g.items.map((p, i) => (
              <View key={p.key}>
                {i > 0 && <Divider />}
                <ListItem title={p.name} subtitle={quiet(p) ? `${about(p)}\n${stateWord(t, stateOf(p))}` : about(p)} subtitleLines={quiet(p) ? 4 : 3} leading={<AppMark app={p} />} trailing={quiet(p) ? undefined : <Standing state={stateOf(p)} />} onPress={() => setOpen(p.key)} testID={`app-${p.key}`} />
              </View>
            ))}
          </Card>
        </View>
      ))}
      {app ? <AppSheet key={app.key} app={app} about={about(app)} manage={manage} onClose={() => setOpen(null)} onChange={list.refresh} onBack={setBack} onHandOff={(h) => (setOpen(null), onHandOff(h))} /> : null}
    </>
  );
}

function AppMark({ app, size = 44 }: { app: Provider; size?: number }) {
  const bg = BRAND[app.key] ?? '#64748b';
  return (
    <View style={{ width: size, height: size, borderRadius: size * 0.32, backgroundColor: bg, alignItems: 'center', justifyContent: 'center' }} importantForAccessibility="no-hide-descendants">
      <Text weight="bold" style={{ color: textOn(bg), fontSize: size * 0.42, lineHeight: size * 0.62 }}>
        {app.name.charAt(0).toUpperCase()}
      </Text>
    </View>
  );
}

/** Nothing to press yet: said under the app's words, which then have the whole line. */
const quiet = (p: Provider) => ['soon', 'ownApp'].includes(stateOf(p));
const stateWord = (t: TFunction, state: AppState) => t(state === 'ownApp' ? 'translation:tools.ownApp' : `apps.state.${state}`);

/** How an app stands: said for those that work or need looking at, quiet for the rest. */
function Standing({ state }: { state: AppState }) {
  const { t } = useTranslation('integrations');
  const c = useColors();
  const color = state === 'connected' ? c.success : state === 'attention' ? c.warning : state === 'ready' ? c.accentText : c.faint;
  return (
    <Row gap={6} style={{ maxWidth: 124 }}>
      {state === 'connected' || state === 'attention' ? <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: color }} /> : null}
      <Text size="sm" weight="medium" numberOfLines={2} style={{ color, flexShrink: 1 }}>
        {stateWord(t, state)}
      </Text>
    </Row>
  );
}

function AppSheet({ app, about, manage, onClose, onChange, onBack, onHandOff }: { app: Provider; about: string; manage: boolean; onClose: () => void; onChange: () => Promise<unknown>; onBack: (r: { connected?: string; error?: string }) => void; onHandOff: (h: Handoff) => void }) {
  const { t } = useTranslation('integrations');
  const c = useColors();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [environment, setEnvironment] = useState('');
  const state = stateOf(app);
  const conn = app.connection;
  const channel = CHANNEL_APPS.has(app.key);
  const audience = AUDIENCE_APPS.has(app.key);
  const zapier = app.key === 'zapier';
  // Set up here with a key or an address, not by agreeing on the other side's page.
  const keyed = channel || audience || zapier;
  const on = state === 'connected' || state === 'attention';
  const dynamics = app.key === 'dynamics';

  async function connect() {
    setBusy(true);
    setError(null);
    try {
      const { url } = await api<{ url: string }>(`/integrations/${app.key}/authorize?app=1${dynamics ? `&environment=${encodeURIComponent(environment.trim())}` : ''}`);
      if (Platform.OS === 'web') return void window.open(url, '_blank');
      // Agreed to in the phone's browser over the app, which closes by itself after.
      const r = await WebBrowser.openAuthSessionAsync(url, RETURN);
      await onChange();
      if (r.type !== 'success') return;
      const said = new URL(r.url).searchParams;
      onBack({ connected: said.get('connected') ?? undefined, error: said.get('error') ?? undefined });
      onClose();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function take(path: string, method: 'POST' | 'DELETE', words: 'apps.disconnect' | 'apps.ownApp.remove', title: string, body: string) {
    if (!(await sure(t(title, { name: app.name }), t(words), t(body, { name: app.name })))) return;
    setError(null);
    try {
      await api(`/integrations/${app.key}/${path}`, { method });
      await onChange();
    } catch (e) {
      setError((e as Error).message);
    }
  }

  return (
    <Sheet visible title={app.name} onClose={onClose} closeLabel={t('close')}>
      <Row gap={14} align="flex-start">
        <AppMark app={app} size={56} />
        <View style={{ flex: 1, gap: 4 }}>
          <Text size="sm" tone="muted">
            {t(`categories.${app.category}`, { defaultValue: app.category })}
          </Text>
          <Text>{about}</Text>
        </View>
      </Row>
      {error ? <Notice tone="danger">{error}</Notice> : null}
      {on ? (
        <Card style={{ gap: 6 }}>
          <Row gap={9}>
            <View style={{ width: 9, height: 9, borderRadius: 5, backgroundColor: state === 'connected' ? c.success : c.warning }} />
            <Text weight="semibold" style={{ flex: 1 }} testID="app-state">
              {conn?.account ? t(channel ? 'apps.channel.postsTo' : 'apps.account', { account: iso(conn.account) }) : t(`apps.state.${state}`)}
            </Text>
          </Row>
          {conn?.lastSyncAt ? (
            <Text size="sm" tone="muted">
              {t(channel ? 'apps.channel.lastSent' : 'apps.lastSync', { time: relative(conn.lastSyncAt) })}
            </Text>
          ) : null}
          {conn?.status === 'REQUIRES_REAUTH' ? <Text size="sm" tone="warning">{t('apps.expired')}</Text> : null}
          {conn?.lastError ? <Text size="sm" tone="danger">{conn.lastError}</Text> : null}
        </Card>
      ) : null}

      {state === 'soon' || state === 'ownApp' ? (
        <Card style={{ gap: 12 }}>
          <Text tone="muted">{t('apps.soonBody', { name: app.name })}</Text>
          {VIA_WEBHOOK.has(app.key) ? (
            <>
              <Text tone="muted">{t('apps.viaWebhook', { name: app.name })}</Text>
              {manage ? <Button small kind="secondary" icon="send" label={t('apps.addWebhook')} onPress={() => onHandOff({ kind: 'webhook' })} testID="app-to-webhook" /> : null}
            </>
          ) : null}
          {VIA_AUTOMATION[app.key] ? (
            <>
              <Text tone="muted">{t('apps.viaAutomation', { name: app.name })}</Text>
              {manage ? <Button small kind="secondary" icon="bolt" label={t('apps.createAutomation')} onPress={() => onHandOff({ kind: 'automation', template: VIA_AUTOMATION[app.key]! })} testID="app-to-automation" /> : null}
            </>
          ) : null}
        </Card>
      ) : null}

      {dynamics && manage && (state === 'ready' || state === 'attention') ? (
        <Section title={t('apps.dynamics.title')} hint={t('apps.dynamics.hint')}>
          <Field label={t('apps.dynamics.address')} value={environment} onChangeText={setEnvironment} keyboardType="url" placeholder="https://yourorg.crm4.dynamics.com" {...CODE} style={LTR} />
        </Section>
      ) : null}
      {manage && !keyed && (state === 'ready' || state === 'attention') ? <Button label={t(state === 'attention' ? 'apps.reconnect' : 'apps.connect')} icon="link" busy={busy} disabled={dynamics && !environment.trim()} onPress={() => void connect()} testID="app-connect" /> : null}

      {channel && state === 'connected' ? <ChannelSettings app={app.key} manage={manage} onChange={onChange} /> : null}
      {channel && manage && state !== 'connected' && state !== 'soon' ? <ChannelSetup app={app.key} name={app.name} onDone={onChange} /> : null}
      {audience && state === 'connected' ? <AudienceSettings app={app.key} manage={manage} onChange={onChange} /> : null}
      {audience && manage && state !== 'connected' && state !== 'soon' ? <AudienceSetup app={app.key} name={app.name} onDone={onChange} /> : null}
      {zapier && manage ? <Zapier onChange={onChange} onKeys={() => onHandOff({ kind: 'keys' })} /> : null}
      {app.crmSyncable && state === 'connected' ? <CrmSync app={app.key} name={app.name} manage={manage} /> : null}

      {dynamics && manage && state === 'ownApp' ? <Notice>{t('apps.dynamics.azure')}</Notice> : null}
      {app.supportsOAuth && manage && state !== 'connected' ? <OwnApp app={app} onSaved={onChange} onRemove={() => take('oauth-app', 'DELETE', 'apps.ownApp.remove', 'apps.ownApp.removeTitle', 'apps.ownApp.removeBody')} /> : null}
      <Section title={t('apps.access')}>
        <Card style={{ gap: 10 }}>
          {app.scopes.map((s) => (
            <Row key={s} gap={11}>
              <Icon name="check" size={16} color={c.accentText} />
              <Text>{t(`apps.scopes.${s}`, { defaultValue: s })}</Text>
            </Row>
          ))}
        </Card>
      </Section>
      {on && manage && !zapier ? <Button label={t('apps.disconnect')} kind="danger" onPress={() => void take('disconnect', 'POST', 'apps.disconnect', 'apps.disconnectTitle', 'apps.disconnectBody')} testID="app-disconnect" /> : null}
    </Sheet>
  );
}
