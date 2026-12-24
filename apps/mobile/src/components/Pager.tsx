import { useEffect, useRef, useState, type ReactElement } from 'react';
import { FlatList, I18nManager, Platform, View, type NativeScrollEvent, type NativeSyntheticEvent, type StyleProp, type ViewStyle } from 'react-native';
import { tick } from '@/lib/haptic';
import { currentLang } from '@/lib/i18n';
import { useColors } from '@/lib/theme';
import { Row, Text } from './ui';

/** Whole pages side by side, one at a time under the finger, from the side the language starts at. */
export function Pager<T>({ pages, keyOf, onAt, go, render, style, testID }: { /** Turns to a page from outside; a new object each time. */ go?: { to: number } | null; pages: T[]; keyOf: (page: T, i: number) => string; onAt: (i: number) => void; render: (page: T, i: number, width: number) => ReactElement; style?: StyleProp<ViewStyle>; testID?: string }) {
  const [w, setW] = useState(0);
  const [now, setNow] = useState(0);
  const list = useRef<FlatList<T>>(null);
  useEffect(() => {
    if (!go || !w || go.to >= pages.length) return;
    if (Platform.OS === 'web' && currentLang() === 'ar') list.current?.scrollToOffset({ offset: -w * go.to, animated: false });
    else list.current?.scrollToIndex({ index: go.to, animated: false });
    setNow(go.to);
    onAt(go.to);
    // Only when it is asked.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [go]);
  // The phone counts from the left whatever the language; a browser counts backwards from the right.
  const follow = ({ nativeEvent: e }: NativeSyntheticEvent<NativeScrollEvent>) => {
    const rtl = Platform.OS === 'web' ? currentLang() === 'ar' : I18nManager.isRTL;
    const x = !rtl ? e.contentOffset.x : Platform.OS === 'web' ? Math.abs(e.contentOffset.x) : e.contentSize.width - e.contentOffset.x - e.layoutMeasurement.width;
    const i = Math.max(0, Math.min(pages.length - 1, Math.round(x / w)));
    if (i === now) return;
    setNow(i);
    tick();
    onAt(i);
  };
  return (
    <View style={style} onLayout={(e) => setW(e.nativeEvent.layout.width)}>
      {w > 0 && (
        <FlatList
          ref={list}
          horizontal
          pagingEnabled
          data={pages}
          keyExtractor={keyOf}
          showsHorizontalScrollIndicator={false}
          getItemLayout={(_, index) => ({ length: w, offset: w * index, index })}
          onScroll={follow}
          scrollEventThrottle={32}
          testID={testID}
          renderItem={({ item, index }) => <View style={{ width: w }}>{render(item, index, w)}</View>}
        />
      )}
    </View>
  );
}

/** Which page is on show: a dot for each, or their count when they are many. */
export function Dots({ count, at, light = false }: { count: number; at: number; /** On the blue. */ light?: boolean }) {
  const c = useColors();
  if (count > 9)
    return (
      <Text size="sm" tone="muted" style={{ textAlign: 'center' }}>
        {`${at + 1} / ${count}`}
      </Text>
    );
  return (
    <Row gap={7} style={{ justifyContent: 'center' }}>
      {Array.from({ length: count }, (_, i) => (
        <View key={i} style={{ width: i === at ? 22 : 8, height: 8, borderRadius: 4, backgroundColor: light ? '#FFFFFF' : i === at ? c.accent : c.faint, opacity: i === at ? 1 : 0.4 }} />
      ))}
    </Row>
  );
}
