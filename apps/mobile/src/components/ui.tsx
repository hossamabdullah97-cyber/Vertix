import { createContext, forwardRef, useContext, useEffect, useState, type ReactNode } from 'react';
import {
  ActivityIndicator,
  Animated,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text as RNText,
  TextInput,
  View,
  type PressableProps,
  type ScrollViewProps,
  type StyleProp,
  type TextInputProps,
  type TextProps,
  type TextStyle,
  type ViewStyle,
} from 'react-native';
import { useTranslation } from 'react-i18next';
import Svg, { Path } from 'react-native-svg';
import { SafeAreaView, type Edge } from 'react-native-safe-area-context';
import { GLYPHS, OUTLINES } from './glyphs';
import { PATHS } from './icon-paths';
import { fonts, radius, useColors, useShadow } from '@/lib/theme';
import { shades } from '@/lib/tint';
import { currentLang } from '@/lib/i18n';
import { calm, Fill, Press } from './motion';

/** Whether this is on a white sheet, where a field or a quiet button is grey; on the page itself they are white. */
export const OnTile = createContext(false);
/** What a field, a chip or a quiet button is filled with here. */
export function useFill() {
  const c = useColors();
  return useContext(OnTile) ? c.canvas : c.surface;
}

// ---------------------------------------------------------------- icon

/** The Vertex mark: a V of two cards leaning together (apps/web/components/brand/VMark.tsx). */
export function VMark({ size = 24, color }: { size?: number; color?: string }) {
  const c = useColors();
  return (
    <Svg width={size} height={size} viewBox="0 0 100 100" fill={color ?? c.accentText}>
      <Path d="M4.54 14.51A2.50 2.50 0 0 1 6.83 11.00L28.37 11.00A2.50 2.50 0 0 1 30.66 12.49L62.78 85.49A2.50 2.50 0 0 1 60.49 89.00L38.95 89.00A2.50 2.50 0 0 1 36.66 87.51Z" />
      <Path d="M69.34 12.49A2.50 2.50 0 0 1 71.63 11.00L93.17 11.00A2.50 2.50 0 0 1 95.46 14.51L68.37 76.06A1.50 1.50 0 0 1 65.63 76.06L53.94 49.51A2.50 2.50 0 0 1 53.94 47.49Z" />
    </Svg>
  );
}

/** The mark on its blue tile. */
export function Logo({ size = 44 }: { size?: number }) {
  const c = useColors();
  return (
    <View style={{ width: size, height: size, borderRadius: size * 0.27, backgroundColor: c.accent, alignItems: 'center', justifyContent: 'center' }}>
      <VMark size={size * 0.56} color={c.onAccent} />
    </View>
  );
}

export function Icon({ name, size = 20, color, outline = false }: { name: string; size?: number; color?: string; /** Drawn by its edge only: a tab that is not the open one. */ outline?: boolean }) {
  const c = useColors();
  const glyph = (outline && OUTLINES[name]) || GLYPHS[name];
  if (glyph)
    return (
      <Svg width={size} height={size} style={{ flexShrink: 0 }} viewBox="0 0 256 256" fill={color ?? c.ink}>
        <Path d={glyph} />
      </Svg>
    );
  return (
    <Svg width={size} height={size} style={{ flexShrink: 0 }} viewBox="0 0 24 24" fill="none" stroke={color ?? c.ink} strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
      <Path d={PATHS[name] ?? PATHS.link} />
    </Svg>
  );
}

/** The "go on" chevron, pointing the way the language reads. */
export function Forward({ color, size = 16 }: { color?: string; size?: number }) {
  return (
    <View style={{ transform: [{ scaleX: currentLang() === 'ar' ? -1 : 1 }] }}>
      <Icon name="chevron-right" size={size} color={color} />
    </View>
  );
}

// ---------------------------------------------------------------- text

type Tone = 'ink' | 'muted' | 'faint' | 'accent' | 'danger' | 'success' | 'warning' | 'onAccent';
type Size = 'xs' | 'sm' | 'md' | 'lg' | 'xl' | 'xxl';
const SIZES: Record<Size, [number, number]> = { xs: [12, 18], sm: [13.5, 20], md: [15, 23], lg: [17, 26], xl: [22, 33], xxl: [28, 40] };

