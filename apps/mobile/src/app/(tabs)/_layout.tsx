import { Tabs } from 'expo-router';
import { TabBar } from '@/components/TabBar';
import { useColors } from '@/lib/theme';

/** The app's four pages: one's card, one's people, what came of it, and the rest. */
export default function TabsLayout() {
  const c = useColors();
  return (
    <Tabs tabBar={(props) => <TabBar {...props} />} screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: c.canvas } }}>
      <Tabs.Screen name="index" />
      <Tabs.Screen name="leads" />
      <Tabs.Screen name="stats" />
      <Tabs.Screen name="more" />
    </Tabs>
  );
}
