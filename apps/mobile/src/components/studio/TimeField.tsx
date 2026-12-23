import { useState } from 'react';
import { Modal, Platform, Pressable, View } from 'react-native';
import DateTimePicker, { DateTimePickerAndroid } from '@react-native-community/datetimepicker';
import { useTranslation } from 'react-i18next';
import { currentLang } from '@/lib/i18n';
import { radius, useColors } from '@/lib/theme';
import { sayTime } from '@/web/work';
import { Button, Icon, Row, Text, useFill } from '../ui';

const two = (n: number) => String(n).padStart(2, '0');
/** "22:30", "2026-12-24", or both with a T between: the phone's own clock and calendar, read as the website stores them. */
type Kind = 'time' | 'date' | 'datetime';
const toDate = (kind: Kind, v: string): Date => {
  if (kind === 'time') {
    const d = new Date();
    d.setHours(Number(v.slice(0, 2)) || 0, Number(v.slice(3, 5)) || 0, 0, 0);
    return d;
  }
  const d = v ? new Date(kind === 'date' ? `${v}T12:00:00` : v) : new Date();
  return Number.isNaN(d.getTime()) ? new Date() : d;
};
const fromDate = (kind: Kind, d: Date) => {
  const day = `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;
  const time = `${two(d.getHours())}:${two(d.getMinutes())}`;
  return kind === 'time' ? time : kind === 'date' ? day : `${day}T${time}`;
};
export const sayDate = (v: string) => {
  const d = toDate('date', v);
  return new Intl.DateTimeFormat(currentLang() === 'ar' ? 'ar-EG-u-nu-latn' : 'en-GB', { day: 'numeric', month: 'long', year: 'numeric' }).format(d);
};
const say = (kind: Kind, v: string) => (!v ? '' : kind === 'time' ? sayTime(v, currentLang()) : kind === 'date' ? sayDate(v) : `${sayDate(v.slice(0, 10))}، ${sayTime(v.slice(11, 16), currentLang())}`.replace('،', currentLang() === 'ar' ? '،' : ','));

/** A time or a day, picked on the phone's own clock or calendar. */
export function TimeField({ kind = 'time', label, value, onChange, compact = false, clear, placeholder, testID }: { kind?: Kind; label: string; value: string; onChange: (v: string) => void; /** Only the time, centred, where its label stands beside it. */ compact?: boolean; /** What emptying it is called; it cannot be emptied without. */ clear?: string; placeholder?: string; testID?: string }) {
  const c = useColors();
  const fill = useFill();
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState(() => toDate(kind, value));
  const ask = () => {
    const now = toDate(kind, value);
    if (Platform.OS !== 'android') {
      setDraft(now);
      return setOpen(true);
    }
    const time = (from: Date) => DateTimePickerAndroid.open({ value: from, mode: 'time', is24Hour: false, onChange: (e, d) => e.type === 'set' && d && onChange(fromDate(kind, d)) });
    if (kind === 'time') return time(now);
    DateTimePickerAndroid.open({ value: now, mode: 'date', onChange: (e, d) => e.type === 'set' && d && (kind === 'date' ? onChange(fromDate(kind, d)) : time(d)) });
  };
  const box = { minHeight: compact ? 46 : 52, borderRadius: compact ? 13 : radius.md, backgroundColor: fill, paddingHorizontal: compact ? 6 : 16, justifyContent: 'center' } as const;
  const field =
    Platform.OS === 'web' ? (
      <input
        type={kind === 'datetime' ? 'datetime-local' : kind}
        aria-label={label}
        value={value}
        data-testid={testID}
        onChange={(e) => (e.target.value || clear) && onChange(e.target.value)}
        style={{ ...box, border: 0, color: c.ink, font: '15px sans-serif', width: compact ? 108 : '100%', boxSizing: 'border-box', textAlign: compact ? 'center' : undefined }}
      />
    ) : (
      <Pressable onPress={ask} accessibilityRole="button" accessibilityLabel={label} accessibilityValue={{ text: say(kind, value) }} testID={testID} style={[box, compact && { width: 92 }]}>
        <Row gap={8} style={compact ? { justifyContent: 'center' } : undefined}>
          <Text size={compact ? 'sm' : 'md'} tone={value ? 'ink' : 'faint'} style={compact ? undefined : { flex: 1 }} numberOfLines={1}>
            {value ? say(kind, value) : (placeholder ?? '')}
          </Text>
          {!compact && (value && clear ? null : <Icon name={kind === 'time' ? 'clock' : 'calendar'} size={18} color={c.muted} />)}
          {!compact && value && clear ? (
            <Pressable onPress={() => onChange('')} accessibilityRole="button" accessibilityLabel={clear} hitSlop={12}>
              <Icon name="x" size={17} color={c.muted} />
            </Pressable>
          ) : null}
        </Row>
      </Pressable>
    );
  return (
    <View style={compact ? undefined : { gap: 7 }}>
      {!compact && (
        <Text size="sm" tone="muted">
          {label}
        </Text>
      )}
      {field}
      {open && (
        <Modal transparent animationType="fade" onRequestClose={() => setOpen(false)}>
          <Pressable style={{ flex: 1, backgroundColor: 'rgba(10, 13, 18, 0.5)', justifyContent: 'flex-end' }} onPress={() => setOpen(false)} accessibilityLabel={t('common.close')}>
            <Pressable style={{ backgroundColor: c.canvas, borderTopStartRadius: 26, borderTopEndRadius: 26, padding: 20, paddingBottom: 40, gap: 12 }} onPress={() => undefined}>
              <Text size="lg" weight="semibold">
                {label}
              </Text>
              <DateTimePicker value={draft} mode={kind} display="spinner" locale={currentLang() === 'ar' ? 'ar' : 'en'} textColor={c.ink} onChange={(_e, d) => d && setDraft(d)} style={{ alignSelf: 'center' }} />
              <Button label={t('editor.done')} onPress={() => (setOpen(false), onChange(fromDate(kind, draft)))} />
            </Pressable>
          </Pressable>
        </Modal>
      )}
    </View>
  );
}
