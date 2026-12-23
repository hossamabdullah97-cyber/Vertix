import { Tabs } from 'expo-router';
import { TabBar } from '@/components/TabBar';
import { useColors } from '@/lib/theme';

/** The app's four places; sharing one's card stands in the middle of their bar and opens over them. */
export default function TabsLayout() {
  const c = useColors();
  return (
    <Tabs tabBar={(props) => <TabBar {...props} />} screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: c.canvas } }}>
      <Tabs.Screen name="index" />
      <Tabs.Screen name="leads" />
      <Tabs.Screen name="stats" />
      <Tabs.Screen name="cards" />
    </Tabs>
  );
}