/**
 * The side the app reads from, whatever script the words are in: an Arabic
 * name in the English app starts where the rest does. Phones flip "left"
 * themselves in Arabic; the browser build does not.
 */
export const startSide = (): TextStyle['textAlign'] => (Platform.OS === 'web' && currentLang() === 'ar' ? 'right' : 'left');

export function Text({
  size = 'md',
  tone = 'ink',
  weight = 'regular',
  style,
  ...rest
}: TextProps & { size?: Size; tone?: Tone; weight?: keyof typeof fonts }) {
  const c = useColors();
  const color = tone === 'accent' ? c.accentText : tone === 'onAccent' ? c.onAccent : c[tone];
  const [fontSize, lineHeight] = SIZES[size];
  return <RNText {...rest} style={[{ color, fontSize, lineHeight, fontFamily: fonts[weight], textAlign: startSide(), writingDirection: 'auto' }, style]} />;
}

// ---------------------------------------------------------------- layout

/** A screen: the canvas, inside the safe area, scrolling when it is long. */
export function Screen({
  children,
  scroll = true,
  edges = ['top'],
  refreshControl,
  contentStyle,
  hero,
}: {
  children: ReactNode;
  scroll?: boolean;
  edges?: Edge[];
  refreshControl?: ScrollViewProps['refreshControl'];
  contentStyle?: StyleProp<ViewStyle>;
  /** Opens with a Hero, which reaches the very top and sides itself. */
  hero?: ReactNode;
}) {
  const c = useColors();
  return (
    <SafeAreaView edges={edges} style={{ flex: 1, backgroundColor: c.page }}>
      {scroll ? (
        <ScrollView contentContainerStyle={hero ? undefined : [{ padding: 18, paddingBottom: 36, gap: 18 }, contentStyle]} keyboardShouldPersistTaps="handled" refreshControl={refreshControl}>
          {hero}
          {hero ? <View style={[{ paddingHorizontal: 18, paddingBottom: 36, gap: 18 }, contentStyle]}>{children}</View> : children}
        </ScrollView>
      ) : (
        <View style={[{ flex: 1 }, contentStyle]}>{children}</View>
      )}
    </SafeAreaView>
  );
}

/** Things that belong together, on one white sheet. Without `padded` its rows take their own room. */
export function Card({ children, style, padded = true }: { children: ReactNode; style?: StyleProp<ViewStyle>; padded?: boolean }) {
  const c = useColors();
  const shadow = useShadow();
  return (
    <OnTile.Provider value>
      <View style={[{ backgroundColor: c.surface, borderRadius: radius.lg, paddingHorizontal: EDGE, paddingVertical: padded ? EDGE : 6, boxShadow: shadow }, style]}>{children}</View>
    </OnTile.Provider>
  );
}
/** A sheet's own margin, which its rows run over when pressed. */
const EDGE = 16;

/** What a tab opens with: its name, and what can be done there. */
export function PageTitle({ title, action, testID }: { title: string; action?: ReactNode; testID?: string }) {
  return (
    <Row style={{ justifyContent: 'space-between', minHeight: 44 }} gap={12}>
      <Text size="xl" weight="bold" style={{ flex: 1, fontSize: 20, lineHeight: 30 }} numberOfLines={1} testID={testID} accessibilityRole="header">
        {title}
      </Text>
      {action}
    </Row>
  );
}

export function Row({ children, gap = 8, style, align = 'center' }: { children: ReactNode; gap?: number; style?: StyleProp<ViewStyle>; align?: ViewStyle['alignItems'] }) {
  return <View style={[{ flexDirection: 'row', alignItems: align, gap }, style]}>{children}</View>;
}

export function Divider() {
  const c = useColors();
  // Between rows room does what a line would; it is kept for parts that are not rows.
  return useContext(OnTile) ? null : <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: c.line }} />;
}

export function SectionTitle({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <Row style={{ justifyContent: 'space-between' }}>
      <Text weight="semibold" accessibilityRole="header" style={{ paddingHorizontal: 4 }}>
        {children}
      </Text>
      {action}
    </Row>
  );
}

