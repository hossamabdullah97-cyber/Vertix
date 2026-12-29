import { useEffect, useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
import { Animated, Easing, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { useKeepInSight } from '@/lib/keep-in-sight';
import { useColors } from '@/lib/theme';
import { calm, onward } from '../motion';
import { Icon, Row, Text } from '../ui';

/**
 * What one part of the card is changed in, at the foot of the screen with the
 * card still in sight and in reach above it. It holds one thing at a time: a
 * back arrow when it was come to from a list, and "Done" always in one place.
 * Over a keyboard it takes the whole room.
 */
export function Drawer({ open, step, tall, title, onBack, onDone, onStand, scroll, children }: {
  open: boolean;
  /** What it holds, by name: another starts at its top. */
  step: string;
  /** How much of the room it takes: a part of it (0 to 1), or so many points. */
  tall: number;
  title: string;
  onBack?: () => void;
  onDone: () => void;
  /** Said once it has come to rest: how much of the room it covers. */
  onStand: (height: number) => void;
  scroll: RefObject<ScrollView | null>;
  children: ReactNode;
}) {
  const { t } = useTranslation('cardEditor');
  const c = useColors();
  const { bottom } = useSafeAreaInsets();
  const [full, setFull] = useState(0);
  const [room, setRoom] = useState(0);
  const [y] = useState(() => new Animated.Value(2000));
  const [came] = useState(() => new Animated.Value(1));
  const [shown, setShown] = useState(open);
  const at = useRef(0);
  useKeepInSight(scroll, at);
  if (open && !shown) setShown(true);

  const typing = room > 0 && room < full - 120;
  const height = typing ? room : Math.round(Math.min(tall > 1 ? tall + bottom : full * tall, full * 0.9));
  const stand = useRef(onStand);
  stand.current = onStand;
  const was = useRef(false);
  useEffect(() => {
    if (!full) return;
    // From just under the screen, however tall it is.
    if (open && !was.current) y.setValue(full);
    was.current = open;
    if (!open) stand.current(0);
    const go = Animated.timing(y, { toValue: open ? room - height : full, duration: calm() ? 0 : typing ? 120 : open ? 280 : 200, easing: Easing.out(Easing.cubic), useNativeDriver: true });
    go.start(({ finished }) => {
      if (!finished) return;
      if (!open) setShown(false);
      else if (!typing) stand.current(height);
    });
    return () => go.stop();
  }, [open, full, room, height, typing, y]);

  // Another thing in it starts at its top, coming in from the side it is read from.
  const last = useRef(step);
  useLayoutEffect(() => {
    if (last.current === step) return;
    last.current = step;
    at.current = 0;
    scroll.current?.scrollTo({ y: 0, animated: false });
    if (calm()) return;
    came.setValue(0);
    const go = Animated.timing(came, { toValue: 1, duration: 200, easing: Easing.out(Easing.cubic), useNativeDriver: true });
    go.start();
    return () => {
      go.stop();
      came.setValue(1);
    };
  }, [step, came, scroll]);

  return (
    // (A browser scrolls what is only hidden, to show what was pressed.)
    <View pointerEvents="box-none" onLayout={(e) => setFull(e.nativeEvent.layout.height)} style={[StyleSheet.absoluteFill, { overflow: Platform.OS === 'web' ? ('clip' as 'hidden') : 'hidden' }]}>
      <KeyboardAvoidingView behavior="padding" pointerEvents="box-none" style={{ flex: 1 }}>
        <View pointerEvents="box-none" onLayout={(e) => setRoom(e.nativeEvent.layout.height)} style={{ flex: 1 }}>
          {shown && full > 0 ? (
            <Animated.View accessibilityViewIsModal={false} testID="drawer" style={{ position: 'absolute', top: 0, start: 0, end: 0, height: full + 60, backgroundColor: c.surface, borderTopLeftRadius: 24, borderTopRightRadius: 24, boxShadow: '0 -10px 28px -12px rgba(15, 28, 58, 0.3)', transform: [{ translateY: y }] }}>
              <View style={{ height }}>
                <Row gap={2} style={{ height: 58, paddingEnd: 8, paddingStart: onBack ? 4 : 18 }}>
                  {onBack ? (
                    <Pressable onPress={onBack} accessibilityRole="button" accessibilityLabel={t('phoneBar.back')} testID="drawer-back" style={{ width: 44, height: 48, alignItems: 'center', justifyContent: 'center' }}>
                      <View style={{ transform: [{ scaleX: onward() * -1 }] }}>
                        <Icon name="arrow" size={20} />
                      </View>
                    </Pressable>
                  ) : null}
                  <Text weight="semibold" accessibilityRole="header" numberOfLines={1} style={{ flex: 1, fontSize: 17, lineHeight: 26 }}>
                    {title}
                  </Text>
                  <Pressable onPress={onDone} accessibilityRole="button" testID="drawer-done" hitSlop={{ top: 6, bottom: 6 }} style={({ pressed }) => ({ minHeight: 38, borderRadius: 19, paddingHorizontal: 20, justifyContent: 'center', backgroundColor: c.main, opacity: pressed ? 0.8 : 1 })}>
                    <Text weight="semibold" style={{ color: c.onMain, fontSize: 14 }}>
                      {t('phoneBar.done')}
                    </Text>
                  </Pressable>
                </Row>
                <ScrollView ref={scroll} keyboardShouldPersistTaps="handled" scrollEventThrottle={32} onScroll={(e) => (at.current = e.nativeEvent.contentOffset.y)} contentContainerStyle={{ paddingHorizontal: 18, paddingTop: 6, paddingBottom: 28 + bottom }} testID="editor-scroll">
                  <Animated.View style={{ opacity: came, transform: [{ translateX: came.interpolate({ inputRange: [0, 1], outputRange: [22 * onward(), 0] }) }] }}>{children}</Animated.View>
                </ScrollView>
              </View>
            </Animated.View>
          ) : null}
        </View>
      </KeyboardAvoidingView>
    </View>
  );
}
