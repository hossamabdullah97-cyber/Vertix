import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { Animated, Easing, Keyboard, KeyboardAvoidingView, Platform, Pressable, ScrollView, View } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { useKeepInSight } from '@/lib/keep-in-sight';
import { useColors } from '@/lib/theme';
import { calm, onward } from '../motion';
import { Button, Forward, Icon, Row, Text } from '../ui';

/** What the button at the foot takes, for a field kept in sight over it. */
const FOOT = 80;

/**
 * One page of the editor: its name and the way back at the top, what it asks,
 * and one button at the foot. Going to another, the new one comes in from the
 * side it is read from, starting at its top.
 */
export function EditPage({ step, title, onBack, corner, top, action, still = false, grey = false, notice, children }: {
  /** Which page it is: another one starts at its top. */
  step: string;
  title: string;
  onBack: () => void;
  corner?: ReactNode;
  /** Stays over the scrolling part: the card, while how it looks is chosen. It gives way to a keyboard. */
  top?: ReactNode;
  action?: { label: string; onPress: () => void; testID: string };
  /** Seen but not to be used yet. */
  still?: boolean;
  /** Its things stand in white tiles on the page's grey. */
  grey?: boolean;
  notice?: ReactNode;
  children: ReactNode;
}) {
  const { t } = useTranslation('cardEditor');
  const c = useColors();
  const { bottom } = useSafeAreaInsets();
  const scroll = useRef<ScrollView>(null);
  const at = useRef(0);
  useKeepInSight(scroll, at, action ? FOOT : 0);
  const [typing, setTyping] = useState(false);
  useEffect(() => {
    const on = Keyboard.addListener('keyboardDidShow', () => setTyping(true));
    const off = Keyboard.addListener('keyboardDidHide', () => setTyping(false));
    return () => {
      on.remove();
      off.remove();
    };
  }, []);

  const [came] = useState(() => new Animated.Value(1));
  const last = useRef(step);
  useLayoutEffect(() => {
    if (last.current === step) return;
    last.current = step;
    at.current = 0;
    scroll.current?.scrollTo({ y: 0, animated: false });
    if (calm()) return;
    came.setValue(0);
    const go = Animated.timing(came, { toValue: 1, duration: 210, easing: Easing.out(Easing.cubic), useNativeDriver: true });
    go.start();
    return () => {
      go.stop();
      came.setValue(1);
    };
  }, [step, came]);

  return (
    <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: c.surface }}>
      <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}>
        <Row gap={2} style={{ height: 58, paddingEnd: 10, paddingStart: 4, borderBottomWidth: 1, borderColor: c.line }}>
          <Pressable onPress={onBack} accessibilityRole="button" accessibilityLabel={t('phoneBar.back')} testID="editor-back" style={{ width: 48, height: 48, alignItems: 'center', justifyContent: 'center' }}>
            <BackArrow />
          </Pressable>
          <Text weight="semibold" accessibilityRole="header" numberOfLines={1} style={{ flex: 1, fontSize: 18, lineHeight: 28 }}>
            {title}
          </Text>
          {corner}
        </Row>
        {notice}
        {top ? <View style={typing ? { height: 0, overflow: 'hidden' } : undefined}>{top}</View> : null}
        <ScrollView ref={scroll} keyboardShouldPersistTaps="handled" scrollEventThrottle={32} onScroll={(e) => (at.current = e.nativeEvent.contentOffset.y)} style={{ backgroundColor: grey ? c.page : c.surface }} contentContainerStyle={{ padding: grey ? 16 : 18, paddingBottom: 32 + (action ? 0 : bottom) }} testID="editor-scroll">
          <Animated.View pointerEvents={still ? 'none' : 'auto'} style={{ opacity: came, transform: [{ translateX: came.interpolate({ inputRange: [0, 1], outputRange: [26 * onward(), 0] }) }] }}>{children}</Animated.View>
        </ScrollView>
        {action ? (
          <View style={{ backgroundColor: c.surface, borderTopWidth: 1, borderColor: c.line, paddingHorizontal: 16, paddingTop: 11, paddingBottom: typing ? 11 : Math.max(bottom, 12) }}>
            <Button label={action.label} onPress={action.onPress} testID={action.testID} />
          </View>
        ) : null}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

export function BackArrow({ size = 20 }: { size?: number }) {
  return (
    <View style={{ transform: [{ scaleX: onward() * -1 }] }}>
      <Icon name="arrow" size={size} />
    </View>
  );
}

/** White rows standing together on the page. */
export function Rows({ children }: { children: ReactNode }) {
  const c = useColors();
  return <View style={{ borderRadius: 22, backgroundColor: c.surface, overflow: Platform.OS === 'web' ? ('clip' as 'hidden') : 'hidden' }}>{children}</View>;
}

/**
 * One thing to fill in: whether it is there (a tick) or not yet (its number,
 * or its mark), what it holds, and a word saying what a press does. The whole
 * row is pressed. The next one to do stands out in blue.
 */
export function StepRow({ lead, title, now, done, next = false, first = false, word, onPress, testID }: { /** What stands in the place of the tick until it is done. */ lead: ReactNode; title: string; now: string; done: boolean; next?: boolean; first?: boolean; word: string; onPress: () => void; testID: string }) {
  const c = useColors();
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={[title, now, word].join('. ')} testID={testID} style={({ pressed }) => ({ backgroundColor: next ? c.accentSoft : pressed ? c.canvas : 'transparent', borderTopWidth: first ? 0 : 1, borderColor: c.line })}>
      <Row gap={12} style={{ minHeight: 68, paddingHorizontal: 14, paddingVertical: 9 }}>
        <View style={[{ width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' }, done ? { backgroundColor: c.success } : next ? { backgroundColor: c.accent } : { borderWidth: 2, borderColor: c.lineStrong }]}>{done ? <Icon name="check" size={17} color={c.surface} /> : lead}</View>
        <View style={{ flex: 1 }}>
          <Text weight={done ? 'medium' : 'semibold'} numberOfLines={1}>
            {title}
          </Text>
          <Text size="sm" tone="muted" numberOfLines={next ? 2 : 1}>
            {now}
          </Text>
        </View>
        <View style={{ borderRadius: 18, paddingHorizontal: 15, minHeight: 36, justifyContent: 'center', backgroundColor: next ? c.accent : c.canvas }}>
          <Text weight="semibold" style={{ fontSize: 14, lineHeight: 21, color: next ? c.onAccent : done ? c.ink : c.accentText }}>
            {word}
          </Text>
        </View>
      </Row>
    </Pressable>
  );
}

/** A row that only opens something further. */
export function MoreRow({ icon, title, first = false, onPress, testID }: { icon: string; title: string; first?: boolean; onPress: () => void; testID: string }) {
  const c = useColors();
  return (
    <Pressable onPress={onPress} accessibilityRole="button" testID={testID} style={({ pressed }) => ({ backgroundColor: pressed ? c.canvas : 'transparent', borderTopWidth: first ? 0 : 1, borderColor: c.line })}>
      <Row gap={14} style={{ minHeight: 56, paddingHorizontal: 16 }}>
        <Icon name={icon} size={20} color={c.muted} />
        <Text weight="medium" style={{ flex: 1 }}>
          {title}
        </Text>
        <Forward size={17} color={c.faint} />
      </Row>
    </Pressable>
  );
}
