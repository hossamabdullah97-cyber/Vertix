import { useState } from 'react';
import { Modal, Pressable, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { currentLang } from '@/lib/i18n';
import { radius, useColors } from '@/lib/theme';
import { sayTime } from '@/web/work';
import { Button, Icon, Row, Segmented, Text, useFill } from '../ui';
import { Climb } from '../motion';
import { RoundButton } from './parts';

const two = (n: number) => String(n).padStart(2, '0');
/** "22:30", "2026-12-24", or both with a T between, as the website stores them. */
type Kind = 'time' | 'date' | 'datetime';
const locale = () => (currentLang() === 'ar' ? 'ar-EG-u-nu-latn' : 'en-GB');
const dayOf = (kind: Kind, v: string) => (kind === 'time' ? '' : v.slice(0, 10));
const timeOf = (kind: Kind, v: string) => (kind === 'time' ? v : kind === 'datetime' ? v.slice(11, 16) : '');
const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;
};
// Read at noon, UTC: a day is the same day in every zone.
const noon = (day: string) => new Date(`${day}T12:00:00Z`);
export const sayDate = (day: string) => new Intl.DateTimeFormat(locale(), { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(noon(day));
const say = (kind: Kind, v: string) => {
  if (!v) return '';
  const [day, time] = [dayOf(kind, v), timeOf(kind, v)];
  return [day && sayDate(day), time && sayTime(time, currentLang())].filter(Boolean).join(currentLang() === 'ar' ? '، ' : ', ');
};

/** A time or a day, picked from what a page at the foot of the screen offers. */
export function TimeField({ kind = 'time', label, value, onChange, compact = false, clear, placeholder, testID }: { kind?: Kind; label: string; value: string; onChange: (v: string) => void; /** Only the time, centred, where its label stands beside it. */ compact?: boolean; /** What emptying it is called; it cannot be emptied without. */ clear?: string; placeholder?: string; testID?: string }) {
  const c = useColors();
  const fill = useFill();
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [day, setDay] = useState('');
  const [time, setTime] = useState('');
  const ask = () => {
    setDay(dayOf(kind, value) || today());
    setTime(timeOf(kind, value) || '10:00');
    setOpen(true);
  };
  const done = () => {
    setOpen(false);
    onChange(kind === 'time' ? time : kind === 'date' ? day : `${day}T${time}`);
  };
  return (
    <View style={compact ? undefined : { gap: 7 }}>
      {!compact && (
        <Text size="sm" tone="muted">
          {label}
        </Text>
      )}
      <Row style={{ minHeight: compact ? 46 : 52, width: compact ? 88 : undefined, borderRadius: compact ? 13 : radius.md, backgroundColor: fill }} gap={0}>
        <Pressable onPress={ask} accessibilityRole="button" accessibilityLabel={label} accessibilityValue={{ text: say(kind, value) }} testID={testID} style={{ flex: 1, alignSelf: 'stretch', justifyContent: 'center', paddingHorizontal: compact ? 4 : 16 }}>
          <Text size={compact ? 'sm' : 'md'} tone={value ? 'ink' : 'faint'} numberOfLines={1} style={compact ? { textAlign: 'center' } : undefined}>
            {say(kind, value) || (placeholder ?? '')}
          </Text>
        </Pressable>
        {!compact && value && clear ? (
          <Pressable onPress={() => onChange('')} accessibilityRole="button" accessibilityLabel={clear} style={{ width: 48, height: 48, alignItems: 'center', justifyContent: 'center' }}>
            <Icon name="x" size={17} color={c.muted} />
          </Pressable>
        ) : null}
      </Row>
      <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)} statusBarTranslucent navigationBarTranslucent>
        <View style={{ flex: 1, justifyContent: 'flex-end' }}>
          <Pressable onPress={() => setOpen(false)} accessibilityLabel={t('common.close')} style={{ position: 'absolute', top: 0, bottom: 0, start: 0, end: 0, backgroundColor: 'rgba(10, 13, 18, 0.5)' }} />
          <Climb style={{ maxHeight: '88%' }}>
          <SafeAreaView edges={['bottom']} style={{ flexShrink: 1, backgroundColor: c.surface, borderTopStartRadius: 26, borderTopEndRadius: 26 }}>
            <ScrollView contentContainerStyle={{ padding: 20, gap: 18 }} style={{ flexGrow: 0 }}>
              <Text size="lg" weight="semibold">
                {label}
              </Text>
              {kind !== 'time' && open && <Calendar day={day} onDay={setDay} />}
              {kind !== 'date' && open && <Clock time={time} onTime={setTime} />}
              <Button label={t('editor.done')} onPress={done} testID="time-done" />
            </ScrollView>
          </SafeAreaView>
          </Climb>
        </View>
      </Modal>
    </View>
  );
}

