import { useEffect, useState } from 'react';
import { Alert, Image, Linking, Platform, View } from 'react-native';
import { router, type Href } from 'expo-router';
import Constants from 'expo-constants';
import * as WebBrowser from 'expo-web-browser';
import { useTranslation } from 'react-i18next';
import { Face } from '@/components/Face';
import { toast } from '@/components/Toast';
import { Mark } from '@/components/Setting';
import { TAB_ROOM } from '@/components/TabBar';
import { Top } from '@/components/Top';
import { Avatar, Badge, Card, Divider, Icon, ListItem, Notice, Row, Screen, SectionTitle, Segmented, Text } from '@/components/ui';
import { WEB_BASE } from '@/lib/config';
import { canChooseLook, lookChoice, LOOKS, setLook, type LookChoice } from '@/lib/look';
import { currentLang, setLang } from '@/lib/i18n';
import { enablePush, pushState, type PushState } from '@/lib/push';
import { pendingCount } from '@/lib/outbox';
import { lockAvailable, lockEnabled, setLockEnabled } from '@/lib/lock';
import { useSession, type Me } from '@/lib/session';
import { WidgetSheet } from '@/components/WidgetSheet';
import { canPickFiles } from '@/lib/upload';
import { hasWidget } from '@/widget/card';
import { can, canOpen } from '@/web/permissions';
import { useColors } from '@/lib/theme';
import { useApi } from '@/lib/use-api';
import { date } from '@/lib/format';
import { getUpdate, runUpdate, useUpdateReady, versionDate } from '@/lib/updates';

interface Entry {
  key: string;
  icon: string;
  to: Href;
  /** Who sees it: as on the website's side bar. */
  allow?: (me: Me | null) => boolean;
  /** Only where there is a team. */
  team?: boolean;
}

/** Everything that is not one's card, people or results, under what it is for. */
const GROUPS: { key: string; /** Used now and then: opened by a tap. */ folded?: boolean; /** Only in one's own workspace. */ own?: boolean; rows: Entry[] }[] = [
  {
    key: 'daily',
    rows: [
      { key: 'followUps', icon: 'send', to: '/follow-ups' },
      { key: 'tasks', icon: 'check', to: '/tasks' },
      { key: 'tags', icon: 'nfc', to: '/chips' },
    ],
  },
  {
    // Whoever is on their own: in a company these are on its page.
    key: 'workspace',
    own: true,
    rows: [
      { key: 'settings', icon: 'settings', to: '/workspace', allow: (me) => canOpen(me, '/workspace') },
      { key: 'billing', icon: 'wallet', to: '/billing', allow: (me) => canOpen(me, '/billing') },
      { key: 'integrations', icon: 'layers', to: '/company/integrations', allow: (me) => canOpen(me, '/integrations') },
    ],
  },
  {
    key: 'tools',
    folded: true,
    rows: [
      { key: 'goals', icon: 'bars-up', to: '/crm/goals' },
      { key: 'occasions', icon: 'calendar', to: '/crm/occasions' },
      { key: 'activity', icon: 'clock', to: '/crm/activity' },
      { key: 'companies', icon: 'building', to: '/crm/companies' },
      { key: 'duplicates', icon: 'users', to: '/crm/duplicates' },
      { key: 'notes', icon: 'file-text', to: '/crm/notes', team: true },
      { key: 'import', icon: 'upload', to: '/crm/import' },
    ],
  },
];

