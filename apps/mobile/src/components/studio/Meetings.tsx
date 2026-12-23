import { useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, View } from 'react-native';
import * as WebBrowser from 'expo-web-browser';
import { useTranslation } from 'react-i18next';
import { api } from '@/lib/api';
import { API_BASE } from '@/lib/config';
import { useStudio } from '@/lib/studio';
import { useColors } from '@/lib/theme';
import { defaultWorkDays } from '@/web/shared';
import { Button, Icon, Loading, Row, Text, useFill } from '../ui';
import { Choice, SwitchRow } from './parts';
import { TimeField } from './TimeField';

/** As stored in the card's theme (`theme.availability`); see apps/api/src/cards/availability.ts. */
interface Hours {
  enabled: boolean;
  timezone: string;
  days: number[];
  start: string;
  end: string;
  length: number;
  notice: number;
}
const DEFAULTS: Omit<Hours, 'timezone'> = { enabled: true, days: [1, 2, 3, 4, 5], start: '09:00', end: '17:00', length: 30, notice: 2 };
const LENGTHS = [15, 20, 30, 45, 60, 90];
const NOTICE = [0, 1, 2, 4, 12, 24, 48];
const FEW_ZONES = ['Africa/Cairo', 'Asia/Riyadh', 'Asia/Dubai', 'Asia/Kuwait', 'Asia/Qatar', 'Asia/Bahrain', 'Asia/Muscat', 'Asia/Amman', 'Asia/Beirut', 'Asia/Baghdad', 'Africa/Tripoli', 'Africa/Tunis', 'Africa/Algiers', 'Africa/Casablanca', 'Africa/Khartoum', 'Europe/Istanbul', 'Europe/London', 'Europe/Paris', 'Europe/Berlin', 'America/New_York', 'America/Chicago', 'America/Los_Angeles', 'America/Toronto', 'Asia/Karachi', 'Asia/Kolkata', 'Asia/Singapore', 'Asia/Tokyo', 'Australia/Sydney', 'UTC'];
const zones = (): string[] => {
  try {
    const all = (Intl as unknown as { supportedValuesOf(k: string): string[] }).supportedValuesOf('timeZone');
    return all.length ? all : FEW_ZONES;
  } catch {
    return FEW_ZONES;
  }
};

/**
 * When the card's owner takes meetings: the times visitors can pick in the
 * card's "Meeting" form. Saved as it changes
 * (apps/web/components/cards/MeetingHours.tsx).
 */