/** A search among what the screen lists. */
export function SearchField({ value, onChange, label, autoFocus, testID }: { value: string; onChange: (v: string) => void; label: string; autoFocus?: boolean; testID?: string }) {
  const c = useColors();
  const fill = useFill();
  return (
    <Row gap={10} style={{ backgroundColor: fill, borderRadius: radius.pill, paddingHorizontal: 17 }}>
      <Icon name="search" size={18} color={c.faint} />
      <TextInput
        value={value}
        autoFocus={autoFocus}
        onChangeText={onChange}
        placeholder={label}
        placeholderTextColor={c.faint}
        accessibilityLabel={label}
        autoCorrect={false}
        returnKeyType="search"
        style={{ flex: 1, minWidth: 0, minHeight: 48, color: c.ink, fontFamily: fonts.regular, fontSize: 15, textAlign: 'auto' }}
        testID={testID}
      />
    </Row>
  );
}

// ---------------------------------------------------------------- controls

/** `white` and `glass` stand on the blue screens. */
type ButtonKind = 'primary' | 'soft' | 'secondary' | 'ghost' | 'danger' | 'whatsapp' | 'white' | 'glass';

export function Button({
  label,
  onPress,
  kind = 'primary',
  icon,
  busy = false,
  disabled = false,
  style,
  testID,
  small = false,
}: {
  label: string;
  onPress?: PressableProps['onPress'];
  kind?: ButtonKind;
  icon?: string;
  busy?: boolean;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
  testID?: string;
  small?: boolean;
}) {
  const c = useColors();
  const fill = useFill();
  const bg = kind === 'primary' ? c.main : kind === 'soft' ? c.accentSoft : kind === 'whatsapp' ? c.whatsapp : kind === 'danger' ? c.dangerSoft : kind === 'secondary' ? fill : kind === 'white' ? '#FFFFFF' : kind === 'glass' ? 'rgba(255, 255, 255, 0.16)' : 'transparent';
  const fg = kind === 'primary' ? c.onMain : kind === 'whatsapp' || kind === 'glass' ? '#FFFFFF' : kind === 'soft' ? c.accentText : kind === 'white' ? '#10141C' : kind === 'danger' ? c.danger : kind === 'ghost' ? c.accentText : c.ink;
  const off = disabled || busy;
  // Not ready yet: quiet, rather than a pale copy of itself.
  const waits = disabled && !busy && (kind === 'primary' || kind === 'whatsapp');
  const ink = waits ? c.faint : fg;
  return (
    <Press
      give={small ? 0.96 : 0.975}
      testID={testID}
      accessibilityState={{ disabled: off, busy }}
      onPress={off ? undefined : onPress}
      hitSlop={small ? 5 : undefined}
      style={[
        {
          minHeight: small ? 40 : 54,
          paddingHorizontal: small ? 16 : 22,
          borderRadius: radius.pill,
          backgroundColor: waits ? c.elevated : bg,
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 8,
          opacity: off && !waits ? 0.5 : 1,
        },
        style,
      ]}
    >
      {busy ? <ActivityIndicator color={fg} /> : icon ? <Icon name={icon} size={small ? 17 : 20} color={ink} /> : null}
      <RNText style={{ color: ink, fontFamily: fonts.semibold, fontSize: small ? 14 : 16 }} numberOfLines={1}>{label}</RNText>
    </Press>
  );
}

/**
 * What is typed, with its name inside the same shape: in the middle while it is
 * empty, small above the words once there are some. One line tall, not two.
 */
