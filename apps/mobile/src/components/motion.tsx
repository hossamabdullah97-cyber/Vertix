import { useEffect, useRef, useState, type ReactNode } from 'react';
import { AccessibilityInfo, Animated, Easing, I18nManager, Platform, Pressable, StyleSheet, type PressableProps, type StyleProp, type ViewStyle } from 'react-native';
import { currentLang } from '@/lib/i18n';

let still = false;
void AccessibilityInfo.isReduceMotionEnabled().then((v) => (still = v), () => undefined);
AccessibilityInfo.addEventListener('reduceMotionChanged', (v) => (still = v));
/** Whether the person asked their phone for less movement. */
export const calm = () => still;

/** 1, or -1 where the app reads from the right: moving things is not turned round by the phone, as laying them out is. */
export const onward = () => ((Platform.OS === 'web' ? currentLang() === 'ar' : I18nManager.isRTL) ? -1 : 1);

const Touch = Animated.createAnimatedComponent(Pressable);

/** Something to tap that gives a little under the finger. */
export function Press({ style, children, give = 0.975, ...rest }: Omit<PressableProps, 'style' | 'children'> & { style?: StyleProp<ViewStyle>; children?: ReactNode; /** How small it gets: a small thing gives more. */ give?: number }) {
  const [scale] = useState(() => new Animated.Value(1));
  const to = (v: number) => !still && !!rest.onPress && !rest.disabled && Animated.spring(scale, { toValue: v, speed: 40, bounciness: 4, useNativeDriver: true }).start();
  return (
    <Touch accessibilityRole="button" {...rest} onPressIn={() => to(give)} onPressOut={() => to(1)} style={[style, { transform: [{ scale }] }]}>
      {children}
    </Touch>
  );
}

/** Comes in from a little below as the screen opens, each a moment after the one before it. */
export function Rise({ index = 0, children, style, touch }: { index?: number; children: ReactNode; style?: StyleProp<ViewStyle>; /** `box-none`: what is behind it can still be tapped around it. */ touch?: 'box-none' }) {
  const [at] = useState(() => new Animated.Value(still ? 1 : 0));
  const first = useRef(index);
  useEffect(() => {
    if (still) return;
    const go = Animated.timing(at, { toValue: 1, duration: 320, delay: Math.min(first.current, 6) * 45, easing: Easing.out(Easing.cubic), useNativeDriver: true });
    go.start();
    return () => go.stop();
  }, [at]);
  return <Animated.View pointerEvents={touch} style={[style, { opacity: at, transform: [{ translateY: at.interpolate({ inputRange: [0, 1], outputRange: [16, 0] }) }] }]}>{children}</Animated.View>;
}

/** A choice's colour behind it, coming and going instead of jumping. */
export function Fill({ on, color, radius }: { on: boolean; color: string; radius: number }) {
  const [at] = useState(() => new Animated.Value(on ? 1 : 0));
  useEffect(() => {
    const go = Animated.timing(at, { toValue: on ? 1 : 0, duration: still ? 0 : 160, easing: Easing.out(Easing.quad), useNativeDriver: true });
    go.start();
    return () => go.stop();
  }, [at, on]);
  return <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: color, borderRadius: radius, opacity: at }]} />;
}

/** The part of a long page under what shows first: drawn once the page has opened, so that it opens at once. */
export function Later({ children }: { children: ReactNode }) {
  const [now, setNow] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setNow(true), 260);
    return () => clearTimeout(timer);
  }, []);
  return now ? children : null;
}

/** A drawing standing up from its foot, the first time it is shown. */
export function Grow({ children }: { children: ReactNode }) {
  const [at] = useState(() => new Animated.Value(still ? 1 : 0));
  useEffect(() => {
    if (still) return;
    const go = Animated.timing(at, { toValue: 1, duration: 420, easing: Easing.out(Easing.cubic), useNativeDriver: true });
    go.start();
    return () => go.stop();
  }, [at]);
  return <Animated.View style={{ opacity: at, transformOrigin: 'bottom', transform: [{ scaleY: at.interpolate({ inputRange: [0, 1], outputRange: [0.35, 1] }) }] }}>{children}</Animated.View>;
}

/** A panel at the foot of the screen, climbing the last of its way as what is behind it darkens. */
export function Climb({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const [at] = useState(() => new Animated.Value(still ? 0 : 56));
  useEffect(() => {
    if (still) return;
    const go = Animated.timing(at, { toValue: 0, duration: 260, easing: Easing.out(Easing.cubic), useNativeDriver: true });
    go.start();
    return () => go.stop();
  }, [at]);
  return <Animated.View style={[style, { transform: [{ translateY: at }] }]}>{children}</Animated.View>;
}

/** A value going round for as long as this is shown; still at `rest` when less movement was asked for. */
export function useLoop(duration: number, { delay = 0, back = false, rest = 1 }: { delay?: number; back?: boolean; rest?: number } = {}) {
  const [at] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (still) return at.setValue(rest);
    const there = Animated.timing(at, { toValue: 1, duration, easing: back ? Easing.inOut(Easing.quad) : Easing.out(Easing.quad), useNativeDriver: true });
    const loop = Animated.loop(back ? Animated.sequence([there, Animated.timing(at, { toValue: 0, duration, easing: Easing.inOut(Easing.quad), useNativeDriver: true })]) : there);
    const wait = setTimeout(() => loop.start(), delay);
    return () => {
      clearTimeout(wait);
      loop.stop();
    };
  }, [at, duration, delay, back, rest]);
  return at;
}
