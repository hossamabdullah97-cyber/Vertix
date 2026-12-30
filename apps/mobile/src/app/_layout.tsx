import { useEffect, useRef, useState } from 'react';
import { I18nManager, Platform, useColorScheme, View } from 'react-native';
import { router, Stack, usePathname, type ErrorBoundaryProps, type Href } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import * as SplashScreen from 'expo-splash-screen';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { IBMPlexSansArabic_400Regular } from '@expo-google-fonts/ibm-plex-sans-arabic/400Regular';
import { IBMPlexSansArabic_500Medium } from '@expo-google-fonts/ibm-plex-sans-arabic/500Medium';
import { IBMPlexSansArabic_600SemiBold } from '@expo-google-fonts/ibm-plex-sans-arabic/600SemiBold';
import { IBMPlexSansArabic_700Bold } from '@expo-google-fonts/ibm-plex-sans-arabic/700Bold';
import { useFonts } from 'expo-font';
import { api } from '@/lib/api';
import { catchUnhandled, reportError, setScreen } from '@/lib/errors';
import { comeBack, startI18n } from '@/lib/i18n';
import { appRoute } from '@/lib/links';
import { startLook } from '@/lib/look';
import { useCheckIn } from '@/lib/app-control';
import { tellLanguage } from '@/lib/tell-language';
import { startOutbox } from '@/lib/outbox';
import { useAppLock } from '@/lib/lock';
import { OnPhone } from '@/components/OnPhone';
import { Reading } from '@/components/Reading';
import { Cropper } from '@/components/Cropper';
import { Sources } from '@/components/Sources';
import { Toasts } from '@/components/Toast';
import { UpdateBar } from '@/components/UpdateBar';
import { AppGate, AppNotice } from '@/components/AppGate';
import { LockScreen } from '@/components/LockScreen';
import { startReminders } from '@/lib/reminders';
import { notificationOpened, notificationUrl, useLastNotificationResponse } from '@/lib/push';
import { SessionProvider, useSession } from '@/lib/session';
import { fonts, palettes } from '@/lib/theme';
import { Button, Text } from '@/components/ui';

/**
 * How a page opens over another: it comes from the side the language goes on
 * to, the one under it moving a little out of its way. The phone's own
 * animation, off the app's thread; iOS does this by itself, and turns it round.
 */
const ONWARD = Platform.OS === 'android' ? (I18nManager.isRTL ? 'ios_from_left' : 'ios_from_right') : 'default';

void SplashScreen.preventAutoHideAsync().catch(() => undefined);
catchUnhandled();
startOutbox();

/** A screen that failed to draw: reported, and a way to try again instead of a blank app. */
export function ErrorBoundary({ error, retry }: ErrorBoundaryProps) {
  const { t } = useTranslation();
  const scheme = useColorScheme();
  const c = scheme === 'dark' ? palettes.dark : palettes.light;
  useEffect(() => {
    void reportError(error, 'react');
  }, [error]);
  return (
    <View style={{ flex: 1, backgroundColor: c.page, alignItems: 'center', justifyContent: 'center', padding: 32, gap: 16 }}>
      <Text size="lg" weight="semibold" style={{ textAlign: 'center' }}>
        {t('crash.title')}
      </Text>
      <Text tone="muted" style={{ textAlign: 'center' }}>
        {t('crash.body')}
      </Text>
      <Button label={t('crash.retry')} onPress={retry} />
    </View>
  );
}

export default function RootLayout() {
  const [loaded] = useFonts({ IBMPlexSansArabic_400Regular, IBMPlexSansArabic_500Medium, IBMPlexSansArabic_600SemiBold, IBMPlexSansArabic_700Bold });
  const [i18nReady, setI18nReady] = useState(false);
  useEffect(() => {
    void Promise.all([startI18n(), startLook()]).then(() => setI18nReady(true));
  }, []);
  if (!loaded || !i18nReady) return null;
  return (
    <SafeAreaProvider>
      <SessionProvider>
        <Reading>
          <Navigator />
        </Reading>
      </SessionProvider>
    </SafeAreaProvider>
  );
}

