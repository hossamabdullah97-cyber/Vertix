import type { ReactNode } from 'react';
import { View } from 'react-native';
import { useTint, type Tint } from '@/lib/theme';
import { Icon, ListItem, Text } from './ui';

/** The same thing wears the same colour everywhere. */
const WEARS: Record<string, Tint> = {
  check: 'teal', send: 'green', nfc: 'blue', people: 'violet', users: 'violet', settings: 'grey', wallet: 'green', layers: 'amber', 'bars-up': 'blue', calendar: 'red', building: 'grey', 'file-text': 'amber', upload: 'teal',
  bell: 'amber', lock: 'grey', globe: 'blue', qr: 'violet', help: 'teal', shield: 'green', download: 'blue', mail: 'red', briefcase: 'amber', 'chart-bar': 'teal', 'user-plus': 'green', scan: 'amber', plus: 'blue', monitor: 'grey', 'id-card': 'blue', grid: 'grey', camera: 'violet', clock: 'amber', tag: 'teal', bolt: 'amber', eye: 'blue', user: 'blue',
};

/** The mark at the start of a row. */
export function Mark({ icon, tone = 'accent', size = 40 }: { icon: string; tone?: 'accent' | 'danger'; size?: number }) {
  const tint = useTint()(tone === 'danger' ? 'red' : (WEARS[icon] ?? 'blue'));
  return (
    <View style={{ width: size, height: size, borderRadius: size * 0.34, backgroundColor: tint.soft, alignItems: 'center', justifyContent: 'center' }}>
      <Icon name={icon} size={size * 0.52} color={tint.ink} />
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
