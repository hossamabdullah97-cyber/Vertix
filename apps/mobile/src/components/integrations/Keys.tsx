import { useMemo, useState } from 'react';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { api } from '@/lib/api';
import { API_BASE, WEB_BASE } from '@/lib/config';
import { date, relative } from '@/lib/format';
import { sure } from '@/lib/say';
import { useColors } from '@/lib/theme';
import { useApi } from '@/lib/use-api';
import { KEY_DAYS, KEY_ORDER, levelsOf, resourcesOf, scopesOf, type Level } from '@/web/integrations';
import { Choice, Fold, Quiet } from '../studio/parts';
import { Badge, Button, Card, Empty, Field, Ghost, Notice, Row, Segmented, Sheet, Text } from '../ui';
import { iso, LTR, Secret, Section } from './shared';
import * as WebBrowser from 'expo-web-browser';

interface ApiKey {
  id: string;
  name: string;
  keyHint: string;
  scopes: string[];
  lastUsedAt: string | null;
  expiresAt: string | null;
  revoked: boolean;
  createdBy: string | null;
  createdAt: string;
}

/** Keys that let other software in, each with only what it was given. */
export function Keys() {
  const { t } = useTranslation('integrations');
  const c = useColors();
  const keys = useApi<ApiKey[]>('/api-keys');
  const scopes = useApi<{ scopes: string[] }>('/api-keys/scopes');
  const [making, setMaking] = useState(false);
  const [secret, setSecret] = useState('');
  const [busy, setBusy] = useState('');
  const [error, setError] = useState<string | null>(null);
  const expired = (k: ApiKey) => !!k.expiresAt && new Date(k.expiresAt).getTime() < Date.now();
  const reach = (k: ApiKey) =>
    Object.entries(levelsOf(k.scopes))
      .sort(([a], [b]) => KEY_ORDER.indexOf(a) - KEY_ORDER.indexOf(b))
      .map(([r, l]) => `${t(`keys.resources.${r}`, { defaultValue: r })}: ${t(`keys.levels.${l}`)}`);
  async function act(k: ApiKey, kind: 'rotate' | 'revoke' | 'delete') {
    if (!(await sure(t(`keys.${kind}Title`, { name: k.name }), t(`keys.${kind}`), t(`keys.${kind}Body`)))) return;
    setBusy(k.id);
    setError(null);
    try {
      if (kind === 'rotate') setSecret((await api<{ key: string }>(`/api-keys/${k.id}/rotate`, { method: 'POST' })).key);
      else if (kind === 'revoke') await api(`/api-keys/${k.id}/revoke`, { method: 'POST' });
      else await api(`/api-keys/${k.id}`, { method: 'DELETE' });
      await keys.refresh();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy('');
    }
  }
  return (
    <>
      <Text tone="muted">{t('keys.intro')}</Text>
      {error || (keys.error && !keys.data) ? <Notice tone="danger">{error ?? keys.error}</Notice> : null}
      {!keys.data && !keys.error ? <Ghost height={120} /> : null}
      {keys.data && !keys.data.length ? <Empty icon="lock" title={t('keys.emptyTitle')} body={t('keys.emptyBody')} /> : null}
      {keys.data ? <Button label={t('keys.new')} icon="plus" onPress={() => setMaking(true)} testID="key-new" /> : null}
      {(keys.data ?? []).map((k) => {
        const dead = k.revoked || expired(k);
        return (
          <Card key={k.id} style={{ gap: 12 }}>
            <View style={{ gap: 3 }} testID="api-key">
              <Row gap={10}>
                <Text weight="semibold" tone={dead ? 'muted' : undefined} numberOfLines={1} style={{ flex: 1 }}>
                  {k.name}
                </Text>
                {dead ? <Badge label={t(k.revoked ? 'keys.status.revoked' : 'keys.status.expired')} tone={k.revoked ? 'neutral' : 'warning'} /> : null}
              </Row>
              <Text size="sm" tone="muted" style={LTR}>
                {k.keyHint}
              </Text>
              <Text size="sm" tone="muted">
                {[k.createdBy ? t('keys.createdBy', { name: iso(k.createdBy), date: iso(date(k.createdAt)) }) : date(k.createdAt), k.expiresAt && !dead ? t('keys.expires', { date: iso(date(k.expiresAt)) }) : '', `${t('keys.columns.lastUsed')}: ${k.lastUsedAt ? relative(k.lastUsedAt) : t('never')}`].filter(Boolean).join(' · ')}
              </Text>
            </View>
            <Row gap={7} style={{ flexWrap: 'wrap' }}>
              {reach(k).map((x) => (
                <Badge key={x} label={x} />
              ))}
            </Row>
            <Row gap={10}>
              {dead ? (
                <Button small kind="danger" label={t('keys.delete')} disabled={!!busy} onPress={() => void act(k, 'delete')} style={{ flex: 1 }} testID="key-delete" />
              ) : (
                <>
                  <Button small kind="secondary" label={t('keys.rotate')} disabled={!!busy} onPress={() => void act(k, 'rotate')} style={{ flex: 1 }} testID="key-rotate" />
                  <Button small kind="danger" label={t('keys.revoke')} disabled={!!busy} onPress={() => void act(k, 'revoke')} style={{ flex: 1 }} testID="key-revoke" />
                </>
              )}
            </Row>
          </Card>
        );
      })}
      <Fold title={t('keys.use.title')} icon="file-text">
        <Text tone="muted">{t('keys.use.body')}</Text>
        <View style={{ borderRadius: 14, backgroundColor: c.canvas, padding: 14, marginVertical: 10 }}>
          <Text size="xs" selectable style={LTR}>
            {`curl ${API_BASE}/cards \\\n  -H "Authorization: Bearer <your key>"`}
          </Text>
        </View>
        <Quiet label={t('keys.docs')} onPress={() => void WebBrowser.openBrowserAsync(`${WEB_BASE}/developers#auth`)} />
      </Fold>
      {making ? <Make scopes={scopes.data?.scopes ?? []} onClose={() => setMaking(false)} onMade={async (key) => (setMaking(false), setSecret(key), await keys.refresh())} /> : null}
      <Secret value={secret} title={t('secretDialog.keyTitle')} onDone={() => setSecret('')} />
    </>
  );
}

