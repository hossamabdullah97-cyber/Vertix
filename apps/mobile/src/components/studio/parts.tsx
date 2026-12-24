import { Children, useEffect, useRef, useState, type ReactNode } from 'react';
import { FlatList, Modal, PanResponder, Pressable, ScrollView, TextInput, View, type LayoutChangeEvent } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { fonts, radius, useColors } from '@/lib/theme';
import { currentLang } from '@/lib/i18n';
import { sameColor } from '@/web/covers';
import { HEX } from '@/web/look';
import { Icon, OnTile, Row, Text, Toggle, useFill } from '../ui';

/** The small parts the editor is made of, as the website's Studio has them (apps/web/components/studio/lookParts.tsx, parts.tsx). */

export function Part({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) {
  return (
    <View>
      <Text weight="semibold">{title}</Text>
      {hint ? (
        <Text size="sm" tone="muted">
          {hint}
        </Text>
      ) : null}
      <View style={{ marginTop: 10 }}>{children}</View>
    </View>
  );
}

/** Choices in a row that is swiped, to the edges of the page; the one in use is in sight as it opens. */
export function Swipe({ label, children, at, inset = 18 }: { label: string; children: ReactNode; /** Which child is in use. */ at?: number; inset?: number }) {
  const ref = useRef<ScrollView>(null);
  const width = useRef(0);
  const items = Children.toArray(children);
  const seen = useRef(false);
  return (
    <ScrollView
      ref={ref}
      horizontal
      showsHorizontalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
      accessibilityLabel={label}
      onLayout={(e) => (width.current = e.nativeEvent.layout.width)}
      style={{ marginHorizontal: -inset, flexGrow: 0 }}
      contentContainerStyle={{ gap: 10, paddingHorizontal: inset, paddingVertical: 6 }}
    >
      {items.map((x, i) => (
        <View
          key={i}
          onLayout={
            i === at
              ? (e: LayoutChangeEvent) => {
                  if (seen.current) return;
                  seen.current = true;
                  const { x: left, width: w } = e.nativeEvent.layout;
                  if (left + w > width.current - inset || left < 0) ref.current?.scrollTo({ x: Math.max(0, left - (width.current - w) / 2), animated: false });
                }
              : undefined
          }
        >
          {x}
        </View>
      ))}
    </ScrollView>
  );
}

/** What is in use is ringed in ink, with a line of the page between. */
export function useRing() {
  const c = useColors();
  const page = useFill() === c.canvas ? c.surface : c.canvas;
  return (on: boolean, r: number) => ({ borderRadius: r, boxShadow: on ? `0 0 0 3px ${page}, 0 0 0 5.5px ${c.ink}` : undefined });
}

/** One choice said in a word. */
export function Word({ on, onPick, children, testID }: { on: boolean; onPick: () => void; children: ReactNode; testID?: string }) {
  const ring = useRing();
  const fill = useFill();
  return (
    <Pressable onPress={onPick} accessibilityRole="button" accessibilityState={{ selected: on }} testID={testID} style={[{ minHeight: 48, justifyContent: 'center', paddingHorizontal: 18, backgroundColor: fill }, ring(on, radius.md)]}>
      <Text numberOfLines={1}>{children}</Text>
    </Pressable>
  );
}

export function Swatch({ color, on, onPick, size = 44, testID }: { color: string; on: boolean; onPick: () => void; size?: number; testID?: string }) {
  const ring = useRing();
  return <Pressable onPress={onPick} accessibilityRole="button" accessibilityLabel={color} accessibilityState={{ selected: on }} testID={testID} style={[{ width: size, height: size, backgroundColor: color, borderWidth: 1, borderColor: 'rgba(20, 23, 28, 0.15)' }, ring(on, 13)]} />;
}

/** Colours to pick from, and any other by eye or by its code: a company knows its own. */
export function Colors({ name, value, offered, onPick, extra }: { name: string; value: string; offered: readonly string[]; onPick: (hex: string) => void; extra?: ReactNode }) {
  const { t } = useTranslation('cardEditor');
  const c = useColors();
  const fill = useFill();
  const [code, setCode] = useState<string | null>(null);
  const [any, setAny] = useState(false);
  const list = [...new Set(offered.map((x) => x.toUpperCase()))];
  return (
    <>
      <Swipe label={name} at={list.findIndex((x) => sameColor(x, value)) + (extra ? 1 : 0)}>
        {extra}
        {list.map((x) => (
          <Swatch key={x} color={x} on={sameColor(x, value)} onPick={() => onPick(x)} />
        ))}
      </Swipe>
      <Row gap={10} style={{ marginTop: 6, height: 54, borderRadius: radius.md, backgroundColor: fill, paddingStart: 9, paddingEnd: 16 }}>
        <Pressable onPress={() => setAny(!any)} accessibilityRole="button" accessibilityLabel={t('look.anyColor', { name })} style={{ width: 44, height: 38, borderRadius: 10, backgroundColor: value, borderWidth: 1, borderColor: 'rgba(20, 23, 28, 0.15)' }} testID="any-color" />
        <TextInput
          accessibilityLabel={t('look.colorCode', { name })}
          value={code ?? value.toUpperCase()}
          maxLength={7}
          autoCorrect={false}
          autoCapitalize="characters"
          onChangeText={(raw) => {
            const v = raw.trim();
            setCode(v);
            const hex = v.startsWith('#') ? v : `#${v}`;
            if (HEX.test(hex)) onPick(hex.toUpperCase());
          }}
          onBlur={() => setCode(null)}
          style={{ flex: 1, minWidth: 0, height: '100%', color: c.ink, fontFamily: fonts.regular, fontSize: 16, textAlign: 'left' }}
          testID="color-code"
        />
        <Text size="sm" tone="muted" style={{ flexShrink: 0 }}>
          {t('look.code')}
        </Text>
      </Row>
      {any && <AnyColor value={value} onPick={onPick} />}
    </>
  );
}

const hsv = (hex: string): [number, number, number] => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255) as [number, number, number];
  const [hi, lo] = [Math.max(r, g, b), Math.min(r, g, b)];
  const d = hi - lo;
  const h = !d ? 0 : hi === r ? ((g - b) / d + 6) % 6 : hi === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h * 60, hi ? d / hi : 0, hi];
};
const hexOf = (h: number, s: number, v: number) => {
  const f = (n: number) => {
    const k = (n + h / 60) % 6;
    return Math.round((v - v * s * Math.max(0, Math.min(k, 4 - k, 1))) * 255);
  };
  return `#${[f(5), f(3), f(1)].map((x) => x.toString(16).padStart(2, '0')).join('')}`.toUpperCase();
};