/** The fourth page: who you are and where you work, then everything else by what it is for. */
export default function More() {
  const { t } = useTranslation();
  const { me, workspace, workspaces, signOut } = useSession();
  const invites = useApi<unknown[]>('/invitations');
  const own = workspace?.org.kind === 'PERSONAL';
  const org = useApi<{ branding: Record<string, unknown> | null }>(workspace && !own ? '/orgs/current' : null);
  const logo = typeof org.data?.branding?.logo === 'string' ? org.data.branding.logo : '';
  // Whoever runs any part of the company.
  const runs = !own && ['/team', '/workspace', '/integrations', '/billing'].some((p) => canOpen(me, p));
  const [restart, setRestart] = useState(false);
  const [widget, setWidget] = useState(false);
  const [tools, setTools] = useState(false);
  const [look, setLookNow] = useState(lookChoice());
  const c = useColors();
  const role = workspace?.role ?? me?.role;
  const lang = currentLang();
  const [push, setPush] = useState<PushState>('unavailable');
  const [lock, setLock] = useState<boolean | null>(null);
  useEffect(() => {
    void pushState().then(setPush);
    void lockAvailable().then(async (ok) => setLock(ok ? await lockEnabled() : null));
  }, []);

  async function toggleLock() {
    if (lock === null) return;
    if (await setLockEnabled(!lock, t('lock.prompt'))) setLock(!lock);
  }

  async function switchLang() {
    const next = lang === 'ar' ? 'en' : 'ar';
    setRestart(!(await setLang(next, '/more')));
    // The phone's notifications follow the app's language.
    if (push === 'on') void enablePush(false).catch(() => undefined);
  }

  async function turnOnPush() {
    if (push === 'denied') return void Linking.openSettings();
    setPush(await enablePush(true).catch(() => 'off' as PushState));
  }

  const version = Constants.expoConfig?.version ?? '';
  const made = versionDate();
  const updateReady = useUpdateReady();
  const [looking, setLooking] = useState(false);
  async function lookForUpdate() {
    setLooking(true);
    try {
      if (updateReady || (await getUpdate())) await runUpdate();
      else toast(t('update.latest'));
    } catch {
      toast(t('update.failed'));
    } finally {
      setLooking(false);
    }
  }

  async function confirmSignOut() {
    const waiting = await pendingCount();
    if (Platform.OS === 'web') return void signOut();
    Alert.alert(t('more.signOutTitle'), waiting ? t('offline.signOutLoses', { count: waiting }) : t('more.signOutBody'), [
      { text: t('common.cancel'), style: 'cancel' },
      { text: t('more.signOut'), style: 'destructive', onPress: () => void signOut() },
    ]);
  }

  return (
    <Screen contentStyle={{ paddingTop: 8, paddingBottom: TAB_ROOM, gap: 20 }}>
      <Top title={t('tabs.more')} actions={[{ icon: 'search', label: t('nav:searchPlaceholder'), onPress: () => router.push('/search'), testID: 'open-search' }]} />
      <Card padded={false}>
        <ListItem title={me?.name || me?.email || ''} subtitle={t('more.items.account')} leading={<Face name={me?.name || me?.email} photo={me?.avatarUrl} size={54} />} onPress={() => router.push('/account')} testID="more-account" />
        {workspaces.length > 0 ? (
          <>
            <Divider />
            <ListItem
              title={own ? t('workspaces.personal') : (workspace?.org.name ?? '')}
              subtitle={workspaces.length > 1 || !own ? t('company.switch') : undefined}
              leading={<Mark icon="briefcase" />}
              trailing={workspaces.length > 1 || !own ? undefined : role ? <Badge label={t(`roles.${role}`)} /> : undefined}
              onPress={workspaces.length > 1 || !own ? () => router.push('/workspaces') : undefined}
              testID="workspace-switch"
            />
          </>
        ) : null}
        {invites.data?.length ? (
          <>
            <Divider />
            <ListItem title={t('nav:invitations.pending', { count: invites.data.length })} leading={<Mark icon="people" />} onPress={() => router.push('/invitations')} testID="more-invitations" />
          </>
        ) : null}
      </Card>

      {/* Put on the phone before some of what the app can do now: an update cannot bring that, nor its icon. */}
      {Platform.OS === 'android' && !canPickFiles ? (
        <Card padded={false}>
          <ListItem title={t('more.newFile.title')} subtitle={t('more.newFile.body')} subtitleLines={3} leading={<Mark icon="download" size={54} />} onPress={() => void Linking.openURL(`${WEB_BASE}/get-app`)} testID="more-new-file" />
        </Card>
      ) : null}

      {runs || own ? (
        <View style={{ gap: 10 }}>
          <SectionTitle>{t('company.title')}</SectionTitle>
          <Card padded={false}>
            <ListItem
              title={own ? t('company.start.title') : (workspace?.org.name ?? '')}
              subtitle={t(own ? 'company.start.short' : 'company.short')}
              leading={own ? <Mark icon="building" size={54} /> : logo ? <Image source={{ uri: logo }} resizeMode="contain" style={{ width: 54, height: 54, borderRadius: 17, backgroundColor: '#FFFFFF' }} accessibilityIgnoresInvertColors /> : <Avatar name={workspace?.org.name} size={54} />}
              onPress={() => router.push('/company')}
              testID="more-company"
            />
          </Card>
        </View>
      ) : null}

      {GROUPS.filter((g) => !g.own || own).map((g) => {
        const rows = g.rows.filter((s) => (!s.allow || s.allow(me)) && (!s.team || workspace?.org.kind !== 'PERSONAL'));
        if (g.folded && !tools)
          return (
            <Card key={g.key} padded={false}>
              <ListItem title={t(`more.groups.${g.key}`)} leading={<Mark icon="grid" />} trailing={<Icon name="chevron-down" size={20} color={c.faint} />} onPress={() => setTools(true)} testID="more-tools" />
            </Card>
          );
        return rows.length ? (
          <View key={g.key} style={{ gap: 10 }}>
            <SectionTitle>{t(`more.groups.${g.key}`)}</SectionTitle>
            <Card padded={false}>
              {rows.map((s, i) => (
                <View key={s.key}>
                  {i > 0 && <Divider />}
                  <ListItem testID={`more-${s.key}`} title={t(`more.rows.${s.key}.title`)} leading={<Mark icon={s.icon} />} onPress={() => router.push(s.to)} />
                </View>
              ))}
            </Card>
          </View>
        ) : null;
      })}

      <View style={{ gap: 10 }}>
        <SectionTitle>{t('more.app')}</SectionTitle>
        <Card padded={false}>
          {push !== 'unavailable' && (
            <>
              <ListItem
                title={t('more.push.title')}
                subtitle={t(`more.push.${push}`)}
                leading={<Mark icon="bell" />}
                trailing={
                  push === 'on' ? undefined : (
                    <Text tone="accent" size="sm" weight="medium">
                      {push === 'denied' ? t('more.push.openSettings') : t('more.push.turnOn')}
                    </Text>
                  )
                }
                onPress={push === 'on' ? undefined : turnOnPush}
                testID="more-push"
              />
              <Divider />
            </>
          )}
          {lock !== null && (
            <>
              <ListItem
                title={t('lock.setting')}
                subtitle={lock ? t('lock.on') : t('lock.off')}
                leading={<Mark icon="lock" />}
                trailing={
                  <Text tone="accent" size="sm" weight="medium">
                    {lock ? t('lock.turnOff') : t('lock.turnOn')}
                  </Text>
                }
                onPress={toggleLock}
                testID="more-lock"
              />
              <Divider />
            </>
          )}
          <ListItem
            title={t('more.language')}
                        leading={<Mark icon="globe" />}
            trailing={
              <Text tone="accent" size="sm" weight="medium">
                {lang === 'ar' ? 'English' : 'العربية'}
              </Text>
            }
            onPress={switchLang}
            testID="more-language"
          />
          <Divider />
          {canChooseLook ? (
            <View style={{ paddingVertical: 9, gap: 8 }}>
              <Row gap={13}>
                <Mark icon="eye" />
                <Text weight="medium" style={{ flex: 1 }}>
                  {t('nav:account.theme')}
                </Text>
              </Row>
              <Segmented<LookChoice> value={look} onChange={(v) => (setLookNow(v), void setLook(v))} options={LOOKS.map((v) => ({ value: v, label: t(`nav:account.${v}`) }))} />
            </View>
          ) : null}
          {hasWidget && (
            <>
              <ListItem title={t('widget.add')} leading={<Mark icon="qr" />} onPress={() => setWidget(true)} testID="more-widget" />
              <Divider />
            </>
          )}
          <ListItem title={t('more.help')} leading={<Mark icon="help" />} onPress={() => router.push('/help')} testID="more-help" />
          <Divider />
          <ListItem title={t('more.privacy')} leading={<Mark icon="shield" />} onPress={() => void WebBrowser.openBrowserAsync(`${WEB_BASE}/legal/privacy`)} />
          <Divider />
          <ListItem
            title={t('update.version')}
            subtitle={made ? t('update.made', { version, date: date(made) }) : version}
            leading={<Mark icon="download" />}
            trailing={
              <Text tone="accent" size="sm" weight="medium">
                {looking ? t('update.looking') : t('update.look')}
              </Text>
            }
            onPress={looking ? undefined : lookForUpdate}
            testID="more-version"
          />
        </Card>
        {restart && <Notice>{t('more.restart')}</Notice>}
      </View>

      {hasWidget && <WidgetSheet open={widget} onClose={() => setWidget(false)} />}
      <ListItem title={t('more.signOut')} leading={<Mark icon="logout" tone="danger" />} trailing={<View />} onPress={confirmSignOut} testID="more-sign-out" />
    </Screen>
  );
}
