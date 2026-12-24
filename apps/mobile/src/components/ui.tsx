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
import { PATHS } from './icon-paths';
import { fonts, radius, useColors, useShadow } from '@/lib/theme';
import { currentLang } from '@/lib/i18n';

/** Whether this is on a grey tile, where a field or a quiet button is white to stand out. */
export const OnTile = createContext(false);
/** What a field, a chip or a quiet button is filled with here. */
export function useFill() {
  const c = useColors();
  return c.canvas;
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

export function Icon({ name, size = 20, color }: { name: string; size?: number; color?: string }) {
  const c = useColors();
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
const SIZES: Record<Size, [number, number]> = { xs: [12, 18], sm: [13, 20], md: [15, 23], lg: [18, 27], xl: [24, 34], xxl: [30, 41] };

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

/** A white card standing on the grey page. */
export function Card({ children, style, padded = true }: { children: ReactNode; style?: StyleProp<ViewStyle>; padded?: boolean }) {
  const c = useColors();
  const shadow = useShadow();
  return (
    <OnTile.Provider value>
      <View style={[{ backgroundColor: c.surface, borderRadius: radius.lg, overflow: 'hidden', boxShadow: shadow }, padded && { padding: 20 }, style]}>{children}</View>
    </OnTile.Provider>
  );
}

/** What a tab opens with: its name, and what can be done there. */
export function PageTitle({ title, action, testID }: { title: string; action?: ReactNode; testID?: string }) {
  return (
    <Row style={{ justifyContent: 'space-between', minHeight: 44 }} gap={12}>
      <Text size="xl" weight="bold" style={{ flex: 1, fontSize: 27, lineHeight: 40 }} numberOfLines={1} testID={testID} accessibilityRole="header">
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
  return <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: c.line }} />;
}

export function SectionTitle({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <Row style={{ justifyContent: 'space-between' }}>
      <Text size="lg" weight="semibold" accessibilityRole="header">
        {children}
      </Text>
      {action}
    </Row>
  );
}

/** A search among what the screen lists. */
export function SearchField({ value, onChange, label, testID }: { value: string; onChange: (v: string) => void; label: string; testID?: string }) {
  const c = useColors();
  const fill = useFill();
  return (
    <Row gap={10} style={{ backgroundColor: fill, borderRadius: radius.md, paddingHorizontal: 16 }}>
      <Icon name="search" size={18} color={c.faint} />
      <TextInput
        value={value}
        onChangeText={onChange}
        placeholder={label}
        placeholderTextColor={c.faint}
        accessibilityLabel={label}
        autoCorrect={false}
        returnKeyType="search"
        style={{ flex: 1, minWidth: 0, minHeight: 50, color: c.ink, fontFamily: fonts.regular, fontSize: 16, textAlign: 'auto' }}
        testID={testID}
      />
    </Row>
  );
}

// ---------------------------------------------------------------- controls

/** `white` and `glass` stand on the blue screens. */
type ButtonKind = 'primary' | 'secondary' | 'ghost' | 'danger' | 'whatsapp' | 'white' | 'glass';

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
  const bg = kind === 'primary' ? c.accent : kind === 'whatsapp' ? c.whatsapp : kind === 'danger' ? c.dangerSoft : kind === 'secondary' ? fill : kind === 'white' ? '#FFFFFF' : kind === 'glass' ? 'rgba(255, 255, 255, 0.16)' : 'transparent';
  const fg = kind === 'primary' || kind === 'whatsapp' || kind === 'glass' ? '#FFFFFF' : kind === 'white' ? '#10141C' : kind === 'danger' ? c.danger : kind === 'ghost' ? c.accentText : c.ink;
  const off = disabled || busy;
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityState={{ disabled: off, busy }}
      onPress={off ? undefined : onPress}
      style={({ pressed }) => [
        {
          minHeight: small ? 44 : 54,
          paddingHorizontal: small ? 14 : 18,
          borderRadius: radius.pill,
          backgroundColor: bg,
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 8,
          opacity: off ? 0.5 : pressed ? 0.8 : 1,
        },
        style,
      ]}
    >
      {busy ? <ActivityIndicator color={fg} /> : icon ? <Icon name={icon} size={small ? 16 : 18} color={fg} /> : null}
      <RNText style={{ color: fg, fontFamily: fonts.medium, fontSize: small ? 14 : 16 }} numberOfLines={1}>{label}</RNText>
    </Pressable>
  );
}

