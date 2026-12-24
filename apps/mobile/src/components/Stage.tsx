import { useId, type ReactNode } from 'react';
import { Image, StyleSheet, useWindowDimensions, View, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { Circle, Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { shades } from '@/lib/tint';
import { Text } from './ui';

/** Light over a colour, with wide rings leaving its corner. */
export function Glow({ color, rings = true }: { color: string; rings?: boolean }) {
  const [bright, base, deep] = shades(color);
  const id = useId();
  return (
    <Svg width="100%" height="100%" viewBox="0 0 390 560" preserveAspectRatio="xMidYMid slice" style={StyleSheet.absoluteFill}>
      <Defs>
        <LinearGradient id={id} x1="0" y1="0" x2="0.75" y2="1">
          <Stop offset="0" stopColor={bright} />
          <Stop offset="0.5" stopColor={base} />
          <Stop offset="1" stopColor={deep} />
        </LinearGradient>
      </Defs>
      <Rect width="390" height="560" fill={`url(#${id})`} />
      {rings && Array.from({ length: 11 }, (_, i) => <Circle key={i} cx={330} cy={90} r={60 + i * 42} fill="none" stroke="#FFFFFF" strokeOpacity={0.1} />)}
    </Svg>
  );
}

/** Shade at the top and foot of a picture, so what is written over it is read. */
function Shade({ color, strong }: { color: string; strong: boolean }) {
  const id = useId();
  return (
    <Svg width="100%" height="100%" preserveAspectRatio="none" viewBox="0 0 10 100" style={StyleSheet.absoluteFill}>
      <Defs>
        <LinearGradient id={id} x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor={color} stopOpacity={strong ? 0.5 : 0.12} />
          <Stop offset="0.24" stopColor={color} stopOpacity={0} />
          <Stop offset="0.45" stopColor={color} stopOpacity={0} />
          <Stop offset="0.86" stopColor={color} stopOpacity={strong ? 0.86 : 0.45} />
          <Stop offset="1" stopColor={color} stopOpacity={strong ? 0.9 : 0.5} />
        </LinearGradient>
      </Defs>
      <Rect width="10" height="100" fill={`url(#${id})`} />
    </Svg>
  );
}

/**
 * Whoever the page is about, filling its top: their photo or, when there is
 * none, the colour that is theirs with their initials. What is written over it
 * is white in either case.
 */
export function Stage({ photo: given, cover, color, initials, height, lift = 0, style, children }: { photo?: string | null; /** Stands behind the initials when there is no photo of them. */ cover?: string | null; color: string; initials?: string; height: number; /** How much of its foot the sheet after it covers. */ lift?: number; style?: StyleProp<ViewStyle>; children?: ReactNode }) {
  const { width } = useWindowDimensions();
  // A drawing with no ground of its own is a logo: it is shown whole, in the circle.
  const logo = given && /\.png(\?|$)/i.test(given) ? given : null;
  const photo = logo ? null : given;
  const behind = photo || cover;
  const round = Math.round(Math.min(168, height * 0.32));
  return (
    <View style={[{ height, overflow: 'hidden', backgroundColor: color }, style]}>
      {behind ? <Image source={{ uri: behind }} resizeMode="cover" accessibilityIgnoresInvertColors style={{ position: 'absolute', top: 0, start: 0, end: 0, height: Math.max(height, width) }} /> : <Glow color={color} />}
      {!photo && (logo || initials) ? (
        <View style={{ position: 'absolute', top: height * 0.27 - lift * 0.2, start: 0, end: 0, alignItems: 'center' }}>
          <View style={{ width: round, height: round, borderRadius: round / 2, backgroundColor: cover ? color : 'rgba(255, 255, 255, 0.16)', borderWidth: cover ? 4 : 1, borderColor: cover ? '#FFFFFF' : 'rgba(255, 255, 255, 0.3)', overflow: 'hidden', alignItems: 'center', justifyContent: 'center' }}>
            {logo ? <Image source={{ uri: logo }} resizeMode="contain" accessibilityIgnoresInvertColors style={{ width: round, height: round, backgroundColor: '#FFFFFF' }} /> : null}
            <Text weight="bold" allowFontScaling={false} style={{ color: '#FFFFFF', fontSize: round * 0.36, lineHeight: round * 0.56, textAlign: 'center' }}>
              {logo ? '' : initials}
            </Text>
          </View>
        </View>
      ) : null}
      <Shade color={behind ? '#080E1E' : shades(color)[2]} strong={!!behind} />
      {children}
    </View>
  );
}
