import { useState } from 'react';
import { Image, KeyboardAvoidingView, Platform, Pressable, View } from 'react-native';
import { router, Stack } from 'expo-router';
import * as Clipboard from 'expo-clipboard';
import { useTranslation } from 'react-i18next';
import { Setting } from '@/components/Setting';
import { Colors, Quiet } from '@/components/studio/parts';
import { toast } from '@/components/Toast';
import { Avatar, Button, Card, Divider, Field, LoadingPage, Notice, Row, Screen, SectionTitle, Segmented, Text, ToggleRow } from '@/components/ui';
import { api } from '@/lib/api';
import { ltr } from '@/lib/card-editor';
import { sure } from '@/lib/say';
import { useSession } from '@/lib/session';
import { saveFile } from '@/lib/save-file';
import { pickAndUpload } from '@/lib/upload';
import { useApi } from '@/lib/use-api';
import { can, canChangeRoles, canOpen } from '@/web/permissions';

interface Org {
  id: string;
  name: string;
  plan: string;
  kind?: 'PERSONAL' | 'TEAM';
  branding: Record<string, unknown> | null;
  settings: Record<string, unknown> | null;
}
const SWATCHES = ['#2563eb', '#1d4ed8', '#0ea5e9', '#0d9488', '#16a34a', '#ca8a04', '#ea580c', '#dc2626', '#db2777', '#7c3aed', '#475569', '#0a0a0a'];
const text = (v: unknown) => (typeof v === 'string' ? v : '');

