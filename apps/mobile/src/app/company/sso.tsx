import { useEffect, useState, type ReactNode } from 'react';
import { View } from 'react-native';
import { router, Stack } from 'expo-router';
import * as Clipboard from 'expo-clipboard';
import { useTranslation } from 'react-i18next';
import { Choice, Quiet, Word } from '@/components/studio/parts';
import { toast } from '@/components/Toast';
import { Badge, Button, Card, Field, LoadingPage, Notice, Row, Screen, Text, ToggleRow } from '@/components/ui';
import { api } from '@/lib/api';
import { ltr } from '@/lib/card-editor';
import { date } from '@/lib/format';
import { useReturn } from '@/lib/leads';
import { sure } from '@/lib/say';
import { useColors } from '@/lib/theme';
import { useApi } from '@/lib/use-api';
import type { SsoProvider, SsoView } from '@/web/shared';

const PROVIDERS: SsoProvider[] = ['GOOGLE', 'MICROSOFT', 'OIDC'];
const CODE = { autoCapitalize: 'none', autoCorrect: false, spellCheck: false, style: { textAlign: 'left' } } as const;

/** A company's own sign-in, in the order it is set up: its domain, its app, a try, and who it is for (apps/web/components/workspace/SsoSettings.tsx). */
export default function Sso() {
  const { t } = useTranslation('organizations');
  const sso = useApi<SsoView>('/orgs/sso');
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [domain, setDomain] = useState('');
  const [form, setForm] = useState({ provider: 'GOOGLE' as SsoProvider, tenantId: '', issuer: '', clientId: '', clientSecret: '' });
  const c = sso.data?.connection ?? null;
  const loaded = !!sso.data;
  // What is kept, once; after that the form is the person's.
  useEffect(() => {
    if (c) setForm({ provider: c.provider, tenantId: c.tenantId ?? '', issuer: c.provider === 'OIDC' ? c.issuer : '', clientId: c.clientId, clientSecret: '' });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loaded]);
  // Back from trying it on the website: whether it worked.
  useReturn(sso.refresh);

  async function run(key: string, path: string, init: { method: 'POST' | 'PUT' | 'PATCH' | 'DELETE'; json?: unknown }, done?: string) {
    setBusy(key);
    setError(null);
    try {
      sso.setData(await api<SsoView>(`/orgs/sso${path}`, init));
      if (done) toast(done);
      return true;
    } catch (e) {
      setError((e as Error).message);
      return false;
    } finally {
      setBusy(null);
    }
  }
  if (!sso.data) return sso.error ? <Screen edges={[]}><Stack.Screen options={{ title: t('sections.sso') }} /><Notice tone="danger">{sso.error}</Notice></Screen> : <LoadingPage />;
  const { domains, redirectUri } = sso.data;
  const ready = !!c?.testedAt && domains.some((d) => d.verifiedAt);
  const put = (k: keyof typeof form) => (v: string) => setForm((f) => ({ ...f, [k]: v }));

  return (
    <Screen edges={[]}>
      <Stack.Screen options={{ title: t('sections.sso') }} />
      <Text tone="muted">{t('sso.intro')}</Text>
      {error ? <Notice tone="danger">{error}</Notice> : null}

      <Step n={1} title={t('sso.domains')} hint={t('sso.domainsHint')}>
        {domains.map((d) => (
          <View key={d.id} style={{ gap: 9 }}>
            <Row gap={8} style={{ justifyContent: 'space-between' }}>
              <Text weight="medium" numberOfLines={1} style={{ flex: 1 }}>
                {ltr(d.domain)}
              </Text>
              <Badge tone={d.verifiedAt ? 'success' : 'warning'} label={t(d.verifiedAt ? 'sso.verified' : 'sso.waiting')} />
            </Row>
            {d.verifiedAt ? null : (
              <>
                <Text size="sm" tone="muted">
                  {t('sso.recordHow', { domain: ltr(d.domain) })}
                </Text>
                <Copyable value={d.record} label={t('sso.copyRecord')} />
              </>
            )}
            <Row gap={20}>
              {d.verifiedAt ? null : <Quiet label={t('sso.verify')} disabled={!!busy} onPress={() => void run('verify', `/domains/${d.id}/verify`, { method: 'POST' }, t('sso.domainVerified'))} />}
              <Quiet label={t('files.delete')} tone="danger" disabled={!!busy} onPress={() => void sure(t('sso.removeDomain', { domain: d.domain }), t('files.delete')).then((yes) => void (yes && run('domain', `/domains/${d.id}`, { method: 'DELETE' })))} />
            </Row>
          </View>
        ))}
        <Field label={t('sso.domainLabel')} value={domain} onChangeText={setDomain} placeholder="company.com" keyboardType="url" {...CODE} testID="sso-domain" />
        <Button small kind="secondary" style={{ alignSelf: 'flex-start' }} label={t('sso.addDomain')} busy={busy === 'add'} disabled={!domain.trim() || !!busy} onPress={() => void run('add', '/domains', { method: 'POST', json: { domain: domain.trim() } }).then((ok) => ok && setDomain(''))} testID="sso-domain-add" />
      </Step>

      <Step n={2} title={t('sso.provider')} hint={t('sso.providerHint')}>
        <Row gap={8} style={{ flexWrap: 'wrap' }}>
          {PROVIDERS.map((p) => (
            <Word key={p} on={form.provider === p} onPick={() => setForm((f) => ({ ...f, provider: p }))} testID={`sso-${p}`}>
              {t(`sso.providers.${p}`)}
            </Word>
          ))}
        </Row>
        <Text size="sm" tone="muted">
          {t(`sso.how.${form.provider}`)}
        </Text>
        <Text weight="medium">{t('sso.redirect')}</Text>
        <Copyable value={redirectUri} label={t('sso.copyRedirect')} />
        {form.provider === 'MICROSOFT' ? <Field label={t('sso.tenantId')} value={form.tenantId} onChangeText={put('tenantId')} {...CODE} /> : null}
        {form.provider === 'OIDC' ? <Field label={t('sso.issuer')} value={form.issuer} onChangeText={put('issuer')} keyboardType="url" placeholder="https://login.company.com" {...CODE} /> : null}
        <Field label={t('sso.clientId')} value={form.clientId} onChangeText={put('clientId')} {...CODE} testID="sso-client" />
        <Field label={t('sso.clientSecret')} value={form.clientSecret} onChangeText={put('clientSecret')} secureTextEntry hint={c ? t('sso.secretKept') : undefined} {...CODE} testID="sso-secret" />
        <Button
          label={t(c ? 'sso.update' : 'sso.connect')}
          busy={busy === 'save'}
          disabled={!!busy || !form.clientId.trim() || (!c && !form.clientSecret.trim())}
          onPress={() => void run('save', '', { method: 'PUT', json: { provider: form.provider, clientId: form.clientId.trim(), ...(form.tenantId.trim() ? { tenantId: form.tenantId.trim() } : {}), ...(form.issuer.trim() ? { issuer: form.issuer.trim() } : {}), ...(form.clientSecret ? { clientSecret: form.clientSecret } : {}) } }, t('sso.saved')).then((ok) => ok && put('clientSecret')(''))}
          testID="sso-save"
        />
      </Step>

      <Step n={3} title={t('sso.test')} hint={t('sso.testHint')}>
        <Text tone={c?.testedAt ? 'success' : 'muted'}>{c?.testedAt ? t('sso.testedOn', { date: date(c.testedAt) }) : t(c ? 'sso.notTested' : 'sso.connectFirst')}</Text>
        {/* The company's page answers the browser that asked: it is tried on the website, inside the app. */}
        <Button kind="secondary" label={t('sso.runTest')} disabled={!c} onPress={() => router.push({ pathname: '/web', params: { path: '/workspace?section=sso', title: t('sso.test') } })} />
      </Step>

      <Step n={4} title={t('sso.who')} hint={t('sso.whoHint')}>
        <ToggleRow title={t('sso.autoJoin')} hint={t('sso.autoJoinHint')} value={!!c?.autoJoin} disabled={!c || !!busy} onChange={(autoJoin) => void run('join', '', { method: 'PATCH', json: { autoJoin } })} />
        {c?.autoJoin ? <Choice label={t('sso.joinAs')} value={c.joinRole} options={(['EMPLOYEE', 'MANAGER', 'ADMIN'] as const).map((r) => ({ value: r, label: t(`sso.roles.${r}`) }))} onChange={(joinRole) => void run('role', '', { method: 'PATCH', json: { joinRole } })} /> : null}
        <ToggleRow title={t('sso.enforce')} hint={c && !c.enforced && !ready ? t('sso.enforceNeeds') : t('sso.enforceHint')} value={!!c?.enforced} disabled={!c || !!busy || (!c.enforced && !ready)} onChange={(enforced) => void run('enforce', '', { method: 'PATCH', json: { enforced } }, t(enforced ? 'sso.enforceOn' : 'sso.enforceOff'))} />
        {c ? <Quiet tone="danger" label={t('sso.remove')} disabled={!!busy} onPress={() => void sure(t('sso.removeTitle'), t('sso.remove'), t('sso.removeBody')).then((yes) => void (yes && run('remove', '', { method: 'DELETE' }, t('sso.removed')).then((ok) => ok && setForm((f) => ({ ...f, clientId: '', clientSecret: '' })))))} testID="sso-remove" /> : null}
      </Step>
    </Screen>
  );
}

function Step({ n, title, hint, children }: { n: number; title: string; hint: string; children: ReactNode }) {
  const c = useColors();
  return (
    <Card style={{ gap: 14 }}>
      <Row gap={11}>
        <View style={{ width: 28, height: 28, borderRadius: 14, backgroundColor: c.accentSoft, alignItems: 'center', justifyContent: 'center' }}>
          <Text weight="semibold" tone="accent" size="sm">
            {n}
          </Text>
        </View>
        <Text size="lg" weight="semibold" style={{ flex: 1 }} accessibilityRole="header">
          {title}
        </Text>
      </Row>
      <Text size="sm" tone="muted">
        {hint}
      </Text>
      {children}
    </Card>
  );
}

function Copyable({ value, label }: { value: string; label: string }) {
  const { t } = useTranslation('organizations');
  const c = useColors();
  return (
    <View style={{ backgroundColor: c.canvas, borderRadius: 14, paddingHorizontal: 14, paddingVertical: 10, gap: 2 }}>
      <Text size="sm" selectable>
        {ltr(value)}
      </Text>
      <Quiet label={label} onPress={() => void Clipboard.setStringAsync(value).then(() => toast(t('sso.copied')))} />
    </View>
  );
}
