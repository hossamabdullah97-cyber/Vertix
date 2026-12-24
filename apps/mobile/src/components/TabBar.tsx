import { useEffect, useState } from 'react';
import { Keyboard, Platform, Pressable, View } from 'react-native';
import { type Tabs } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { awaitsReply, type Lead } from '@/lib/crm';
import { tick } from '@/lib/haptic';
import { useColors } from '@/lib/theme';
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

/** Under a tab's last line. The bar stands below the page, not over it. */
export const TAB_ROOM = 28;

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

  return (
    <View accessibilityRole="tablist" style={{ flexDirection: 'row', backgroundColor: c.surface, borderTopWidth: 1, borderTopColor: c.line, paddingBottom: Math.max(bottom, 6), paddingHorizontal: 6 }}>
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
            style={{ flex: 1, alignItems: 'center', paddingTop: 9, paddingBottom: 5, gap: 3 }}
          >
            <View style={{ width: 60, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? c.accentSoft : 'transparent' }}>
              <Icon name={p.icon} size={24} color={color} />
              {count ? (
                <View style={{ position: 'absolute', top: -3, end: 6, minWidth: 18, height: 18, borderRadius: 9, paddingHorizontal: 4, backgroundColor: c.badge, borderWidth: 1.5, borderColor: c.surface, alignItems: 'center', justifyContent: 'center' }}>
                  <Text weight="semibold" style={{ color: '#FFFFFF', fontSize: 10, lineHeight: 14 }}>
                    {count > 99 ? '99+' : count}
                  </Text>
                </View>
              ) : null}
            </View>
            <Text weight={on ? 'semibold' : 'medium'} numberOfLines={1} maxFontSizeMultiplier={1.3} style={{ color, fontSize: 13, lineHeight: 20 }}>
              {t(p.label)}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}
