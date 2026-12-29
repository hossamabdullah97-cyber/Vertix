import { useLayoutEffect, useRef, type ReactNode } from 'react';
import { Animated, Easing } from 'react-native';
import { calm, onward } from './motion';

/**
 * Going from one of the four pages to another: the new one comes in quickly,
 * from the side its tab is on. Only what is already drawn moves (no page is
 * drawn again for it), and a page that is left waits unseen for its next turn.
 */
interface Page {
  seen: Animated.Value;
  from: Animated.Value;
}
const pages = new Map<string, Page>();
const pageOf = (route: string) => {
  const has = pages.get(route) ?? { seen: new Animated.Value(0), from: new Animated.Value(0) };
  pages.set(route, has);
  return has;
};

const STEP = 18;

/** Told by the tab bar which page is open. */
export function useTabMotion(routes: { name: string }[], index: number) {
  const was = useRef<number | null>(null);
  useLayoutEffect(() => {
    const before = was.current;
    was.current = index;
    const now = pageOf(routes[index]!.name);
    routes.forEach((r, i) => {
      if (i !== index) pageOf(r.name).seen.setValue(0);
    });
    // The first page, and with less movement asked for: simply there.
    if (before === null || before === index || calm()) {
      now.from.setValue(0);
      now.seen.setValue(1);
      return;
    }
    now.from.setValue((index > before ? STEP : -STEP) * onward());
    Animated.parallel([
      Animated.timing(now.seen, { toValue: 1, duration: 170, easing: Easing.out(Easing.quad), useNativeDriver: true }),
      Animated.timing(now.from, { toValue: 0, duration: 230, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
    ]).start();
    // The routes are the same four for as long as the app is open.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [index]);
}

export function TabPage({ route, children }: { route: string; children: ReactNode }) {
  const p = pageOf(route);
  return <Animated.View style={{ flex: 1, opacity: p.seen, transform: [{ translateX: p.from }] }}>{children}</Animated.View>;
}