/** Any colour by eye: which one, how strong and how light. */
function AnyColor({ value, onPick }: { value: string; onPick: (hex: string) => void }) {
  // Kept as it is slid: black has no hue of its own to come back to.
  const [now, setNow] = useState(() => hsv(HEX.test(value) ? value : '#1557E6'));
  const set = (i: 0 | 1 | 2, v: number) => {
    const next = [...now] as [number, number, number];
    next[i] = v;
    // A grey has no hue to see change: moving along the hues gives it one.
    if (i === 0 && next[1] < 0.15) next[1] = 0.7;
    if (i === 0 && next[2] < 0.15) next[2] = 0.7;
    setNow(next);
    onPick(hexOf(...next));
  };
  const [h, s, v] = now;
  return (
    <View style={{ gap: 4, marginTop: 8 }}>
      <Track value={h / 360} onChange={(x) => set(0, Math.min(359, x * 360))} colors={[0, 60, 120, 180, 240, 300, 359].map((x) => hexOf(x, 1, 1))} />
      <Track value={s} onChange={(x) => set(1, x)} colors={[hexOf(h, 0, v), hexOf(h, 1, v)]} />
      <Track value={v} onChange={(x) => set(2, x)} colors={['#000000', hexOf(h, s, 1)]} />
    </View>
  );
}

