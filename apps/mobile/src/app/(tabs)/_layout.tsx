import { Tabs } from 'expo-router';
import { TabBar } from '@/components/TabBar';
import { TabPage } from '@/components/tab-motion';
import { useColors } from '@/lib/theme';

/** The app's four pages: one's card, one's people, what came of it, and the rest. */
export default function TabsLayout() {
  const c = useColors();
  return (
    <Tabs tabBar={(props) => <TabBar {...props} />} screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: c.page } }} screenLayout={({ route, children }) => <TabPage route={route.name}>{children}</TabPage>}>
      <Tabs.Screen name="index" />
      <Tabs.Screen name="leads" />
      <Tabs.Screen name="stats" />
      <Tabs.Screen name="more" />
    </Tabs>
  );
}
