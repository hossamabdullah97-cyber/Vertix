import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from 'react';
import { Animated, Easing, KeyboardAvoidingView, PanResponder, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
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
 * Over a keyboard it takes the whole room. Its head is pulled down to see the
 * whole card, and up for more of what it holds: what is written in it stays.
 */
export function Drawer({ open, step, tall, low, still = false, title, onBack, onDone, onStand, scroll, children }: {
  open: boolean;
  /** What it holds, by name: another starts at its top. */
  step: string;
  /** How much of the room it takes: a part of it (0 to 1), or so many points. */
  tall: number;
  /** What is left of it once pulled down. */
  low: number;
  /** Seen but not to be used yet. */
  still?: boolean;
  title: string;
  onBack?: () => void;
  onDone: () => void;
  /** Said once it has come to rest: how much of the room it covers. */
  onStand: (height: number) => void;
  scroll: RefObject<ScrollView | null>;
  children: ReactNode;
}) {
  const { t } = useTranslation('cardEditor');
  const { t: app } = useTranslation();
  const c = useColors();
  const { bottom } = useSafeAreaInsets();
  const [full, setFull] = useState(0);
  const [room, setRoom] = useState(0);
  /** What stands over it on the screen: the keyboard is measured from the top of that. */
  const [above, setAbove] = useState(0);
  const outer = useRef<View>(null);
  const [y] = useState(() => new Animated.Value(2000));
  const [came] = useState(() => new Animated.Value(1));
  const [shown, setShown] = useState(open);
  const at = useRef(0);
  const [stands, setStands] = useState<{ at: 'low' | 'rest' | 'high'; step: string }>({ at: 'rest', step });
  const [pulled, setPulled] = useState(false);
  useKeepInSight(scroll, at);
  if (open && !shown) setShown(true);

  const typing = room > 0 && room < full - 120;
  const rest = Math.round(Math.min(tall > 1 ? tall + bottom : full * tall, full * 0.9));
  const high = Math.round(full * 0.94);
  // Another thing in it, or the same one opened again, stands where it should, wherever it was last pulled to.
  if (stands.at !== 'rest' && (!open || stands.step !== step)) setStands({ at: 'rest', step });
  const now = stands.step === step && open ? stands.at : 'rest';
  const height = typing ? room : now === 'low' ? low : now === 'high' ? high : rest;
  const stand = useRef(onStand);
  stand.current = onStand;
  const was = useRef(false);
  useEffect(() => {
    if (!full) return;
    // From just under the screen, however tall it is.
    if (open && !was.current) y.setValue(full);
    was.current = open;
    if (!open) stand.current(0);
    if (pulled) return;
    const go = Animated.timing(y, { toValue: open ? room - height : full, duration: calm() ? 0 : typing ? 120 : open ? 280 : 200, easing: Easing.out(Easing.cubic), useNativeDriver: true });
    go.start(({ finished }) => {
      if (!finished) return;
      if (!open) setShown(false);
      else if (!typing) stand.current(Math.min(height, rest));
    });
    return () => go.stop();
  }, [open, full, room, height, rest, typing, pulled, y]);

  const pull = useMemo(() => {
    const top = room - height;
    const drop = (dy: number) => {
      setPulled(false);
      const near = ([['low', low], ['rest', rest], ['high', high]] as const).reduce((a, b) => (Math.abs(height - dy - b[1]) < Math.abs(height - dy - a[1]) ? b : a));
      setStands({ at: near[0], step });
    };
    return PanResponder.create({
      // Its buttons keep their taps; only a pull is taken.
      onMoveShouldSetPanResponderCapture: (_e, g) => !typing && Math.abs(g.dy) > 7 && Math.abs(g.dy) > Math.abs(g.dx),
      onPanResponderGrant: () => setPulled(true),
      onPanResponderMove: (_e, g) => y.setValue(Math.max(room - high, Math.min(room - low, top + g.dy))),
      onPanResponderRelease: (_e, g) => drop(g.dy + g.vy * 140),
      onPanResponderTerminate: () => drop(0),
    });
  }, [room, height, low, rest, high, step, typing, y]);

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
    <View
      ref={outer}
      pointerEvents="box-none"
      onLayout={(e) => {
        setFull(e.nativeEvent.layout.height);
        outer.current?.measureInWindow((_x, top) => setAbove(top || 0));
      }}
      style={[StyleSheet.absoluteFill, { overflow: Platform.OS === 'web' ? ('clip' as 'hidden') : 'hidden' }]}>
      <KeyboardAvoidingView behavior="padding" keyboardVerticalOffset={above} pointerEvents="box-none" style={{ flex: 1 }}>
        <View pointerEvents="box-none" onLayout={(e) => setRoom(e.nativeEvent.layout.height)} style={{ flex: 1 }}>
          {shown && full > 0 ? (
            <Animated.View accessibilityViewIsModal={false} testID="drawer" style={{ position: 'absolute', top: 0, start: 0, end: 0, height: full + 60, backgroundColor: c.surface, borderTopLeftRadius: 24, borderTopRightRadius: 24, boxShadow: '0 -10px 28px -12px rgba(15, 28, 58, 0.3)', transform: [{ translateY: y }] }}>
              <View style={{ height: pulled ? high : height }}>
                <View {...pull.panHandlers} testID="drawer-head">
                <Pressable onPress={() => setStands({ at: now === 'low' ? 'rest' : 'low', step })} disabled={typing} accessibilityRole="button" accessibilityLabel={app(now === 'low' ? 'editor.tap.raise' : 'editor.tap.lower')} testID="drawer-handle" style={{ height: 18, alignItems: 'center', justifyContent: 'center' }} hitSlop={{ bottom: 6 }}>
                  <View style={{ width: 40, height: 5, borderRadius: 3, backgroundColor: c.lineStrong }} />
                </Pressable>
                <Row gap={2} style={{ height: 50, paddingEnd: 10, paddingStart: onBack ? 4 : 18 }}>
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
                </View>
                <ScrollView ref={scroll} keyboardShouldPersistTaps="handled" scrollEventThrottle={32} onScroll={(e) => (at.current = e.nativeEvent.contentOffset.y)} contentContainerStyle={{ paddingHorizontal: 18, paddingTop: 6, paddingBottom: 28 + bottom }} testID="editor-scroll">
                  <Animated.View pointerEvents={still ? 'none' : 'auto'} style={{ opacity: came, transform: [{ translateX: came.interpolate({ inputRange: [0, 1], outputRange: [22 * onward(), 0] }) }] }}>{children}</Animated.View>
                </ScrollView>
              </View>
            </Animated.View>
          ) : null}
        </View>
      </KeyboardAvoidingView>
    </View>
  );
}
