import { useEffect, useState } from 'react';
import { Alert, Linking, Platform, Pressable, View } from 'react-native';
import { router, type Href } from 'expo-router';
import Constants from 'expo-constants';
import * as WebBrowser from 'expo-web-browser';
import { useTranslation } from 'react-i18next';
import { Face } from '@/components/Face';
import { toast } from '@/components/Toast';
import { Button, Card, Divider, Forward, Icon, ListItem, Notice, Row, Screen, SectionTitle, Text } from '@/components/ui';
import { WEB_BASE } from '@/lib/config';
import { currentLang, directionReady, setLang } from '@/lib/i18n';
import { enablePush, pushState, type PushState } from '@/lib/push';
import { pendingCount } from '@/lib/outbox';
import { lockAvailable, lockEnabled, setLockEnabled } from '@/lib/lock';
import { useSession, type Me } from '@/lib/session';
import { WidgetSheet } from '@/components/WidgetSheet';
import { hasWidget } from '@/widget/card';
import { canOpen } from '@/web/permissions';
import { useColors } from '@/lib/theme';
import { useApi } from '@/lib/use-api';
import { date } from '@/lib/format';
import { getUpdate, runUpdate, useUpdateReady, versionDate } from '@/lib/updates';

interface Section {
  key: string;
  icon: string;
  to: Href;
  /** Who sees it: as on the website's side bar. */
  allow?: (me: Me | null) => boolean;
}

const SECTIONS: Section[] = [
  { key: 'tasks', icon: 'check', to: '/tasks' },
  { key: 'tags', icon: 'nfc', to: '/chips' },
  { key: 'team', icon: 'people', to: '/team', allow: (me) => canOpen(me, '/team') },
  { key: 'settings', icon: 'settings', to: '/workspace', allow: (me) => canOpen(me, '/workspace') },
  { key: 'billing', icon: 'wallet', to: '/billing', allow: (me) => canOpen(me, '/billing') },
  { key: 'integrations', icon: 'layers', to: { pathname: '/web', params: { path: '/integrations' } }, allow: (me) => canOpen(me, '/integrations') },
];

/** The account, the workspace, the rest of the product (from the website), and signing out. */
export default function More() {
  const { t } = useTranslation();
  const c = useColors();
  const { me, workspace, workspaces, signOut } = useSession();
  const invites = useApi<unknown[]>('/invitations');
  const [restart, setRestart] = useState(false);
  const [widget, setWidget] = useState(false);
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
    await setLang(next);
    setRestart(!directionReady(next));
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
    <Screen edges={[]}>
      <Pressable accessibilityRole="button" accessibilityLabel={t('more.items.account')} onPress={() => router.push('/account')} testID="more-account">
        <Card>
          <Row gap={14}>
            <Face name={me?.name || me?.email} photo={me?.avatarUrl} size={54} />
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text size="lg" weight="semibold" numberOfLines={1}>
                {me?.name || me?.email}
              </Text>
              <Text size="sm" tone="muted" numberOfLines={1}>
                {me?.email}
              </Text>
            </View>
            <Forward color={c.faint} />
          </Row>
        </Card>
      </Pressable>

      {invites.data?.length ? (
        <Card padded={false}>
          <ListItem title={t('nav:invitations.pending', { count: invites.data.length })} leading={<Icon name="people" size={20} color={c.accentText} />} onPress={() => router.push('/invitations')} testID="more-invitations" />
        </Card>
      ) : null}

      <Card padded={false}>
        <ListItem
          title={workspace?.org.kind === 'PERSONAL' ? t('workspaces.personal') : (workspace?.org.name ?? '')}
          subtitle={role ? t(`roles.${role}`) : null}
          leading={<Icon name="briefcase" size={20} color={c.accentText} />}
          onPress={workspaces.length > 1 ? () => router.push('/workspaces') : undefined}
        />
      </Card>

      <View style={{ gap: 10 }}>
        <SectionTitle>{t('more.sections')}</SectionTitle>
        <Card padded={false}>
          {SECTIONS.filter((s) => !s.allow || s.allow(me)).map((s, i) => (
            <View key={s.key}>
              {i > 0 && <Divider />}
              <ListItem testID={`more-${s.key}`} title={t(`more.items.${s.key}`)} leading={<Icon name={s.icon} size={20} color={c.accentText} />} onPress={() => router.push(s.to)} />
            </View>
          ))}
        </Card>
      </View>

      <View style={{ gap: 10 }}>
        <SectionTitle>{t('more.app')}</SectionTitle>
        <Card padded={false}>
          {push !== 'unavailable' && (
            <>
              <ListItem
                title={t('more.push.title')}
                subtitle={t(`more.push.${push}`)}
                leading={<Icon name="bell" size={20} color={c.accentText} />}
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
                leading={<Icon name="lock" size={20} color={c.accentText} />}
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
            subtitle={lang === 'ar' ? 'العربية' : 'English'}
            leading={<Icon name="globe" size={20} color={c.accentText} />}
            trailing={
              <Text tone="accent" size="sm" weight="medium">
                {lang === 'ar' ? 'English' : 'العربية'}
              </Text>
            }
            onPress={switchLang}
            testID="more-language"
          />
          <Divider />
          {hasWidget && (
            <>
              <ListItem title={t('widget.add')} subtitle={t('widget.body')} leading={<Icon name="qr" size={20} color={c.accentText} />} onPress={() => setWidget(true)} testID="more-widget" />
              <Divider />
            </>
          )}
          <ListItem title={t('more.help')} leading={<Icon name="help" size={20} color={c.accentText} />} onPress={() => router.push('/help')} testID="more-help" />
          <Divider />
          <ListItem title={t('more.privacy')} leading={<Icon name="shield" size={20} color={c.accentText} />} onPress={() => void WebBrowser.openBrowserAsync(`${WEB_BASE}/legal/privacy`)} />
          <Divider />
          <ListItem
            title={t('update.version')}
            subtitle={made ? t('update.made', { version, date: date(made) }) : version}
            leading={<Icon name="download" size={20} color={c.accentText} />}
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
      <Button label={t('more.signOut')} kind="danger" icon="logout" onPress={confirmSignOut} testID="more-sign-out" />
      <Button label={t('more.deleteAccount')} kind="ghost" onPress={() => router.push('/account/delete')} />
    </Screen>
  );
}
