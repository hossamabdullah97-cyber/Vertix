import { Tabs } from 'expo-router';
import { StyleSheet, View, type ColorValue } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { Icon } from '@/components/ui';
import { fonts, useColors } from '@/lib/theme';

/** The app's five places: home, the leads, showing one's code to someone, the cards, and the rest. */
export default function TabsLayout() {
  const { t } = useTranslation();
  const c = useColors();
  const { bottom } = useSafeAreaInsets();
  const icon = (name: string) => ({ color }: { color: ColorValue }) => <Icon name={name} size={23} color={String(color)} />;
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: c.accentText,
        tabBarInactiveTintColor: c.muted,
        sceneStyle: { backgroundColor: c.canvas },
        // Room for the Arabic font's taller line, so the labels are never cut.
        tabBarStyle: { backgroundColor: c.canvas, borderTopColor: c.line, borderTopWidth: StyleSheet.hairlineWidth, height: 68 + bottom, paddingTop: 6, paddingBottom: bottom + 4 },
        tabBarLabelStyle: { fontFamily: fonts.regular, fontSize: 12, lineHeight: 20 },
      }}
    >
      <Tabs.Screen name="index" options={{ title: t('tabs.home'), tabBarIcon: icon('home') }} />
      <Tabs.Screen name="leads" options={{ title: t('tabs.leads'), tabBarIcon: icon('user') }} />
      <Tabs.Screen
        name="add"
        options={{
          title: t('tabs.add'),
          tabBarIcon: () => (
            <View style={{ width: 52, height: 38, borderRadius: 14, backgroundColor: c.accent, alignItems: 'center', justifyContent: 'center', marginTop: -4 }}>
              <Icon name="qr" size={21} color={c.onAccent} />
            </View>
          ),
        }}
      />
      <Tabs.Screen name="cards" options={{ title: t('tabs.cards'), tabBarIcon: icon('card') }} />
      <Tabs.Screen name="more" options={{ title: t('tabs.more'), tabBarIcon: icon('menu') }} />
    </Tabs>
  );
}