/** The workspace's own settings: its name and mark, what new cards start from, and how its people sign in. */
export default function WorkspaceSettings() {
  const { t } = useTranslation('organizations');
  const { me, refresh } = useSession();
  const org = useApi<Org>('/orgs/current');
  const [name, setName] = useState<string | null>(null);
  const [privacy, setPrivacy] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const o = org.data;
  if (!o) return org.error ? <Notice tone="danger">{org.error}</Notice> : <LoadingPage />;
  const edit = can(me, 'workspace', 'full');
  const own = o.kind === 'PERSONAL';

  async function save(key: string, change: { name?: string; settings?: Record<string, unknown>; branding?: Record<string, unknown> }) {
    setBusy(key);
    setError(null);
    try {
      // Merged with the copy the server has now, so nothing set meanwhile is lost.
      const now = await api<Org>('/orgs/current');
      const json = { ...(change.name ? { name: change.name } : {}), ...(change.settings ? { settings: { ...now.settings, ...change.settings } } : {}), ...(change.branding ? { branding: { ...now.branding, ...change.branding } } : {}) };
      const saved = await api<Org>('/orgs/current', { method: 'PATCH', json });
      org.setData((now) => ({ ...now, ...saved }));
      setName(null);
      setPrivacy(null);
      if (change.name) await refresh();
      toast(t(change.branding ? 'toasts.brandSaved' : 'toasts.saved'));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(null);
    }
  }
  async function logo() {
    setError(null);
    try {
      const url = await pickAndUpload('library', [1, 1]);
      if (url) await save('logo', { branding: { logo: url } });
    } catch (e) {
      setError((e as Error).message);
    }
  }

  /** Everything in the workspace, as one file. */
  async function keepAll() {
    setBusy('export');
    setError(null);
    try {
      const all = await api<unknown>('/orgs/current/export');
      if (await saveFile(`vertex-export-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify(all, null, 2), 'application/json')) toast(t('translation:company.exported'));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(null);
    }
  }

  const mark = text(o.branding?.logo);
  const accent = text(o.branding?.accent) || '#2563eb';
  const url = privacy ?? text(o.settings?.privacyUrl);
  const good = !url.trim() || /^https:\/\/\S+$/.test(url.trim());
  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
      <Screen edges={[]}>
        <Stack.Screen options={{ title: t(own ? 'titlePersonal' : 'title') }} />
        {!edit ? <Notice>{t('readOnly')}</Notice> : null}
        {error ? <Notice tone="danger">{error}</Notice> : null}

        <Card style={{ gap: 14 }}>
          <Row gap={14}>
            <Pressable accessibilityRole="button" accessibilityLabel={t('brand.logo')} disabled={!edit || !!busy} onPress={() => void logo()} testID="workspace-logo">
              {mark ? <Image source={{ uri: mark }} style={{ width: 66, height: 66, borderRadius: 20 }} /> : <Avatar name={o.name} size={66} />}
            </Pressable>
            <View style={{ flex: 1 }}>
              <Text weight="semibold">{t('brand.logo')}</Text>
              {edit ? (
                <Row gap={18}>
                  <Quiet label={t(busy === 'logo' ? 'saving' : 'files.upload')} onPress={() => void logo()} />
                  {mark ? <Quiet label={t('files.delete')} tone="danger" onPress={() => void save('logo', { branding: { logo: null } })} /> : null}
                </Row>
              ) : null}
            </View>
          </Row>
          <Field label={t('general.name')} value={name ?? o.name} onChangeText={setName} editable={edit} hint={t('general.nameHint')} testID="workspace-name" />
          {name !== null && name.trim() && name.trim() !== o.name ? <Button label={t('save')} busy={busy === 'name'} onPress={() => void save('name', { name: name.trim() })} testID="workspace-save" /> : null}
        </Card>

        {edit && (
          <Card>
            <Text weight="semibold" style={{ marginBottom: 10 }}>
              {t('brand.colour')}
            </Text>
            <Colors name={t('brand.colour')} value={accent} offered={SWATCHES} onPick={(hex) => void save('accent', { branding: { accent: hex } })} />
            <Text size="sm" tone="muted" style={{ marginTop: 10 }}>
              {t('brand.colourHint')}
            </Text>
          </Card>
        )}

        <Card style={{ gap: 10 }}>
          <Text weight="semibold">{t('general.language')}</Text>
          <View pointerEvents={edit ? 'auto' : 'none'}>
            <Segmented value={o.settings?.language === 'ar' ? 'ar' : 'en'} onChange={(language) => void save('language', { settings: { language } })} options={[{ value: 'ar', label: 'العربية' }, { value: 'en', label: 'English' }]} />
          </View>
          <Text size="sm" tone="muted">
            {t('general.languageHint')}
          </Text>
        </Card>

        <Card style={{ gap: 12 }}>
          <Field label={t('general.privacy')} value={url} onChangeText={setPrivacy} editable={edit} keyboardType="url" autoCapitalize="none" placeholder="https://example.com/privacy" hint={t('general.privacyHint')} error={good ? null : t('general.privacyInvalid')} style={{ textAlign: 'left' }} />
          {privacy !== null && good && privacy.trim() !== text(o.settings?.privacyUrl) ? <Button label={t('save')} busy={busy === 'privacy'} onPress={() => void save('privacy', { settings: { privacyUrl: privacy.trim() || null } })} /> : null}
        </Card>

        {edit && !own ? <Security /> : null}
        {own && me?.role === 'OWNER' ? <Convert onDone={async () => (await org.refresh(), await refresh())} /> : null}

        <Card padded={false}>
          <Setting icon="image" title={t('sections.files')} now={t('translation:workspace.files')} onPress={() => router.push('/company/files')} testID="workspace-files" />
          {canOpen(me, '/billing') ? (
            <>
              <Divider />
              <Setting icon="wallet" title={t('general.plan')} now={t(`plans.${o.plan}`, { defaultValue: o.plan })} onPress={() => router.push('/billing')} />
            </>
          ) : null}
          {canChangeRoles(me) && !own ? (
            <>
              <Divider />
              <Setting icon="lock" title={t('sections.sso')} now={t('translation:workspace.sso')} onPress={() => router.push({ pathname: '/web', params: { path: '/workspace?section=sso', title: t('sections.sso') } })} />
            </>
          ) : null}
          {me?.role === 'OWNER' ? (
            <>
              <Divider />
              <Setting icon="download" title={t('export.title')} now={busy === 'export' ? t('export.preparing') : t('export.hint')} onPress={busy ? undefined : () => void keepAll()} testID="workspace-export" />
            </>
          ) : null}
          <Divider />
          <Setting icon="copy" title={t('general.id')} now={ltr(o.id)} onPress={() => void Clipboard.setStringAsync(o.id).then(() => toast(t('copied')))} />
        </Card>
      </Screen>
    </KeyboardAvoidingView>
  );
}

/** Whether everyone here signs in with two steps, and who does not yet. */
function Security() {
  const { t } = useTranslation('organizations');
  const { me } = useSession();
  const s = useApi<{ require2fa: boolean; membersWithout: { id: string; name: string | null; email: string }[] }>('/orgs/security');
  const [error, setError] = useState<string | null>(null);
  if (!s.data) return null;
  const mineOff = !me?.twoFactorEnabled;
  async function flip(require2fa: boolean) {
    setError(null);
    try {
      s.setData(await api('/orgs/security', { method: 'PATCH', json: { require2fa } }));
      toast(t(require2fa ? 'security.requiredOn' : 'security.requiredOff'));
    } catch (e) {
      setError((e as Error).message);
    }
  }
  return (
    <View style={{ gap: 10 }}>
      <SectionTitle>{t('sections.security')}</SectionTitle>
      {error ? <Notice tone="danger">{error}</Notice> : null}
      <Card padded={false}>
        <ToggleRow title={t('security.require')} hint={t(s.data.require2fa ? 'security.isOn' : 'security.requireHint')} value={s.data.require2fa} onChange={(v) => void flip(v)} disabled={!s.data.require2fa && mineOff} />
        {!s.data.require2fa && mineOff ? (
          <View style={{ paddingHorizontal: 18, paddingBottom: 14 }}>
            <Text size="sm" tone="muted">
              {t('security.yoursFirst')}
            </Text>
            <Quiet label={t('security.yoursLink')} onPress={() => router.push('/account/two-step')} />
          </View>
        ) : null}
        {s.data.membersWithout.length ? (
          <>
            <Divider />
            <View style={{ padding: 18, gap: 4 }}>
              <Text weight="medium">{t('security.without', { count: s.data.membersWithout.length })}</Text>
              {s.data.membersWithout.slice(0, 20).map((m) => (
                <Text key={m.id} size="sm" tone="muted">
                  {m.name || m.email}
                </Text>
              ))}
            </View>
          </>
        ) : null}
      </Card>
    </View>
  );
}

/** One's own workspace made a company's or a team's, to invite people. One way. */
function Convert({ onDone }: { onDone: () => Promise<unknown> }) {
  const { t } = useTranslation('organizations');
  const [name, setName] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function go() {
    if (!(await sure(t('convert.start'), t('convert.confirm'), t('convert.hint')))) return;
    setBusy(true);
    setError(null);
    try {
      await api('/orgs/current/convert', { method: 'POST', json: { name: name!.trim() } });
      await onDone();
      router.push('/team');
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  }
  return (
    <Card style={{ gap: 12 }}>
      <Text weight="semibold">{t('convert.title')}</Text>
      <Text tone="muted">{t('convert.hint')}</Text>
      {error ? <Notice tone="danger">{error}</Notice> : null}
      {name === null ? (
        <Button label={t('convert.start')} icon="people" kind="secondary" onPress={() => setName('')} testID="workspace-convert" />
      ) : (
        <>
          <Field label={t('convert.name')} value={name} onChangeText={setName} testID="convert-name" />
          <Button label={t('convert.confirm')} busy={busy} disabled={!name.trim()} onPress={() => void go()} testID="convert-go" />
        </>
      )}
    </Card>
  );
}
