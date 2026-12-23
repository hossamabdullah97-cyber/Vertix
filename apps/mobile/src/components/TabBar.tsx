import { useEffect, useState } from 'react';
import { Keyboard, Platform, Pressable, View } from 'react-native';
import { router, type Tabs } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { tick } from '@/lib/haptic';
import { useColors, useShadow } from '@/lib/theme';
import { Press } from './motion';
import { Icon, Text } from './ui';

type Props = Parameters<NonNullable<React.ComponentProps<typeof Tabs>['tabBar']>>[0];

const PLACES = [
  { route: 'index', icon: 'home', label: 'tabs.home' },
  { route: 'leads', icon: 'people', label: 'tabs.leads' },
  { route: null, icon: 'qr', label: 'tabs.share' },
  { route: 'stats', icon: 'bars-up', label: 'tabs.stats' },
  { route: 'cards', icon: 'id-card', label: 'tabs.cards' },
] as const;

/** How much of a tab's end the bar covers, so its last line is scrolled clear of it. */
export const TAB_ROOM = 128;

/** The app's places, on a bar floating over the page, with sharing one's card raised in its middle. */
export function TabBar({ state, navigation }: Props) {
  const { t } = useTranslation();
  const c = useColors();
  const shadow = useShadow();
  const { bottom } = useSafeAreaInsets();
  const [typing, setTyping] = useState(false);
  useEffect(() => {
    if (Platform.OS === 'web') return;
    const show = Keyboard.addListener('keyboardDidShow', () => setTyping(true));
    const hide = Keyboard.addListener('keyboardDidHide', () => setTyping(false));
    return () => (show.remove(), hide.remove());
  }, []);
  if (typing) return null;
  const at = state.routes[state.index]?.name;

  return (
    <View pointerEvents="box-none" style={{ position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: 14, paddingBottom: Math.max(bottom, 14) }}>
      <View accessibilityRole="tablist" style={{ flexDirection: 'row', height: 72, borderRadius: 26, backgroundColor: c.surface, boxShadow: `0 14px 36px -8px rgba(11, 18, 36, 0.35), ${shadow}` }}>
        {PLACES.map((p) => {
          if (!p.route)
            return (
              <View key="share" style={{ width: 76, alignItems: 'center' }}>
                <Press
                  testID="tab-share"
                  accessibilityLabel={t(p.label)}
                  onPress={() => {
                    tick();
                    router.push('/share');
                  }}
                  style={{ width: 64, height: 64, marginTop: -22, borderRadius: 22, backgroundColor: c.accent, alignItems: 'center', justifyContent: 'center', boxShadow: '0 12px 22px -8px rgba(21, 87, 230, 0.7)' }}
                >
                  <Icon name={p.icon} size={29} color={c.onAccent} />
                </Press>
              </View>
            );
          const on = at === p.route;
          const color = on ? c.accentText : c.muted;
          return (
            <Pressable
              key={p.route}
              testID={`tab-${p.route}`}
              accessibilityRole="tab"
              accessibilityState={{ selected: on }}
              onPress={() => {
                const route = state.routes.find((r) => r.name === p.route)!;
                const event = navigation.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
                if (on || event.defaultPrevented) return;
                tick();
                navigation.navigate(p.route);
              }}
              style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 1 }}
            >
              <Icon name={p.icon} size={23} color={color} />
              <Text weight={on ? 'semibold' : 'regular'} numberOfLines={1} maxFontSizeMultiplier={1.2} style={{ color, fontSize: 12, lineHeight: 19, textAlign: 'center' }}>
                {t(p.label)}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}