/** A line to slide along; from the side the language reads from. */
function Track({ value, onChange, colors, label }: { value: number; onChange: (v: number) => void; colors?: string[]; label?: string }) {
  const c = useColors();
  const width = useRef(1);
  const start = useRef(0);
  const rtl = currentLang() === 'ar';
  const act = useRef(onChange);
  act.current = onChange;
  const responder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      // Slid across, not down: the page still scrolls under a finger that lands here.
      onMoveShouldSetPanResponder: (_e, g) => Math.abs(g.dx) > Math.abs(g.dy),
      onPanResponderTerminationRequest: (_e, g) => Math.abs(g.dy) > Math.abs(g.dx) + 6,
      onPanResponderGrant: (e) => {
        start.current = e.nativeEvent.locationX;
        const x = start.current / width.current;
        act.current(Math.max(0, Math.min(1, currentLang() === 'ar' ? 1 - x : x)));
      },
      onPanResponderMove: (_e, g) => {
        const x = (start.current + g.dx) / width.current;
        act.current(Math.max(0, Math.min(1, currentLang() === 'ar' ? 1 - x : x)));
      },
    }),
  ).current;
  const shade = colors && [...(rtl ? [...colors].reverse() : colors)].join(', ');
  const at = `${Math.max(0, Math.min(1, value)) * 100}%` as const;
  return (
    <View
      {...responder.panHandlers}
      accessible
      accessibilityRole="adjustable"
      accessibilityLabel={label}
      accessibilityValue={{ min: 0, max: 100, now: Math.round(value * 100) }}
      accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
      onAccessibilityAction={(e) => onChange(Math.max(0, Math.min(1, value + (e.nativeEvent.actionName === 'increment' ? 0.1 : -0.1))))}
      onLayout={(e) => (width.current = e.nativeEvent.layout.width || 1)}
      style={{ height: 44, justifyContent: 'center', flex: colors ? undefined : 1 }}
    >
      <View pointerEvents="none" style={{ height: colors ? 14 : 5, borderRadius: 7, backgroundColor: c.lineStrong, overflow: 'hidden', ...(shade ? { experimental_backgroundImage: `linear-gradient(to right, ${shade})` } : {}) }}>
        {!colors && <View style={{ width: at, height: '100%', backgroundColor: c.accent }} />}
      </View>
      <View pointerEvents="none" style={{ position: 'absolute', start: at, marginStart: -12, width: 24, height: 24, borderRadius: 12, backgroundColor: '#FFFFFF', borderWidth: 2, borderColor: colors ? '#FFFFFF' : c.accent, boxShadow: '0 1px 5px rgba(0, 0, 0, 0.35)' }} />
    </View>
  );
}

export function Slide({ name, low, high, value, min, max, step = 1, onChange }: { name: string; low: string; high: string; value: number; min: number; max: number; step?: number; onChange: (v: number) => void }) {
  return (
    <Row gap={14}>
      <Text size="sm" tone="muted">
        {low}
      </Text>
      <Track label={name} value={(value - min) / (max - min)} onChange={(x) => onChange(Math.round((min + x * (max - min)) / step) * step)} />
      <Text size="sm" tone="muted">
        {high}
      </Text>
    </Row>
  );
}

export function SwitchRow({ on, onChange, title, hint, testID }: { on: boolean; onChange: () => void; title: string; hint?: string; testID?: string }) {
  return (
    <Row gap={14} style={{ minHeight: 60, justifyContent: 'space-between' }}>
      <View style={{ flex: 1 }}>
        <Text weight="medium">{title}</Text>
        {hint ? (
          <Text size="sm" tone="muted">
            {hint}
          </Text>
        ) : null}
      </View>
      <Toggle value={on} onChange={onChange} label={title} testID={testID} />
    </Row>
  );
}

