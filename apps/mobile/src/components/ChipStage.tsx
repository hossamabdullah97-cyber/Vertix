import { useEffect, type ReactNode } from 'react';
import { AccessibilityInfo, Animated, View } from 'react-native';
import { useColors } from '@/lib/theme';
import { useLoop } from './motion';
import { Icon, Row, Text } from './ui';

export type StageMood = 'rest' | 'wait' | 'busy' | 'good' | 'bad';
const SIZE = 210;

/**
 * What is looked at while a chip is at the phone, on the blue: a mark with
 * waves going out of it, and one line saying what is going on.
 */
export function ChipStage({ mood, title, body, children }: { mood: StageMood; title: string; body?: string; children?: ReactNode }) {
  const c = useColors();
  // Read out as it changes: the eyes are on the card, not the screen.
  useEffect(() => {
    if (mood !== 'rest') AccessibilityInfo.announceForAccessibility([title, body].filter(Boolean).join('. '));
  }, [mood, title, body]);
  const mark = mood === 'good' ? { icon: 'check', color: '#0B7A48' } : mood === 'bad' ? { icon: 'x', color: '#C4281C' } : { icon: 'nfc', color: c.brand };
  return (
    <View testID="chip-stage" style={{ alignItems: 'center', paddingTop: 20 }}>
      <View style={{ width: SIZE, height: SIZE, alignItems: 'center', justifyContent: 'center' }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        {mood === 'wait' || mood === 'busy' ? (
          <>
            <Wave delay={0} />
            <Wave delay={700} />
            <Wave delay={1400} />
          </>
        ) : (
          <View style={{ position: 'absolute', width: SIZE * 0.86, height: SIZE * 0.86, borderRadius: SIZE, borderWidth: 2, borderColor: 'rgba(255, 255, 255, 0.3)' }} />
        )}
        <View style={{ width: 112, height: 112, borderRadius: 36, backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center', boxShadow: '0 16px 32px -12px rgba(4, 16, 60, 0.6)' }}>
          <Icon name={mark.icon} size={56} color={mark.color} />
        </View>
      </View>
      <Text weight="bold" style={{ color: '#FFFFFF', fontSize: 21, lineHeight: 32, textAlign: 'center', marginTop: 14 }}>
        {title}
      </Text>
      {body ? (
        <Text style={{ color: '#FFFFFF', opacity: 0.92, textAlign: 'center', marginTop: 6, maxWidth: 330 }}>
          {body}
        </Text>
      ) : null}
      {children ? <View style={{ alignSelf: 'stretch', marginTop: 24, gap: 10 }}>{children}</View> : null}
    </View>
  );
}

function Wave({ delay }: { delay: number }) {
  const at = useLoop(2100, { delay, rest: 0.6 });
  return (
    <Animated.View
      style={{
        position: 'absolute',
        width: SIZE,
        height: SIZE,
        borderRadius: SIZE / 2,
        borderWidth: 2,
        borderColor: '#FFFFFF',
        opacity: at.interpolate({ inputRange: [0, 0.05, 1], outputRange: [0, 0.9, 0] }),
        transform: [{ scale: at.interpolate({ inputRange: [0, 1], outputRange: [0.5, 1.2] }) }],
      }}
    />
  );
}

/** The things that happen to a chip, ticked as they do. */
export function ChipSteps({ steps, at }: { steps: string[]; at: number }) {
  return (
    <View style={{ alignSelf: 'center', gap: 12 }}>
      {steps.map((label, i) => (
        <Row key={label} gap={12}>
          <View style={{ width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: i <= at ? '#FFFFFF' : 'rgba(255, 255, 255, 0.2)' }}>{i <= at && <Icon name={i < at ? 'check' : 'loader'} size={15} color={i < at ? '#0B7A48' : '#1557E6'} />}</View>
          <Text weight={i === at ? 'semibold' : 'regular'} style={{ color: '#FFFFFF', opacity: i <= at ? 1 : 0.8 }}>
            {label}
          </Text>
        </Row>
      ))}
    </View>
  );
}
