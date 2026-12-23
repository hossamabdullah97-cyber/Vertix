import type { ReactNode } from 'react';
import { View } from 'react-native';
import { useColors } from '@/lib/theme';
import { Icon, ListItem, Text } from './ui';

/** The mark at the start of a settings row. */
export function Mark({ icon, tone = 'accent' }: { icon: string; tone?: 'accent' | 'danger' }) {
  const c = useColors();
  return (
    <View style={{ width: 42, height: 42, borderRadius: 13, backgroundColor: tone === 'danger' ? c.dangerSoft : c.accentSoft, alignItems: 'center', justifyContent: 'center' }}>
      <Icon name={icon} size={20} color={tone === 'danger' ? c.danger : c.accentText} />
    </View>
  );
}

/** One row of the settings: what it is, how it stands now, and where it leads. */
export function Setting({ icon, title, now, onPress, trailing, tone, testID }: { icon: string; title: string; now?: string | null; onPress?: () => void; trailing?: ReactNode; tone?: 'accent' | 'danger'; testID?: string }) {
  return <ListItem title={title} subtitle={now} subtitleLines={2} leading={<Mark icon={icon} tone={tone} />} trailing={trailing} onPress={onPress} testID={testID} />;
}

export function Hint({ children }: { children: ReactNode }) {
  return (
    <Text size="sm" tone="muted" style={{ marginTop: -8, paddingHorizontal: 4 }}>
      {children}
    </Text>
  );
}