/** One row of a list where one is open at a time, in its own place. */
export function Opens({ icon, title, now, open, onOpen, mark, children, testID }: { icon: string; title: string; now: string; open: boolean; onOpen: (open: boolean) => void; /** What stands at its end; a chevron by default. */ mark?: ReactNode; children?: ReactNode; testID?: string }) {
  const c = useColors();
  return (
    <View style={{ borderBottomWidth: 1, borderBottomColor: c.line }} testID={testID}>
      <Pressable onPress={() => onOpen(!open)} accessibilityRole="button" accessibilityState={{ expanded: open }} testID={testID && `${testID}-head`}>
        <Row gap={14} style={{ minHeight: 70 }}>
          <View style={{ width: 44, height: 44, borderRadius: 14, backgroundColor: c.canvas, alignItems: 'center', justifyContent: 'center' }}>
            <Icon name={icon} size={20} />
          </View>
          <View style={{ flex: 1 }}>
            <Text weight="medium" numberOfLines={1}>
              {title}
            </Text>
            <Text size="sm" tone="muted" numberOfLines={1}>
              {now}
            </Text>
          </View>
          {mark ?? (
            <View style={{ transform: [{ rotate: open ? '180deg' : '0deg' }] }}>
              <Icon name="chevron-down" size={18} color={c.muted} />
            </View>
          )}
        </Row>
      </Pressable>
      {open && <View style={{ gap: 24, paddingTop: 4, paddingBottom: 24 }}>{children}</View>}
    </View>
  );
}

/** One row of a part, closed until it is tapped: what it is, and what it holds. */
export function Fold({ title, hint, icon, open: start = false, children, testID }: { title: string; hint?: string; icon?: string; open?: boolean; children: ReactNode; testID?: string }) {
  const c = useColors();
  const [open, setOpen] = useState(start);
  useEffect(() => {
    if (start) setOpen(true);
  }, [start]);
  return (
    <View style={{ borderRadius: 20, backgroundColor: c.surface, overflow: 'hidden', borderWidth: 1, borderColor: c.line }}>
      <Pressable onPress={() => setOpen(!open)} accessibilityRole="button" accessibilityState={{ expanded: open }} testID={testID}>
        <Row gap={12} style={{ minHeight: 60, paddingHorizontal: 16, paddingVertical: 10 }}>
          {icon ? <Icon name={icon} size={19} color={c.muted} /> : null}
          <View style={{ flex: 1 }}>
            <Text weight="medium">{title}</Text>
            {hint ? (
              <Text size="xs" tone="muted" numberOfLines={1}>
                {hint}
              </Text>
            ) : null}
          </View>
          <View style={{ transform: [{ rotate: open ? '180deg' : '0deg' }] }}>
            <Icon name="chevron-down" size={17} color={c.faint} />
          </View>
        </Row>
      </Pressable>
      {open && (
        // White inside, so the grey fields stand out.
        <OnTile.Provider value={false}>
          <View style={{ marginHorizontal: 6, marginBottom: 6, borderRadius: 14, backgroundColor: c.canvas, paddingHorizontal: 14, paddingVertical: 16, gap: 16 }}>{children}</View>
        </OnTile.Provider>
      )}
    </View>
  );
}