export const Field = forwardRef<TextInput, TextInputProps & { label: string; /** The page's own heading asks for it: the label is only read aloud. */ asked?: boolean; hint?: string; error?: string | null }>(function Field({ label, asked = false, hint, error, style, ...rest }, ref) {
  const c = useColors();
  const fill = useFill();
  return (
    <View style={{ gap: 7 }}>
      {!asked && (
        <Text size="sm" tone="muted">
          {label}
        </Text>
      )}
      <TextInput
        ref={ref}
        placeholderTextColor={c.faint}
        accessibilityLabel={label}
        {...rest}
        style={[
          {
            minHeight: 52,
            borderRadius: radius.md,
            borderWidth: 1.5,
            borderColor: error ? c.danger : fill,
            backgroundColor: fill,
            paddingHorizontal: 16,
            color: c.ink,
            fontFamily: fonts.regular,
            fontSize: 16,
            textAlign: rest.keyboardType === 'email-address' || rest.secureTextEntry ? 'left' : 'auto',
          } as TextStyle,
          style,
        ]}
      />
      {error ? (
        <Text size="xs" tone="danger">
          {error}
        </Text>
      ) : hint ? (
        <Text size="xs" tone="faint">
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
    <Pressable testID={testID} onPress={onPress} accessibilityRole={onPress ? 'button' : undefined} style={({ pressed }) => ({ backgroundColor: pressed && onPress ? c.elevated : 'transparent' })}>
      <Row gap={14} style={{ paddingHorizontal: tile ? 18 : 0, paddingVertical: 13, minHeight: 60 }}>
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
        {trailing ?? (onPress ? <Forward color={c.faint} /> : null)}
      </Row>
    </Pressable>
  );
}

const FACES = ['#7A3FF2', '#0E7C86', '#B4471B', '#1F6F43', '#A32857', '#3E5C76', '#1557E6', '#8A5A00'];

/** Initials on a colour from the name: the same person is the same colour everywhere. */
export function Avatar({ name, size = 40 }: { name: string | null | undefined; size?: number }) {
  const label = (name ?? '').trim();
  const words = label.split(/\s+/).filter(Boolean);
  // Arabic letters join: a space keeps the two apart.
  const initials = words.slice(0, 2).map((p) => [...p][0]?.toUpperCase() ?? '').join(/[\u0600-\u06FF]/.test(label) ? ' ' : '') || '?';
  let h = 0;
  for (const ch of label) h = (h * 31 + ch.codePointAt(0)!) % 9973;
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: FACES[h % FACES.length], alignItems: 'center', justifyContent: 'center' }}>
      <RNText allowFontScaling={false} style={{ color: '#fff', fontFamily: fonts.semibold, fontSize: size * 0.33 }}>{initials}</RNText>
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
    <View style={{ backgroundColor: bg, borderRadius: 8, paddingHorizontal: 8, paddingVertical: 2, alignSelf: 'flex-start' }}>
      <RNText style={{ color: fg, fontFamily: fonts.medium, fontSize: 12, lineHeight: 19 }}>{label}</RNText>
    </View>
  );
}

export function Empty({ icon, title, body, action }: { icon: string; title: string; body?: string; action?: ReactNode }) {
  const c = useColors();
  const fill = useFill();
  return (
    <View style={{ alignItems: 'center', paddingVertical: 36, paddingHorizontal: 24, gap: 10 }}>
      <View style={{ width: 60, height: 60, borderRadius: 20, backgroundColor: fill, alignItems: 'center', justifyContent: 'center' }}>
        <Icon name={icon} size={26} color={c.faint} />
      </View>
      <Text weight="semibold" style={{ textAlign: 'center' }}>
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
            hitSlop={{ top: 4, bottom: 4 }}
            style={{ paddingHorizontal: 16, minHeight: 42, justifyContent: 'center', borderRadius: 21, backgroundColor: on ? c.ink : fill }}
          >
            <RNText style={{ color: on ? c.page : c.ink, fontFamily: on ? fonts.medium : fonts.regular, fontSize: 14 }}>{o.label}</RNText>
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
    <Row gap={12} style={{ paddingHorizontal: 18, paddingVertical: 13, minHeight: 60 }}>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text weight="medium">{title}</Text>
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
  const [at] = useState(() => new Animated.Value(1));
  useEffect(() => {
    const go = Animated.loop(Animated.sequence([Animated.timing(at, { toValue: 0.55, duration: 700, useNativeDriver: true }), Animated.timing(at, { toValue: 1, duration: 700, useNativeDriver: true })]));
    go.start();
    return () => go.stop();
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
        <Ghost key={i} height={76} />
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