export const Field = forwardRef<TextInput, TextInputProps & { label: string; hint?: string; error?: string | null }>(function Field({ label, hint, error, style, onFocus, onBlur, placeholder, ...rest }, ref) {
  const c = useColors();
  const fill = useFill();
  const [here, setHere] = useState(false);
  const up = here || !!(rest.value ?? rest.defaultValue) || !!rest.multiline;
  return (
    <View style={{ gap: 6 }}>
      <View style={{ borderRadius: radius.md, backgroundColor: fill, borderWidth: 1.5, borderColor: error ? c.danger : here ? c.accent : fill }}>
        <View pointerEvents="none" style={{ position: 'absolute', start: 14, end: 14, top: up ? 8 : 0, bottom: up ? undefined : 0, justifyContent: 'center' }}>
          <Text numberOfLines={1} maxFontSizeMultiplier={1.3} tone="faint" style={up ? { fontSize: 11.5, lineHeight: 17 } : undefined}>
            {label}
          </Text>
        </View>
        <TextInput
          ref={ref}
          placeholderTextColor={c.faint}
          accessibilityLabel={label}
          placeholder={up ? placeholder : undefined}
          {...rest}
          onFocus={(e) => (setHere(true), onFocus?.(e))}
          onBlur={(e) => (setHere(false), onBlur?.(e))}
          style={[
            {
              minHeight: 56,
              paddingHorizontal: 14,
              paddingTop: 23,
              paddingBottom: 6,
              color: c.ink,
              fontFamily: fonts.regular,
              fontSize: 15.5,
              textAlign: rest.keyboardType === 'email-address' || rest.secureTextEntry ? 'left' : 'auto',
              ...(Platform.OS === 'web' ? { outlineStyle: 'none' } : {}),
            } as TextStyle,
            style,
            rest.multiline ? { paddingTop: 24 } : null,
          ]}
        />
      </View>
      {error ? (
        <Text size="xs" tone="danger" style={{ paddingHorizontal: 4 }}>
          {error}
        </Text>
      ) : hint ? (
        <Text size="xs" tone="faint" style={{ paddingHorizontal: 4 }}>
          {hint}
        </Text>
      ) : null}
    </View>
  );
});

/** A row in a list: an icon or avatar, a title and a line under it, and where it leads. */
export function ListItem({
  title,
  subtitle,
  leading,
  trailing,
  onPress,
  testID,
  subtitleLines = 2,
}: {
  title: string;
  subtitle?: string | null;
  leading?: ReactNode;
  trailing?: ReactNode;
  onPress?: () => void;
  testID?: string;
  subtitleLines?: number;
}) {
  const c = useColors();
  const tile = useContext(OnTile);
  return (
    <Pressable testID={testID} onPress={onPress} accessibilityRole={onPress ? 'button' : undefined} style={({ pressed }) => ({ backgroundColor: pressed && onPress ? c.canvas : 'transparent', borderRadius: 18, marginHorizontal: tile ? -EDGE : -10, paddingHorizontal: tile ? EDGE : 10 })}>
      <Row gap={13} style={{ paddingVertical: 9, minHeight: 58 }}>
        {leading}
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text weight="medium" numberOfLines={1}>
            {title}
          </Text>
          {subtitle ? (
            <Text size="sm" tone="muted" numberOfLines={subtitleLines}>
              {subtitle}
            </Text>
          ) : null}
        </View>
        {trailing ? <View>{trailing}</View> : onPress ? <Forward color={c.lineStrong} size={14} /> : null}
      </Row>
    </Pressable>
  );
}

const FACES = ['#6A4BE0', '#0E8C7F', '#C2521B', '#1F7A4A', '#B02F63', '#45658A', '#1557E6', '#9A6200'];
/** The colour a name always has. */
export function faceColor(name: string | null | undefined): string {
  let h = 0;
  for (const ch of (name ?? '').trim()) h = (h * 31 + ch.codePointAt(0)!) % 9973;
  return FACES[h % FACES.length]!;
}
/** The first letters of a name. Arabic letters join: a space keeps the two apart. */
export function initialsOf(name: string | null | undefined): string {
  const label = (name ?? '').trim();
  const words = label.split(/\s+/).filter(Boolean);
  return words.slice(0, 2).map((p) => [...p][0]?.toUpperCase() ?? '').join(/[\u0600-\u06FF]/.test(label) ? ' ' : '') || '?';
}

/** One colour into another, corner to corner, drawn by the view itself: a list of a hundred faces needs no drawing of its own for each. */
const slant = (from: string, to: string): ViewStyle => {
  const image = `linear-gradient(135deg, ${from}, ${to})`;
  return Platform.OS === 'web' ? ({ backgroundImage: image } as ViewStyle) : { experimental_backgroundImage: image };
};

/** Initials on a colour from the name: the same person is the same colour everywhere. */
export function Avatar({ name, size = 40 }: { name: string | null | undefined; size?: number }) {
  const color = faceColor(name);
  const [bright, , deep] = shades(color);
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: color, ...slant(`${bright}8C`, `${deep}8C`), overflow: 'hidden', alignItems: 'center', justifyContent: 'center' }}>
      <RNText allowFontScaling={false} style={{ color: '#fff', fontFamily: fonts.semibold, fontSize: size * 0.36 }}>{initialsOf(name)}</RNText>
    </View>
  );
}