/** One of many: said in a field, chosen from a list over the page. */
export function Choice<T extends string | number>({ label, value, options, onChange, search = false, testID }: { label: string; value: T; options: { value: T; label: string }[]; onChange: (v: T) => void; search?: boolean; testID?: string }) {
  const c = useColors();
  const fill = useFill();
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const list = query ? options.filter((o) => o.label.toLowerCase().includes(query.trim().toLowerCase())) : options;
  return (
    <View style={{ gap: 7 }}>
      <Text size="sm" tone="muted">
        {label}
      </Text>
      <Pressable onPress={() => (setQuery(''), setOpen(true))} accessibilityRole="button" accessibilityLabel={label} testID={testID} style={{ minHeight: 52, borderRadius: radius.md, backgroundColor: fill, paddingHorizontal: 16, justifyContent: 'center' }}>
        <Row gap={8}>
          <Text style={{ flex: 1 }} numberOfLines={1}>
            {options.find((o) => o.value === value)?.label ?? String(value)}
          </Text>
          <Icon name="chevron-down" size={17} color={c.muted} />
        </Row>
      </Pressable>
      <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)} statusBarTranslucent navigationBarTranslucent>
        <Pressable style={{ flex: 1, backgroundColor: 'rgba(10, 13, 18, 0.5)', justifyContent: 'flex-end' }} onPress={() => setOpen(false)} accessibilityLabel={t('common.close')}>
          <Pressable style={{ maxHeight: '75%', backgroundColor: c.page, borderTopStartRadius: 26, borderTopEndRadius: 26, overflow: 'hidden' }} onPress={() => undefined}>
            <SafeAreaView edges={['bottom']} style={{ flexShrink: 1 }}>
              <Text size="lg" weight="semibold" style={{ paddingHorizontal: 20, paddingTop: 20, paddingBottom: 10 }}>
                {label}
              </Text>
              {search && (
                <View style={{ paddingHorizontal: 20, paddingBottom: 8 }}>
                  <TextInput value={query} onChangeText={setQuery} autoCorrect={false} accessibilityLabel={label} style={{ height: 48, borderRadius: radius.md, backgroundColor: c.canvas, paddingHorizontal: 16, color: c.ink, fontFamily: fonts.regular, fontSize: 16 }} />
                </View>
              )}
              <FlatList
                data={list}
                keyExtractor={(o) => String(o.value)}
                keyboardShouldPersistTaps="handled"
                initialNumToRender={20}
                initialScrollIndex={undefined}
                renderItem={({ item: o }) => (
                  <Pressable onPress={() => (onChange(o.value), setOpen(false))} accessibilityRole="button" accessibilityState={{ selected: o.value === value }} style={({ pressed }) => ({ backgroundColor: pressed ? c.surface : 'transparent' })}>
                    <Row gap={10} style={{ minHeight: 52, paddingHorizontal: 20 }}>
                      <Text weight={o.value === value ? 'semibold' : 'regular'} style={{ flex: 1 }}>
                        {o.label}
                      </Text>
                      {o.value === value && <Icon name="check" size={19} color={c.accentText} />}
                    </Row>
                  </Pressable>
                )}
              />
            </SafeAreaView>
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}

export function CheckRow({ on, onChange, children, testID }: { on: boolean; onChange: (on: boolean) => void; children: ReactNode; testID?: string }) {
  const c = useColors();
  return (
    <Pressable onPress={() => onChange(!on)} accessibilityRole="checkbox" accessibilityState={{ checked: on }} testID={testID}>
      <Row gap={11} style={{ minHeight: 44 }}>
        <View style={{ width: 23, height: 23, borderRadius: 7, borderWidth: on ? 0 : 1.5, borderColor: c.lineStrong, backgroundColor: on ? c.accent : 'transparent', alignItems: 'center', justifyContent: 'center' }}>{on && <Icon name="check" size={16} color={c.onAccent} />}</View>
        <View style={{ flex: 1 }}>{typeof children === 'string' ? <Text size="sm">{children}</Text> : children}</View>
      </Row>
    </Pressable>
  );
}

/** A quiet word that does something. */
export function Quiet({ label, onPress, tone = 'accent', testID, disabled }: { label: string; onPress: () => void; tone?: 'accent' | 'danger' | 'muted'; testID?: string; disabled?: boolean }) {
  return (
    <Pressable onPress={onPress} disabled={disabled} accessibilityRole="button" hitSlop={8} testID={testID} style={{ minHeight: 36, justifyContent: 'center', alignSelf: 'flex-start' }}>
      <Text size="sm" weight="medium" tone={tone}>
        {label}
      </Text>
    </Pressable>
  );
}

export function RoundButton({ icon, label, onPress, disabled, tone, flip, size = 44, testID }: { icon: string; label: string; onPress: () => void; disabled?: boolean; tone?: 'danger'; /** Turned the way the language reads. */ flip?: boolean; size?: number; testID?: string }) {
  const c = useColors();
  const fill = useFill();
  return (
    <Pressable onPress={onPress} disabled={disabled} accessibilityRole="button" accessibilityLabel={label} testID={testID} style={({ pressed }) => ({ width: size, height: size, borderRadius: size / 2, backgroundColor: pressed ? c.elevated : fill, alignItems: 'center', justifyContent: 'center', opacity: disabled ? 0.35 : 1 })}>
      <View style={flip && currentLang() === 'ar' ? { transform: [{ scaleX: -1 }] } : undefined}>
        <Icon name={icon} size={19} color={tone === 'danger' ? c.danger : c.ink} />
      </View>
    </Pressable>
  );
}
