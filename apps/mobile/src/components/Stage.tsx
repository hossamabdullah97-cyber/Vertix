import { useId, type ReactNode } from 'react';
import { Image, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { Circle, Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { shades } from '@/lib/tint';
import { Text } from './ui';

/**
 * What is drawn over the whole of the box it is in. A phone measures a
 * drawing's 100% inside that box's own margins (a browser does not), so the
 * drawing is given a box with none.
 */
export function Over({ children }: { children: ReactNode }) {
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      {children}
    </View>
  );
}

/** Light over a colour, with wide rings leaving its corner. */
export function Glow({ color, rings = true }: { color: string; rings?: boolean }) {
  const [bright, base, deep] = shades(color);
  const id = useId();
  return (
    <Over>
    <Svg width="100%" height="100%" viewBox="0 0 390 560" preserveAspectRatio="xMidYMid slice">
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
    </Over>
  );
}

/** Shade at the top and foot of a colour or a photo, so what is written over it is read. */
function Shade({ color, strong }: { color: string; strong: boolean }) {
  const id = useId();
  return (
    <Over>
    <Svg width="100%" height="100%" preserveAspectRatio="none" viewBox="0 0 10 100">
      <Defs>
        <LinearGradient id={id} x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor={color} stopOpacity={strong ? 0.5 : 0.12} />
          <Stop offset="0.24" stopColor={color} stopOpacity={0} />
          <Stop offset="0.45" stopColor={color} stopOpacity={0} />
          <Stop offset="0.86" stopColor={color} stopOpacity={strong ? 0.8 : 0.45} />
          <Stop offset="1" stopColor={color} stopOpacity={strong ? 0.86 : 0.5} />
        </LinearGradient>
      </Defs>
      <Rect width="10" height="100" fill={`url(#${id})`} />
    </Svg>
    </Over>
  );
}

/**
 * Whoever the page is about, filling its top: their photo, else the colour that
 * is theirs with their initials. What is written over it is white. A card, which has a look
 * of its own, is drawn by CardTop.
 */
export function Stage({ color, photo, initials, height, lift = 0, style, children }: { color: string; photo?: string | null; initials: string; height: number; /** How much of its foot the sheet after it covers. */ lift?: number; style?: StyleProp<ViewStyle>; children?: ReactNode }) {
  const round = Math.round(Math.min(168, height * 0.32));
  return (
    <View style={[{ height, overflow: 'hidden', backgroundColor: color }, style]}>
      {photo ? <Image source={{ uri: photo }} resizeMode="cover" accessibilityIgnoresInvertColors style={StyleSheet.absoluteFill} /> : <Glow color={color} />}
      {photo ? null : <View style={{ position: 'absolute', top: height * 0.27 - lift * 0.2, start: 0, end: 0, alignItems: 'center' }}>
        <View style={{ width: round, height: round, borderRadius: round / 2, backgroundColor: 'rgba(255, 255, 255, 0.16)', borderWidth: 1, borderColor: 'rgba(255, 255, 255, 0.3)', alignItems: 'center', justifyContent: 'center' }}>
          <Text weight="bold" allowFontScaling={false} style={{ color: '#FFFFFF', fontSize: round * 0.36, lineHeight: round * 0.56, textAlign: 'center' }}>
            {initials}
          </Text>
        </View>
      </View>}
      <Shade color={photo ? '#080E1E' : shades(color)[2]} strong={!!photo} />
      {children}
    </View>
  );
}