/** Signed in, the app; signed out, the sign-in screen. Nothing else is reachable without a session. */
function Navigator() {
  const { status, me, signOut } = useSession();
  const lock = useAppLock(status === 'signedIn');
  const { t, i18n } = useTranslation();
  const scheme = useColorScheme();
  const c = scheme === 'dark' ? palettes.dark : palettes.light;
  const pathname = usePathname();
  useEffect(() => setScreen(pathname), [pathname]);
  useCheckIn(status);

  useEffect(() => {
    if (status !== 'loading') void SplashScreen.hideAsync().catch(() => undefined);
  }, [status]);

  // A tapped notification (the app open, in the background, or started by the tap) opens what it is about.
  const response = useLastNotificationResponse();
  const handled = useRef<string | null>(null);
  useEffect(() => {
    if (status !== 'signedIn' || !response) return;
    const id = response.notification.request.identifier;
    if (handled.current === id) return;
    handled.current = id;
    const notificationId = response.notification.request.content.data?.notificationId;
    if (typeof notificationId === 'string') void api(`/notifications/${notificationId}/read`, { method: 'PATCH' }).catch(() => undefined);
    const url = notificationUrl(response);
    const route = url ? appRoute(url) : null;
    router.push((route ?? '/notifications') as Href);
    notificationOpened();
  }, [status, response]);

  useEffect(() => (status === 'signedIn' ? startReminders() : undefined), [status]);
  const person = status === 'signedIn' ? me?.sub : undefined;
  const lang = i18n.language === 'ar' ? 'ar' : 'en';
  useEffect(() => {
    if (person) void tellLanguage(person, lang);
  }, [person, lang]);

  // The language was changed and the app started again for it: back to where that was.
  useEffect(() => {
    if (status === 'signedIn') void comeBack().then((to) => to && router.navigate(to as Href));
  }, [status]);

  if (status === 'loading') return null;

  const signedIn = status === 'signedIn';
  return (
    <>
      <StatusBar style={scheme === 'dark' ? 'light' : 'dark'} />
      <Stack
        screenOptions={{
          headerStyle: { backgroundColor: c.page },
          headerTintColor: c.ink,
          headerTitleStyle: { fontFamily: fonts.medium, fontSize: 15.5 },
          headerShadowVisible: false,
          contentStyle: { backgroundColor: c.page },
          headerBackButtonDisplayMode: 'minimal',
          animation: ONWARD,
        }}
      >
        <Stack.Protected guard={signedIn}>
          <Stack.Screen name="(tabs)" options={{ headerShown: false, animation: 'fade' }} />
          <Stack.Screen name="lead/[id]" options={{ headerShown: false }} />
          <Stack.Screen name="lead/new" options={{ headerShown: false, animation: 'slide_from_bottom' }} />
          <Stack.Screen name="scan" options={{ headerShown: false, animation: 'slide_from_bottom', contentStyle: { backgroundColor: '#101216' } }} />
          <Stack.Screen name="share" options={{ headerShown: false, animation: 'slide_from_bottom', contentStyle: { backgroundColor: c.brand } }} />
          <Stack.Screen name="stats/company" options={{ headerShown: false }} />
          <Stack.Screen name="follow-ups" options={{ title: t('followUps.title') }} />
          <Stack.Screen name="cards" options={{ headerShown: false, animation: 'none' }} />
          <Stack.Screen name="lead/edit/[id]" options={{ title: t('edit.title'), presentation: 'modal', animation: 'slide_from_bottom' }} />
          {['crm/duplicates', 'crm/notes', 'crm/activity', 'crm/import', 'crm/occasion/[id]', 'search', 'company/sso', 'crm/companies', 'crm/goals', 'crm/occasions', 'stats/[view]', 'stats/people', 'account/index', 'account/notifications', 'account/two-step', 'account/devices', 'account/delete', 'chips', 'team', 'company/index', 'company/files', 'company/integrations', 'workspace', 'billing', 'help/index', 'help/[slug]', 'invitations'].map((name) => (
            <Stack.Screen key={name} name={name} options={{ title: '' }} />
          ))}
          <Stack.Screen name="tasks" options={{ title: t('tasks.title') }} />
          <Stack.Screen name="card/[id]" options={{ title: t('card.title') }} />
          <Stack.Screen name="card/edit/[id]" options={{ headerShown: false }} />
          <Stack.Screen name="card/made/[id]" options={{ headerShown: false, animation: 'fade' }} />
          <Stack.Screen name="card/signature/[id]" options={{ title: t('card.signature') }} />
          <Stack.Screen name="card/backdrop/[id]" options={{ title: t('card.backdrop') }} />
          <Stack.Screen name="notifications" options={{ title: t('notifications.title') }} />
          <Stack.Screen name="workspaces" options={{ title: t('workspaces.title'), presentation: 'modal', animation: 'slide_from_bottom' }} />
          <Stack.Screen name="web" options={{ title: '' }} />
          <Stack.Screen name="chip" options={{ headerShown: false, animation: 'slide_from_bottom', contentStyle: { backgroundColor: c.brand } }} />
        </Stack.Protected>
        <Stack.Protected guard={!signedIn}>
          <Stack.Screen name="login" options={{ headerShown: false, animation: 'fade' }} />
          <Stack.Screen name="register" options={{ headerShown: false }} />
          <Stack.Screen name="start" options={{ headerShown: false }} />
          <Stack.Screen name="forgot" options={{ headerShown: false }} />
        </Stack.Protected>
      </Stack>
      {signedIn && <OnPhone />}
      <UpdateBar />
      <AppNotice />
      <Toasts />
      <Sources />
      <Cropper />
      {signedIn && lock.locked && <LockScreen onUnlocked={lock.unlocked} onSignOut={() => void signOut()} />}
      <AppGate />
    </>
  );
}