function Cell({ label, on, onPress, wide, dim, testID }: { label: string; on: boolean; onPress: () => void; wide: `${number}%`; dim?: boolean; testID?: string }) {
  const c = useColors();
  return (
    <View style={{ width: wide, padding: 3 }}>
      <Pressable onPress={onPress} accessibilityRole="button" accessibilityState={{ selected: on }} testID={testID} style={{ height: 44, borderRadius: 13, backgroundColor: on ? c.ink : dim === undefined ? c.canvas : 'transparent', alignItems: 'center', justifyContent: 'center' }}>
        <Text weight={on ? 'semibold' : 'regular'} tone={dim ? 'accent' : 'ink'} style={on ? { color: c.page } : undefined}>
          {label}
        </Text>
      </Pressable>
    </View>
  );
}

/** Twelve hours, the quarters (and the minute it holds, if it is another), morning or evening. */
function Clock({ time, onTime }: { time: string; onTime: (v: string) => void }) {
  const [h, m] = [Number(time.slice(0, 2)), time.slice(3)];
  const evening = h >= 12;
  const ar = currentLang() === 'ar';
  const put = (hour: number, pm: boolean, minute: string) => onTime(`${two((hour % 12) + (pm ? 12 : 0))}:${minute}`);
  return (
    <View style={{ gap: 12 }}>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -3 }}>
        {Array.from({ length: 12 }, (_, i) => i + 1).map((x) => (
          <Cell key={x} wide="16.66%" label={String(x)} on={(h % 12 || 12) === x} onPress={() => put(x, evening, m)} testID={`hour-${x}`} />
        ))}
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -3 }}>
        {[...new Set(['00', '15', '30', '45', m])].sort().map((x) => (
          <Cell key={x} wide="20%" label={`:${x}`} on={m === x} onPress={() => put(h, evening, x)} testID={`minute-${x}`} />
        ))}
      </View>
      <Segmented value={evening ? 'pm' : 'am'} options={[{ value: 'am', label: ar ? 'صباحًا' : 'AM' }, { value: 'pm', label: ar ? 'مساءً' : 'PM' }]} onChange={(v) => put(h, v === 'pm', m)} />
    </View>
  );
}

/** A month at a time, its week from Saturday. */
function Calendar({ day, onDay }: { day: string; onDay: (v: string) => void }) {
  const [month, setMonth] = useState(day.slice(0, 7));
  const [y, m] = month.split('-').map(Number) as [number, number];
  const first = new Date(Date.UTC(y, m - 1, 1));
  const before = (first.getUTCDay() + 1) % 7;
  const days = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const go = (by: number) => setMonth(new Date(Date.UTC(y, m - 1 + by, 1)).toISOString().slice(0, 7));
  const name = (d: Date, opts: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat(locale(), { ...opts, timeZone: 'UTC' }).format(d);
  return (
    <View style={{ gap: 8 }}>
      <Row>
        <RoundButton icon="arrow-left" flip label={name(new Date(Date.UTC(y, m - 2, 1)), { month: 'long' })} onPress={() => go(-1)} />
        <Text weight="semibold" style={{ flex: 1, textAlign: 'center' }}>
          {name(first, { month: 'long', year: 'numeric' })}
        </Text>
        <RoundButton icon="arrow" flip label={name(new Date(Date.UTC(y, m, 1)), { month: 'long' })} onPress={() => go(1)} testID="month-next" />
      </Row>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
        {Array.from({ length: 7 }, (_, i) => (
          <View key={`w${i}`} style={{ width: '14.28%', alignItems: 'center' }}>
            <Text size="xs" tone="muted">
              {name(new Date(Date.UTC(2024, 0, 6 + i)), { weekday: currentLang() === 'ar' ? 'narrow' : 'short' })}
            </Text>
          </View>
        ))}
        {Array.from({ length: before }, (_, i) => (
          <View key={`b${i}`} style={{ width: '14.28%' }} />
        ))}
        {Array.from({ length: days }, (_, i) => {
          const v = `${month}-${two(i + 1)}`;
          return <Cell key={v} wide="14.28%" label={String(i + 1)} on={v === day} dim={v === today()} onPress={() => onDay(v)} testID={`day-of-${i + 1}`} />;
        })}
      </View>
    </View>
  );
}