export function Meetings() {
  const { t, i18n } = useTranslation('cardEditor');
  const c = useColors();
  const fill = useFill();
  const { id, card, lang } = useStudio();
  const kept = (card.theme?.availability ?? null) as Partial<Hours> | null;
  // Until days are picked, the week is the one where the owner works.
  const withZone = (timezone: string): Hours => ({ ...DEFAULTS, days: defaultWorkDays(timezone, lang), ...kept, timezone });
  const [value, setValue] = useState<Hours | null>(() => (kept?.timezone ? withZone(kept.timezone) : null));
  const [status, setStatus] = useState<'idle' | 'saving' | 'saved' | 'failed'>('idle');
  const first = useRef(true);

  // A card never set up uses the server's default zone; ask what it is, and fall back to this phone's.
  useEffect(() => {
    if (value) return;
    let on = true;
    fetch(`${API_BASE}/c/${card.slug}/availability`)
      .then((r) => (r.ok ? (r.json() as Promise<{ timezone?: string }>) : null))
      .catch(() => null)
      .then((a) => on && setValue(withZone(a?.timezone ?? (Intl.DateTimeFormat().resolvedOptions().timeZone || 'Africa/Cairo'))));
    return () => {
      on = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // The server lays theme keys over the stored theme, so this never touches the card's look.
  useEffect(() => {
    if (!value) return;
    if (first.current) return void (first.current = false);
    setStatus('saving');
    let sent = false;
    const send = () => {
      sent = true;
      api(`/cards/${id}`, { method: 'PATCH', json: { theme: { availability: value } } }).then(() => setStatus('saved'), () => setStatus('failed'));
    };
    const timer = setTimeout(send, 600);
    return () => {
      clearTimeout(timer);
      last.current = sent ? null : send;
    };
  }, [value, id]);
  // Left before it was sent: it goes now. A change after it takes its place.
  const last = useRef<(() => void) | null>(null);
  useEffect(() => () => last.current?.(), []);

  const list = useMemo(zones, []);
  if (!value) return <Loading />;
  const set = (patch: Partial<Hours>) => setValue((v) => v && { ...v, ...patch });
  const day = (d: number) => new Intl.DateTimeFormat(i18n.language, { weekday: 'short', timeZone: 'UTC' }).format(new Date(Date.UTC(2026, 0, 4 + d)));
  return (
    <View style={{ gap: 16 }} testID="meetings">
      <SwitchRow on={value.enabled} onChange={() => set({ enabled: !value.enabled })} title={t('meetings.enabled')} hint={t('meetings.enabledHint')} testID="meetings-on" />
      {value.enabled && (
        <>
          <Calendar cardId={id} />
          <View>
            <Text size="sm" tone="muted" style={{ marginBottom: 7 }}>
              {t('meetings.days')}
            </Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 7 }}>
              {[0, 1, 2, 3, 4, 5, 6].map((d) => {
                const on = value.days.includes(d);
                return (
                  <Pressable key={d} onPress={() => set({ days: on ? value.days.filter((x) => x !== d) : [...value.days, d].sort() })} accessibilityRole="button" accessibilityState={{ selected: on }} style={{ minHeight: 44, minWidth: 54, borderRadius: 14, paddingHorizontal: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? c.ink : fill }}>
                    <Text size="sm" weight="medium" style={{ color: on ? c.canvas : c.ink }}>
                      {day(d)}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>
          <Row gap={10} align="flex-start">
            <View style={{ flex: 1 }}>
              <TimeField label={t('meetings.from')} value={value.start} onChange={(start) => set({ start })} />
            </View>
            <View style={{ flex: 1 }}>
              <TimeField label={t('meetings.to')} value={value.end} onChange={(end) => set({ end })} />
            </View>
          </Row>
          {value.end <= value.start && (
            <Text size="sm" tone="danger">
              {t('meetings.badHours')}
            </Text>
          )}
          <Choice label={t('meetings.length')} value={value.length} options={LENGTHS.map((m) => ({ value: m, label: t('meetings.minutes', { count: m }) }))} onChange={(length) => set({ length })} />
          <Choice label={t('meetings.notice')} value={value.notice} options={NOTICE.map((h) => ({ value: h, label: h ? t('meetings.hours', { count: h }) : t('meetings.noNotice') }))} onChange={(notice) => set({ notice })} />
          <Choice search label={t('meetings.timezone')} value={value.timezone} options={(list.includes(value.timezone) ? list : [value.timezone, ...list]).map((z) => ({ value: z, label: z.replace(/_/g, ' ') }))} onChange={(timezone) => set({ timezone })} />
        </>
      )}
      {status !== 'idle' && (
        <Text size="sm" tone={status === 'failed' ? 'danger' : 'muted'}>
          {t(`meetings.${status}`)}
        </Text>
      )}
    </View>
  );
}

interface CalendarStatus {
  available: boolean;
  mine: boolean;
  owner: string | null;
  google: { status: string; account: string | null } | null;
}

/** The card owner's own Google Calendar: meetings are held on it, and its busy times are never offered. */
function Calendar({ cardId }: { cardId: string }) {
  const { t } = useTranslation('cardEditor');
  const c = useColors();
  const [state, setState] = useState<CalendarStatus | null>(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const load = () => api<CalendarStatus>(`/calendar?cardId=${encodeURIComponent(cardId)}`).then(setState, () => undefined);
  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cardId]);
  if (!state?.available) return null;
  const connected = state.google?.status === 'CONNECTED';
  const stale = !!state.google && !connected;
  const act = async () => {
    setBusy(true);
    setFailed(false);
    try {
      if (connected) await api('/calendar/google/disconnect', { method: 'POST' });
      else {
        // Google asks in the browser, over the app; closed, the answer is read again.
        const { url } = await api<{ url: string }>(`/calendar/google/authorize?returnTo=${encodeURIComponent(`/cards/${cardId}`)}`);
        await WebBrowser.openBrowserAsync(url);
      }
      await load();
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  };
  return (
    <View style={{ gap: 10, borderRadius: 18, borderWidth: 1, borderColor: c.line, padding: 14 }}>
      <Row gap={12} align="flex-start">
        <Icon name="calendar" size={21} color={connected ? c.success : c.muted} />
        <View style={{ flex: 1 }}>
          <Text weight="medium">{t('calendar.title')}</Text>
          <Text size="sm" tone="muted">
            {!state.mine ? t(connected ? 'calendar.ownerConnected' : 'calendar.ownerNot', { name: state.owner }) : connected ? t('calendar.connectedAs', { account: state.google?.account ?? t('calendar.yourAccount') }) : t(stale ? 'calendar.reconnectHint' : 'calendar.hint')}
          </Text>
          {failed && (
            <Text size="sm" tone="danger">
              {t('calendar.failed')}
            </Text>
          )}
        </View>
      </Row>
      {state.mine && <Button small kind={connected ? 'secondary' : 'primary'} busy={busy} label={t(connected ? 'calendar.disconnect' : stale ? 'calendar.reconnect' : 'calendar.connect')} onPress={() => void act()} />}
    </View>
  );
}