export function Badge({ label, tone = 'neutral' }: { label: string; tone?: 'neutral' | 'accent' | 'success' | 'warning' | 'danger' }) {
  const c = useColors();
  const map = {
    neutral: [c.elevated, c.ink],
    accent: [c.accentSoft, c.accentText],
    success: [c.successSoft, c.success],
    warning: [c.warningSoft, c.warning],
    danger: [c.dangerSoft, c.danger],
  } as const;
  const [bg, fg] = map[tone];
  return (
    <View style={{ backgroundColor: bg, borderRadius: 11, paddingHorizontal: 9, paddingVertical: 2, alignSelf: 'flex-start' }}>
      <RNText style={{ color: fg, fontFamily: fonts.semibold, fontSize: 12, lineHeight: 19 }}>{label}</RNText>
    </View>
  );
}

export function Empty({ icon, title, body, action }: { icon: string; title: string; body?: string; action?: ReactNode }) {
  const c = useColors();
  return (
    <View style={{ alignItems: 'center', paddingVertical: 36, paddingHorizontal: 24, gap: 10 }}>
      <View style={{ width: 64, height: 64, borderRadius: 32, backgroundColor: c.accentSoft, alignItems: 'center', justifyContent: 'center' }}>
        <Icon name={icon} size={28} color={c.accentText} />
      </View>
      <Text size="lg" weight="semibold" style={{ textAlign: 'center' }}>
        {title}
      </Text>
      {body ? (
        <Text size="sm" tone="muted" style={{ textAlign: 'center' }}>
          {body}
        </Text>
      ) : null}
      {action}
    </View>
  );
}

/** A row of choices, one picked. */
export function Segmented<T extends string>({ value, options, onChange, wrap = false }: { value: T; options: { value: T; label: string }[]; onChange: (v: T) => void; /** All of them in sight, on a second line when one is not enough. */ wrap?: boolean }) {
  const c = useColors();
  const fill = useFill();
  return (
    <Choices wrap={wrap}>
      {options.map((o) => {
        const on = o.value === value;
        return (
          <Pressable
            key={o.value}
            accessibilityRole="button"
            accessibilityState={{ selected: on }}
            onPress={() => onChange(o.value)}
            hitSlop={{ top: 6, bottom: 6 }}
            style={{ paddingHorizontal: 17, minHeight: 40, justifyContent: 'center', borderRadius: 20, backgroundColor: fill }}
          >
            <Fill on={on} color={c.main} radius={20} />
            <RNText style={{ color: on ? c.onMain : c.ink, fontFamily: on ? fonts.semibold : fonts.medium, fontSize: 14 }}>{o.label}</RNText>
          </Pressable>
        );
      })}
    </Choices>
  );
}

function Choices({ wrap, children }: { wrap: boolean; children: ReactNode }) {
  if (wrap) return <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{children}</View>;
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0 }} contentContainerStyle={{ gap: 8, paddingVertical: 2 }}>
      {children}
    </ScrollView>
  );
}

/** An on/off switch in the accent colour. */
export function Toggle({ value, onChange, label, disabled, testID }: { value: boolean; onChange: (v: boolean) => void; label: string; disabled?: boolean; testID?: string }) {
  const c = useColors();
  // The browser build draws a right-to-left switch with its knob outside the track; phones mirror their own.
  return (
    <View style={Platform.OS === 'web' ? { direction: 'ltr' } : undefined}>
      <Switch
        testID={testID}
        value={value}
        onValueChange={onChange}
        disabled={disabled}
        accessibilityLabel={label}
        trackColor={{ false: c.lineStrong, true: c.accent }}
        thumbColor="#FFFFFF"
        ios_backgroundColor={c.lineStrong}
      />
    </View>
  );
}

