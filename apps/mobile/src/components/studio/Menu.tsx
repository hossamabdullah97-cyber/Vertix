import { Modal, Pressable } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { useColors } from '@/lib/theme';
import { Climb } from '../motion';
import { Icon, Row, Text } from '../ui';

export interface MenuItem {
  key: string;
  label: string;
  icon: string;
  onPress: () => void;
}

/** What else can be done here, from the foot of the screen. */
export function Menu({ open, onClose, items }: { open: boolean; onClose: () => void; items: MenuItem[] }) {
  const c = useColors();
  const { t } = useTranslation();
  return (
    <Modal visible={open} transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent navigationBarTranslucent>
      <Pressable style={{ flex: 1, backgroundColor: 'rgba(10, 13, 18, 0.5)', justifyContent: 'flex-end' }} onPress={onClose} accessibilityLabel={t('common.close')}>
        <Climb style={{ backgroundColor: c.surface, borderTopStartRadius: 26, borderTopEndRadius: 26 }}>
          <SafeAreaView edges={['bottom']} style={{ paddingVertical: 10 }}>
            {items.map((x) => (
              <Pressable
                key={x.key}
                accessibilityRole="button"
                testID={`menu-${x.key}`}
                onPress={() => {
                  onClose();
                  // Once this has closed: a phone shows one page over another at a time.
                  setTimeout(x.onPress, 260);
                }}
                style={({ pressed }) => ({ backgroundColor: pressed ? c.surface : 'transparent' })}
              >
                <Row gap={15} style={{ minHeight: 56, paddingHorizontal: 22 }}>
                  <Icon name={x.icon} size={21} color={c.muted} />
                  <Text weight="medium">{x.label}</Text>
                </Row>
              </Pressable>
            ))}
          </SafeAreaView>
        </Climb>
      </Pressable>
    </Modal>
  );
}
