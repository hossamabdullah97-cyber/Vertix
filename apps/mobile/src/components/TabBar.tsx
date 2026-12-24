import { useEffect, useState } from 'react';
import { Keyboard, Platform, Pressable, StyleSheet, View } from 'react-native';
import { router, type Tabs } from 'expo-router';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { awaitsReply, type Lead } from '@/lib/crm';
import { tick } from '@/lib/haptic';
import { FLOAT, useColors } from '@/lib/theme';
import { useApi } from '@/lib/use-api';
import { Icon, Text } from './ui';

type Props = Parameters<NonNullable<React.ComponentProps<typeof Tabs>['tabBar']>>[0];

/** Four pages, each for one question; everything the app does stands in one of them. */
const PLACES = [
  { route: 'index', icon: 'id-card', label: 'tabs.cards' },
  { route: 'leads', icon: 'people', label: 'tabs.leads' },
  { route: 'stats', icon: 'bars-up', label: 'tabs.stats' },
  { route: 'more', icon: 'menu', label: 'tabs.more' },
] as const;

const TALL = 66;
/** Under a tab's last line: the bar floats over the page. */
export const TAB_ROOM = TALL + 58;

/** The four pages, and beside them the one thing always at hand: the code to be scanned. */
export function TabBar({ state, navigation }: Props) {
  const { t } = useTranslation();
  const c = useColors();
  const { bottom } = useSafeAreaInsets();
  const leads = useApi<Lead[]>('/leads');
  const waiting = (leads.data ?? []).filter((l) => awaitsReply(l)).length;
  const [typing, setTyping] = useState(false);
  useEffect(() => {
    if (Platform.OS === 'web') return;
    const show = Keyboard.addListener('keyboardDidShow', () => setTyping(true));
    const hide = Keyboard.addListener('keyboardDidHide', () => setTyping(false));
    return () => (show.remove(), hide.remove());
  }, []);
  if (typing) return null;
  const at = state.routes[state.index]?.name;

  const foot = Math.max(bottom, 10) + 8;
  return (
    <View pointerEvents="box-none" style={{ position: 'absolute', start: 0, end: 0, bottom: 0, paddingHorizontal: 16, paddingBottom: foot, paddingTop: 34 }}>
      {/* The page fades out under it, rather than being cut by it. */}
      <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <Svg width="100%" height="100%" viewBox="0 0 10 100" preserveAspectRatio="none">
        <Defs>
          <LinearGradient id="foot" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor={c.page} stopOpacity={0} />
            <Stop offset="0.6" stopColor={c.page} stopOpacity={0.94} />
            <Stop offset="1" stopColor={c.page} stopOpacity={1} />
          </LinearGradient>
        </Defs>
        <Rect width="10" height="100" fill="url(#foot)" />
      </Svg>
      </View>
      <View pointerEvents="box-none" style={{ flexDirection: 'row', gap: 10 }}>
      <View accessibilityRole="tablist" style={{ flex: 1, height: TALL, borderRadius: TALL / 2, backgroundColor: c.bar, boxShadow: FLOAT, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 6 }}>
        {PLACES.map((p) => {
          const on = at === p.route;
          const color = on ? c.accentText : c.muted;
          const count = p.route === 'leads' ? waiting : 0;
          return (
            <Pressable
              key={p.route}
              testID={`tab-${p.route}`}
              accessibilityRole="tab"
              accessibilityState={{ selected: on }}
              accessibilityLabel={count ? `${t(p.label)}، ${t('leads.waitingCount', { count })}` : t(p.label)}
              onPress={() => {
                const route = state.routes.find((r) => r.name === p.route)!;
                const event = navigation.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
                if (on || event.defaultPrevented) return;
                tick();
                navigation.navigate(p.route);
              }}
              style={{ flex: 1, height: TALL - 12, borderRadius: TALL / 2, alignItems: 'center', justifyContent: 'center', gap: 1, backgroundColor: on ? c.accentSoft : 'transparent' }}
            >
              <View>
                <Icon name={p.icon} size={23} color={color} outline={!on} />
                {count ? <View style={{ position: 'absolute', top: -2, end: -5, width: 11, height: 11, borderRadius: 6, backgroundColor: c.badge, borderWidth: 2, borderColor: on ? c.accentSoft : c.bar }} /> : null}
              </View>
              <Text weight={on ? 'semibold' : 'medium'} numberOfLines={1} maxFontSizeMultiplier={1.2} style={{ color, fontSize: 11, lineHeight: 16 }}>
                {t(p.label)}
              </Text>
            </Pressable>
          );
        })}
      </View>
      <Pressable accessibilityRole="button" accessibilityLabel={t('cards.share')} testID="tab-share" onPress={() => (tick(), router.push('/share'))} style={({ pressed }) => ({ width: TALL, height: TALL, borderRadius: TALL / 2, backgroundColor: c.accent, alignItems: 'center', justifyContent: 'center', transform: [{ scale: pressed ? 0.94 : 1 }], boxShadow: '0 14px 28px -8px rgba(21, 87, 230, 0.6)' })}>
        <Icon name="qr" size={27} color={c.onAccent} />
      </Pressable>
      </View>
    </View>
  );
}
