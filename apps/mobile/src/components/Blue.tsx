import type { ReactNode } from 'react';
import { ScrollView, View } from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { useColors } from '@/lib/theme';
import { FullTop, LightBar } from './hero';
import { Glow } from './Stage';

export const leave = () => (router.canGoBack() ? router.back() : router.replace('/'));

/** A whole screen in one colour, the app's blue unless given another: something held up to somebody else. */
export function Blue({ title, action, color, children }: { title: string; action?: ReactNode; /** One white can be read on (lib/tint). */ color?: string; children: ReactNode }) {
  const c = useColors();
  const { t } = useTranslation();
  const { bottom } = useSafeAreaInsets();
  return (
    <View style={{ flex: 1, backgroundColor: color ?? c.brand }}>
      <Glow color={color ?? c.brand} />
      <LightBar />
      <FullTop title={title} onClose={leave} closeLabel={t('common.close')} action={action} />
      <ScrollView contentContainerStyle={{ flexGrow: 1, paddingHorizontal: 18, paddingTop: 8, paddingBottom: Math.max(bottom, 18) + 8, gap: 18 }}>{children}</ScrollView>
    </View>
  );
}