function Make({ scopes, onClose, onMade }: { scopes: string[]; onClose: () => void; onMade: (key: string) => Promise<unknown> }) {
  const { t } = useTranslation('integrations');
  const [name, setName] = useState('');
  const [levels, setLevels] = useState<Record<string, Level>>({});
  const [days, setDays] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const resources = useMemo(() => resourcesOf(scopes), [scopes]);
  async function save() {
    const chosen = scopesOf(levels, scopes);
    if (!name.trim()) return setError(t('keys.form.needName'));
    if (!chosen.length) return setError(t('keys.form.needAccess'));
    setBusy(true);
    setError(null);
    try {
      const { key } = await api<{ key: string }>('/api-keys', { method: 'POST', json: { name: name.trim(), scopes: chosen, expiresAt: days ? new Date(Date.now() + days * 86_400_000).toISOString() : null } });
      await onMade(key);
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  }
  return (
    <Sheet visible title={t('keys.new')} onClose={onClose} closeLabel={t('close')}>
      <Field label={t('keys.form.name')} value={name} onChangeText={setName} placeholder={t('keys.form.namePlaceholder')} maxLength={120} testID="key-name" />
      <Section title={t('keys.form.access')}>
        {resources.map((r) => (
          <Card key={r.key} style={{ gap: 10 }}>
            <Text weight="medium">{t(`keys.resources.${r.key}`, { defaultValue: r.key })}</Text>
            <Segmented<Level> value={levels[r.key] ?? 'none'} onChange={(l) => setLevels((x) => ({ ...x, [r.key]: l }))} options={r.levels.map((l) => ({ value: l, label: t(`keys.levels.${l}`) }))} />
          </Card>
        ))}
      </Section>
      <Choice label={t('keys.form.expires')} value={days} onChange={setDays} options={KEY_DAYS.map((d) => ({ value: d, label: d === 0 ? t('keys.form.never') : d === 365 ? t('keys.form.year') : t('keys.form.days', { count: d }) }))} testID="key-days" />
      {error ? <Notice tone="danger">{error}</Notice> : null}
      <Button label={t('keys.new')} busy={busy} onPress={() => void save()} testID="key-save" />
    </Sheet>
  );
}