/** A row with a title, a line under it, and a switch. */
export function ToggleRow({ title, hint, value, onChange, disabled, testID }: { title: string; hint?: string; value: boolean; onChange: (v: boolean) => void; disabled?: boolean; testID?: string }) {
  return (
    <Row gap={12} style={{ paddingVertical: 8, minHeight: 50 }}>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text>{title}</Text>
        {hint ? (
          <Text size="xs" tone="faint">
            {hint}
          </Text>
        ) : null}
      </View>
      <Toggle value={value} onChange={onChange} label={title} disabled={disabled} testID={testID} />
    </Row>
  );
}

/** A page that slides up over the screen, with a title and a way to close it. */
export function Sheet({
  visible,
  title,
  onClose,
  closeLabel,
  doneLabel,
  top,
  children,
}: {
  visible: boolean;
  title: string;
  onClose: () => void;
  closeLabel: string;
  /** A word ("Done") in place of the ✕, for a page whose changes are already kept. */
  doneLabel?: string;
  /** Stays above the scrolling part (a preview, a search). */
  top?: ReactNode;
  children: ReactNode;
}) {
  const c = useColors();
  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <KeyboardAvoidingView behavior="padding" style={{ flex: 1, backgroundColor: c.page }}>
        <Row style={{ justifyContent: 'space-between', paddingHorizontal: 18, paddingVertical: 14 }}>
          <Text size="lg" weight="semibold" style={{ flex: 1 }} numberOfLines={1}>
            {title}
          </Text>
          <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel={doneLabel ?? closeLabel} hitSlop={12} style={{ padding: 4 }} testID="sheet-close">
            {doneLabel ? (
              <Text tone="accent" weight="semibold">
                {doneLabel}
              </Text>
            ) : (
              <Icon name="x" size={22} color={c.muted} />
            )}
          </Pressable>
        </Row>
        {top}
        <ScrollView contentContainerStyle={{ padding: 18, paddingBottom: 40, gap: 18 }} keyboardShouldPersistTaps="handled">
          {children}
        </ScrollView>
      </KeyboardAvoidingView>
    </Modal>
  );
}

/** Where something is about to be: its shape, breathing. */
export function Ghost({ height, style }: { height: number; style?: StyleProp<ViewStyle> }) {
  const c = useColors();
  const [at] = useState(() => new Animated.Value(0));
  useEffect(() => {
    // Only for what takes a while: something that comes at once is not flashed before.
    const show = Animated.timing(at, { toValue: 1, delay: 110, duration: 160, useNativeDriver: true });
    const breathe = Animated.loop(Animated.sequence([Animated.timing(at, { toValue: 0.55, duration: 700, useNativeDriver: true }), Animated.timing(at, { toValue: 1, duration: 700, useNativeDriver: true })]));
    show.start(({ finished }) => finished && !calm() && breathe.start());
    return () => (show.stop(), breathe.stop());
  }, [at]);
  return <Animated.View accessible={false} style={[{ height, borderRadius: radius.lg, backgroundColor: c.surface, opacity: at }, style]} />;
}

/** A page about to open: what most of them are made of, a wide block and rows under it. */
export function LoadingPage({ rows = 4 }: { rows?: number }) {
  const { t } = useTranslation();
  return (
    <View accessible accessibilityRole="progressbar" accessibilityLabel={t('common.loading')} style={{ flex: 1, padding: 18, gap: 12 }}>
      <Ghost height={150} style={{ marginBottom: 6 }} />
      {Array.from({ length: rows }, (_, i) => (
        <Ghost key={i} height={52} />
      ))}
    </View>
  );
}

export function Loading() {
  const c = useColors();
  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 40 }}>
      <ActivityIndicator color={c.accent} />
    </View>
  );
}

export function Notice({ tone = 'neutral', children }: { tone?: 'neutral' | 'danger' | 'success' | 'warning'; children: ReactNode }) {
  const c = useColors();
  const bg = tone === 'danger' ? c.dangerSoft : tone === 'success' ? c.successSoft : tone === 'warning' ? c.warningSoft : c.surface;
  const fg = tone === 'danger' ? 'danger' : tone === 'success' ? 'success' : tone === 'warning' ? 'warning' : 'muted';
  return (
    <View accessibilityRole={tone === 'danger' ? 'alert' : undefined} style={{ backgroundColor: bg, borderRadius: radius.md, paddingHorizontal: 16, paddingVertical: 13 }}>
      <Text size="sm" tone={fg}>
        {children}
      </Text>
    </View>
  );
}
