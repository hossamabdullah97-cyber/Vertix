import { useState, type ReactNode } from 'react';
import { View } from 'react-native';
import Svg, { Circle, Line, Path } from 'react-native-svg';
import { currentLang } from '@/lib/i18n';
import { useColors, useShadow } from '@/lib/theme';
import { Press } from './motion';
import { Icon, Row, Text } from './ui';

type Point = [number, number];
/** The days across the width, in the direction the language reads. */
function points(values: number[], w: number, h: number, top: number): Point[] {
  const max = Math.max(...values, 1);
  const rtl = currentLang() === 'ar';
  return values.map((v, i) => {
    const x = values.length > 1 ? (i / (values.length - 1)) * w : w / 2;
    return [rtl ? w - x : x, h - (v / max) * (h - top)];
  });
}
/** A soft line through the points, never past them. */
export function curve(p: Point[]): string {
  return p
    .map(([x, y], i) => {
      if (!i) return `M${x.toFixed(1)} ${y.toFixed(1)}`;
      const [a, b] = p[i - 1]!;
      const mid = (a + x) / 2;
      return `C${mid.toFixed(1)} ${b.toFixed(1)} ${mid.toFixed(1)} ${y.toFixed(1)} ${x.toFixed(1)} ${y.toFixed(1)}`;
    })
    .join('');
}
const under = (p: Point[], h: number) => `${curve(p)}L${p[p.length - 1]![0].toFixed(1)} ${h}L${p[0]![0].toFixed(1)} ${h}Z`;

/** How a number went, day by day: one line, its shade, and its last day marked. */
export function AreaChart({ values, height, labels, label, dot = true }: { values: number[]; height: number; /** Under the days: said for some of them, empty for the rest. */ labels?: string[]; label: string; dot?: boolean }) {
  const c = useColors();
  const [w, setW] = useState(0);
  const edge = dot ? 8 : 2;
  const p = w ? points(values, w - edge * 2, height - 4, dot ? 12 : 5).map(([x, y]): Point => [x + edge, y]) : [];
  const last = p[p.length - 1];
  // A letter for each day, or a date for some of them.
  const room = labels?.every((l) => l.length < 3) ? 18 : 60;
  return (
    <View onLayout={(e) => setW(e.nativeEvent.layout.width)} accessible accessibilityRole="image" accessibilityLabel={label}>
      <View style={{ height }}>
        {last && (
          <Svg width={w} height={height}>
            {dot && [0.05, 0.5, 1].map((y) => <Line key={y} x1={0} x2={w} y1={y * (height - 4)} y2={y * (height - 4)} stroke={c.line} />)}
            <Path d={under(p, height - 4)} fill={c.accentSoft} />
            <Path d={curve(p)} fill="none" stroke={c.accent} strokeWidth={dot ? 3 : 2.4} strokeLinecap="round" />
            {dot && <Circle cx={last[0]} cy={last[1]} r={6} fill={c.accent} stroke={c.surface} strokeWidth={3} />}
          </Svg>
        )}
      </View>
      {labels && w > 0 && (
        <View style={{ height: 20 }}>
          {/* From the side the language starts at, which the phone turns by itself. */}
          {labels.map((l, i) =>
            l ? (
              <View key={i} style={{ position: 'absolute', start: Math.max(0, Math.min(w - room, edge + (i / Math.max(1, labels.length - 1)) * (w - edge * 2) - room / 2)), width: room }}>
                <Text size="xs" tone="muted" style={{ textAlign: 'center' }} numberOfLines={1}>
                  {l}
                </Text>
              </View>
            ) : null,
          )}
        </View>
      )}
    </View>
  );
}

/** Up or down against the days before; nothing when there is nothing to compare with. */
export function Change({ pct, big = false }: { pct: number | null; big?: boolean }) {
  const c = useColors();
  if (pct === null) return null;
  const same = Math.round(Math.abs(pct)) === 0;
  const up = pct > 0;
  return (
    <View style={{ backgroundColor: same ? c.canvas : up ? c.successSoft : c.dangerSoft, borderRadius: 8, paddingHorizontal: 7 }}>
      <Text weight="semibold" style={{ color: same ? c.muted : up ? c.success : c.danger, fontSize: big ? 14 : 12, lineHeight: big ? 24 : 20 }}>
        {`\u2066${same ? '' : up ? '+' : '−'}${Math.min(999, Math.round(Math.abs(pct)))}%\u2069`}
      </Text>
    </View>
  );
}

/** One number, how it changed, and how it went. */
export function NumberTile({ icon, label, value, pct, values, onPress, testID }: { icon: string; label: string; value: string; pct: number | null; values: number[]; onPress?: () => void; testID?: string }) {
  const c = useColors();
  const shadow = useShadow();
  return (
    <Press onPress={onPress} disabled={!onPress} testID={testID} accessibilityLabel={`${label}: ${value}`} style={{ flex: 1, backgroundColor: c.surface, borderRadius: 22, padding: 15, boxShadow: shadow }}>
      <Row style={{ justifyContent: 'space-between' }}>
        <Text weight="bold" style={{ fontSize: 28, lineHeight: 38 }}>
          {value}
        </Text>
        <Change pct={pct} />
      </Row>
      <AreaChart values={values} height={36} dot={false} label={label} />
      <Row gap={6} style={{ marginTop: 6 }}>
        <Icon name={icon} size={16} color={c.muted} />
        <Text size="sm" tone="muted" numberOfLines={1} style={{ flex: 1 }}>
          {label}
        </Text>
      </Row>
    </Press>
  );
}

/** Things in order of how much, each a bar against the first. */
export function BarRow({ lead, label, value, share, onPress }: { lead?: ReactNode; label: string; value: string; share: number; onPress?: () => void }) {
  const c = useColors();
  return (
    <Press onPress={onPress} disabled={!onPress} style={{ paddingVertical: 10 }}>
      <Row gap={12}>
        {lead}
        <View style={{ flex: 1 }}>
          <Row style={{ justifyContent: 'space-between' }}>
            <Text weight="medium" numberOfLines={1} style={{ flex: 1 }}>
              {label}
            </Text>
            <Text weight="semibold">{value}</Text>
          </Row>
          <View style={{ height: 8, borderRadius: 4, backgroundColor: c.canvas, overflow: 'hidden', marginTop: 5 }}>
            <View style={{ width: `${share > 0 ? Math.max(2, Math.round(share * 100)) : 0}%`, height: '100%', borderRadius: 4, backgroundColor: c.accent }} />
          </View>
        </View>
      </Row>
    </Press>
  );
}
