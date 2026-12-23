import { useEffect, useRef, type ReactNode } from 'react';
import { AccessibilityInfo, Animated, Easing, View } from 'react-native';
import { radius, useColors } from '@/lib/theme';
import { Icon, OnTile, Row, Text } from './ui';

export type StageMood = 'rest' | 'wait' | 'busy' | 'good' | 'bad';

/**
 * The large panel looked at while a chip is at the phone: a phone and a card
 * drawn as they should be held, and one line saying what is going on. The
 * same as the website's (apps/web/components/nfc/ChipStage.tsx).
 */
export function ChipStage({ mood, title, body, children }: { mood: StageMood; title: string; body?: string; children?: ReactNode }) {
  const c = useColors();
  const bg = mood === 'good' ? c.successSoft : mood === 'bad' ? c.dangerSoft : mood === 'rest' ? c.surface : c.accentSoft;
  // Read out as it changes: the eyes are on the card, not the screen.
  useEffect(() => {
    if (mood !== 'rest') AccessibilityInfo.announceForAccessibility([title, body].filter(Boolean).join('. '));
  }, [mood, title, body]);
  return (
    <View testID="chip-stage" style={{ backgroundColor: bg, borderRadius: radius.xl, paddingHorizontal: 20, paddingTop: 30, paddingBottom: 24, alignItems: 'center' }}>
      {mood === 'good' || mood === 'bad' ? (
        <View style={{ width: 132, height: 132, borderRadius: 66, backgroundColor: mood === 'good' ? '#059669' : '#DC2626', alignItems: 'center', justifyContent: 'center' }}>
          <Icon name={mood === 'good' ? 'check' : 'x'} size={64} color="#fff" />
        </View>
      ) : (
        <Drawing moving={mood === 'wait'} waves={mood !== 'rest'} />
      )}
      <Text size="xl" weight="semibold" style={{ textAlign: 'center', marginTop: 20 }}>
        {title}
      </Text>
      {body ? (
        <Text tone="muted" style={{ textAlign: 'center', marginTop: 6, maxWidth: 320 }}>
          {body}
        </Text>
      ) : null}
      {children ? (
        <OnTile.Provider value>
          <View style={{ alignSelf: 'stretch', marginTop: 22, gap: 10 }}>{children}</View>
        </OnTile.Provider>
      ) : null}
    </View>
  );
}

function Drawing({ moving, waves }: { moving: boolean; waves: boolean }) {
  const c = useColors();
  const near = useRef(new Animated.Value(1)).current;
  const wave = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    let stop = false;
    let loops: Animated.CompositeAnimation[] = [];
    void AccessibilityInfo.isReduceMotionEnabled().then((still) => {
      if (stop || still) return;
      if (moving)
        loops.push(
          Animated.loop(
            Animated.sequence([
              Animated.timing(near, { toValue: 0, duration: 0, useNativeDriver: true }),
              Animated.timing(near, { toValue: 1, duration: 900, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
              Animated.delay(800),
              Animated.timing(near, { toValue: 0, duration: 450, useNativeDriver: true }),
            ]),
          ),
        );
      if (waves) loops.push(Animated.loop(Animated.timing(wave, { toValue: 1, duration: 2000, easing: Easing.out(Easing.quad), useNativeDriver: true })));
      loops.forEach((l) => l.start());
    });
    return () => {
      stop = true;
      loops.forEach((l) => l.stop());
      loops = [];
      near.setValue(1);
      wave.setValue(0);
    };
  }, [moving, waves, near, wave]);
  return (
    <View style={{ width: 190, height: 150, alignItems: 'center' }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Animated.View style={{ position: 'absolute', top: -20, width: 150, height: 150, borderRadius: 75, backgroundColor: c.accent, opacity: wave.interpolate({ inputRange: [0, 0.05, 1], outputRange: [0, 0.2, 0] }), transform: [{ scale: wave.interpolate({ inputRange: [0, 1], outputRange: [0.45, 1.25] }) }] }} />
      <View style={{ width: 78, height: 150, borderRadius: 18, backgroundColor: c.ink }}>
        <View style={{ position: 'absolute', top: 9, left: 9, width: 22, height: 22, borderRadius: 8, backgroundColor: c.canvas, opacity: 0.3 }} />
      </View>
      <Animated.View
        style={{
          position: 'absolute',
          top: 26,
          width: 92,
          height: 58,
          borderRadius: 11,
          borderWidth: 3,
          borderColor: c.canvas,
          backgroundColor: c.accent,
          alignItems: 'center',
          justifyContent: 'center',
          transform: [
            { translateX: near.interpolate({ inputRange: [0, 1], outputRange: [64, 0] }) },
            { translateY: near.interpolate({ inputRange: [0, 1], outputRange: [34, 0] }) },
            { rotate: near.interpolate({ inputRange: [0, 1], outputRange: ['10deg', '0deg'] }) },
          ],
        }}
      >
        <Icon name="nfc" size={20} color={c.onAccent} />
      </Animated.View>
    </View>
  );
}

/** The things that happen to a chip, ticked as they do. */
export function ChipSteps({ steps, at }: { steps: string[]; at: number }) {
  const c = useColors();
  return (
    <View style={{ alignSelf: 'center', gap: 10 }}>
      {steps.map((label, i) => (
        <Row key={label} gap={12}>
          <View style={{ width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: i < at ? '#059669' : i === at ? c.accent : c.elevated }}>{i <= at && <Icon name={i < at ? 'check' : 'loader'} size={15} color="#fff" />}</View>
          <Text tone={i <= at ? 'ink' : 'muted'}>{label}</Text>
        </Row>
      ))}
    </View>
  );
}
