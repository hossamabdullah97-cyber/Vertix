import { useEffect, useRef, useState, type ReactNode } from 'react';
import { AccessibilityInfo, Animated, Easing, Pressable, type PressableProps, type StyleProp, type ViewStyle } from 'react-native';

let still = false;
void AccessibilityInfo.isReduceMotionEnabled().then((v) => (still = v), () => undefined);
AccessibilityInfo.addEventListener('reduceMotionChanged', (v) => (still = v));
/** Whether the person asked their phone for less movement. */
export const calm = () => still;

const Touch = Animated.createAnimatedComponent(Pressable);

/** Something to tap that gives a little under the finger. */
export function Press({ style, children, ...rest }: Omit<PressableProps, 'style' | 'children'> & { style?: StyleProp<ViewStyle>; children?: ReactNode }) {
  const [scale] = useState(() => new Animated.Value(1));
  const to = (v: number) => !still && Animated.spring(scale, { toValue: v, speed: 40, bounciness: 4, useNativeDriver: true }).start();
  return (
    <Touch accessibilityRole="button" {...rest} onPressIn={() => to(0.975)} onPressOut={() => to(1)} style={[style, { transform: [{ scale }] }]}>
      {children}
    </Touch>
  );
}

/** Comes in from a little below as the screen opens, each a moment after the one before it. */
export function Rise({ index = 0, children, style }: { index?: number; children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const [at] = useState(() => new Animated.Value(still ? 1 : 0));
  const first = useRef(index);
  useEffect(() => {
    if (still) return;
    const go = Animated.timing(at, { toValue: 1, duration: 320, delay: Math.min(first.current, 6) * 45, easing: Easing.out(Easing.cubic), useNativeDriver: true });
    go.start();
    return () => go.stop();
  }, [at]);
  return <Animated.View style={[style, { opacity: at, transform: [{ translateY: at.interpolate({ inputRange: [0, 1], outputRange: [16, 0] }) }] }]}>{children}</Animated.View>;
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
