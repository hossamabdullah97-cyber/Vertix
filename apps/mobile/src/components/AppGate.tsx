import { useEffect, useState, type ReactNode } from 'react';
import { BackHandler, Linking, Pressable, View } from 'react-native';
import { router, usePathname } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { checkIn, closeNotice, useAppRules, useMustUpdate, useNotice } from '@/lib/app-control';
import { partOf } from '@/lib/app-parts';
import { WEB_BASE } from '@/lib/config';
import { useSession } from '@/lib/session';
import { useColors } from '@/lib/theme';
import { getUpdate, runUpdate, useUpdateReady } from '@/lib/updates';
import { appWords } from '@/web/app-control';
import { LightBar } from './hero';
import { Glow } from './Stage';
import { Button, Icon, Text, VMark } from './ui';

/** Over the whole app, when it must be updated first, is closed for now, or the page open is of a part switched off. */
export function AppGate() {
  const rules = useAppRules();
  const old = useMustUpdate();
  const { me } = useSession();
  const { t, i18n } = useTranslation();
  const part = partOf(usePathname());
  if (old) return <UpdateFirst />;
  // Whoever runs the platform goes in, to see that it is ready.
  if (rules.maintenance && !me?.isSuperAdmin)
    return (
      <Over title={t('control.maintenance.title')} body={appWords(rules.maintenance, i18n.language)} testID="app-closed">
        <Again label={t('control.maintenance.again')} />
      </Over>
    );
  if (part && rules.off.includes(part))
    return (
      <Over title={t('control.off.title')} body={t('control.off.body')} testID="part-off" onBack={leave}>
        <Button label={t('control.off.back')} kind="white" onPress={leave} style={{ alignSelf: 'stretch' }} testID="part-off-back" />
      </Over>
    );
  return null;
}

const leave = () => (router.canGoBack() ? router.back() : router.replace('/'));

function Over({ title, body, children, testID, onBack }: { title: string; body: string; children: ReactNode; testID: string; onBack?: () => void }) {
  const c = useColors();
  useEffect(() => {
    // The page under it is not to be gone back from unseen.
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (onBack) onBack();
      else BackHandler.exitApp();
      return true;
    });
    return () => sub.remove();
  }, [onBack]);
  return (
    <View accessibilityViewIsModal style={{ position: 'absolute', inset: 0, backgroundColor: c.brand, alignItems: 'center', justifyContent: 'center', padding: 32, gap: 16, zIndex: 200, elevation: 200 }} testID={testID}>
      <Glow color={c.brand} />
      <LightBar />
      <View>
        <VMark size={72} color="#FFFFFF" />
      </View>
      <Text size="xl" weight="semibold" style={{ color: '#FFFFFF', textAlign: 'center' }} accessibilityRole="header">
        {title}
      </Text>
      <Text style={{ color: '#FFFFFF', opacity: 0.86, textAlign: 'center', marginBottom: 8 }}>{body}</Text>
      {children}
    </View>
  );
}

function Again({ label }: { label: string }) {
  const [busy, setBusy] = useState(false);
  return <Button label={label} icon="refresh" kind="white" busy={busy} onPress={() => (setBusy(true), void checkIn().finally(() => setBusy(false)))} style={{ alignSelf: 'stretch' }} testID="app-closed-again" />;
}

/** The new version by itself where it can come so; else the install file or the store. */
function UpdateFirst() {
  const { t } = useTranslation();
  const ready = useUpdateReady();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const go = async () => {
    setBusy(true);
    setFailed(false);
    try {
      if (ready || (await getUpdate())) await runUpdate();
      else await Linking.openURL(`${WEB_BASE}/get-app`);
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Over title={t('control.update.title')} body={t(failed ? 'control.update.failed' : 'control.update.body')} testID="update-first">
      <Button label={t('control.update.now')} icon="download" kind="white" busy={busy} onPress={() => void go()} style={{ alignSelf: 'stretch' }} testID="update-first-now" />
    </Over>
  );
}

const PLACES = ['/', '/leads', '/stats', '/more'];

/** Something everyone with the app is told, above the bar of its places, until they close it. */
export function AppNotice() {
  const notice = useNotice();
  const update = useUpdateReady();
  const { status } = useSession();
  const path = usePathname();
  const insets = useSafeAreaInsets();
  const c = useColors();
  const { t, i18n } = useTranslation();
  // One thing at a time: a new version comes first.
  if (!notice || update || status !== 'signedIn' || !PLACES.includes(path)) return null;
  return (
    <View pointerEvents="box-none" style={{ position: 'absolute', start: 12, end: 12, bottom: Math.max(insets.bottom, 6) + 82, alignItems: 'center' }}>
      <View accessibilityLiveRegion="polite" testID="app-notice" style={{ width: '100%', maxWidth: 480, flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: c.surface, borderRadius: 18, borderWidth: 1, borderColor: c.line, paddingStart: 14, paddingEnd: 4, paddingVertical: 8, elevation: 6, shadowColor: '#000', shadowOpacity: 0.16, shadowRadius: 14, shadowOffset: { width: 0, height: 4 } }}>
        <Icon name="info" size={20} color={c.accentText} />
        <View style={{ flex: 1, gap: 2 }}>
          <Text size="sm">{appWords(notice, i18n.language)}</Text>
          {notice.url && (
            <Pressable accessibilityRole="link" onPress={() => void Linking.openURL(notice.url!)} hitSlop={8} testID="app-notice-more">
              <Text size="sm" weight="semibold" tone="accent">
                {t('control.notice.more')}
              </Text>
            </Pressable>
          )}
        </View>
        <Pressable accessibilityRole="button" accessibilityLabel={t('control.notice.close')} onPress={() => closeNotice(notice.id)} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }} testID="app-notice-close">
          <Icon name="x" size={18} color={c.muted} />
        </Pressable>
      </View>
    </View>
  );
}
