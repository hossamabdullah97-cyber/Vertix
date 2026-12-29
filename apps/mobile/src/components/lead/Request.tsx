import { useState } from 'react';
import { Linking, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { api, ApiError } from '@/lib/api';
import { whatsappHref, type Lead } from '@/lib/crm';
import { currentLang } from '@/lib/i18n';
import type { LeadActivity } from '@/web/crm';
import { Badge, Button, Card, Field, Icon, Notice, Row, Text } from '../ui';
import { useColors } from '@/lib/theme';
import { Quiet } from '../studio/parts';

type Decision = 'ACCEPT' | 'DECLINE';

/** The meeting a visitor asked for through the card's form, if any. */
export const meetingAsked = (activities: LeadActivity[]) => activities.find((a) => a.type === 'MEETING' && typeof a.metadata?.meetingAt === 'string' && !a.metadata.manual) ?? null;
/** Where a lead's first note was written by whoever added them. */
const BY_HAND = new Set(['manual', 'in_person', 'card_scan', 'zapier']);
/** What they wrote themselves when they left their details. */
export const wroteItself = (a: LeadActivity) => (a.type === 'NOTE' && a.metadata?.manual !== true && !a.metadata?.by && !BY_HAND.has(String(a.metadata?.source ?? '')) && typeof a.metadata?.note === 'string' && a.metadata.note.trim() ? a.metadata.note.trim() : null);

/** A visitor's own words, as they left them on the card. */
export function TheirWords({ text, when }: { text: string; when: string }) {
  const { t } = useTranslation('crm');
  const c = useColors();
  return (
    <Card style={{ gap: 8 }}>
      <Row gap={9}>
        <Icon name="message" size={19} color={c.accentText} />
        <Text size="sm" tone="muted">
          {t('request.left', { when })}
        </Text>
      </Row>
      <Text style={{ fontSize: 16, lineHeight: 27 }}>{text}</Text>
    </Card>
  );
}

/** Answering a meeting somebody asked for: they are told by email, with the calendar's invitation (apps/web/components/crm/MeetingRequest.tsx). */
export function MeetingRequest({ lead, request, onChange }: { lead: Lead; request: LeadActivity; onChange: (a: LeadActivity) => void }) {
  const { t } = useTranslation('crm');
  const c = useColors();
  const meta = request.metadata ?? {};
  const at = new Date(meta.meetingAt as string);
  const status = meta.status === 'ACCEPTED' || meta.status === 'DECLINED' ? meta.status : 'PENDING';
  const past = at.getTime() < Date.now();
  const [answering, setAnswering] = useState<Decision | null>(null);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ ok: boolean; text: string } | null>(null);
  const zone = typeof meta.timezone === 'string' ? meta.timezone : undefined;
  const when = say(at, zone);

  async function send(decision: Decision) {
    setBusy(true);
    setResult(null);
    try {
      const r = await api<{ activity: LeadActivity; emailed: boolean }>(`/leads/${lead.id}/meeting`, { method: 'POST', json: { decision, ...(message.trim() ? { message: message.trim() } : {}) } });
      onChange(r.activity);
      setAnswering(null);
      setMessage('');
      const done = decision === 'ACCEPT' ? 'accepted' : 'declined';
      setResult({ ok: true, text: r.emailed ? t(`meeting.${done}Emailed`, { email: lead.email }) : t(`meeting.${done}NoEmail`) });
    } catch (e) {
      const m = e instanceof ApiError ? e.said : '';
      setResult({ ok: false, text: t(/passed/i.test(m) ? 'meeting.errors.passed' : /someone else/i.test(m) ? 'meeting.errors.taken' : 'meeting.errors.generic') });
    } finally {
      setBusy(false);
    }
  }
  const tell = status !== 'PENDING' && !lead.email && lead.phone ? whatsappHref(lead.phone, t(status === 'ACCEPTED' ? 'meeting.waAccepted' : 'meeting.waDeclined', { name: lead.name ?? '', when })) : null;

  return (
    <Card style={{ gap: 13 }}>
      <Row gap={13} align="flex-start">
        <View style={{ width: 46, height: 46, borderRadius: 15, backgroundColor: c.accentSoft, alignItems: 'center', justifyContent: 'center' }}>
          <Icon name="calendar" size={23} color={c.accentText} />
        </View>
        <View style={{ flex: 1, gap: 2 }}>
          <Text weight="semibold">{t('meeting.title')}</Text>
          <Text>{when}</Text>
        </View>
        <Badge label={t(`meeting.status.${status === 'PENDING' && past ? 'PASSED' : status}`)} tone={status === 'ACCEPTED' ? 'success' : status === 'PENDING' && !past ? 'warning' : 'neutral'} />
      </Row>
      {typeof meta.reply === 'string' && meta.reply ? (
        <Text size="sm" tone="muted">
          {t('meeting.yourReply')} {meta.reply}
        </Text>
      ) : null}
      {answering ? (
        <>
          <Field label={t('meeting.messageLabel', { name: lead.name || lead.email || t('table.unknownLead') })} value={message} maxLength={1000} onChangeText={setMessage} multiline placeholder={t(answering === 'ACCEPT' ? 'meeting.acceptPlaceholder' : 'meeting.declinePlaceholder')} style={{ minHeight: 88, textAlignVertical: 'top', paddingTop: 13 }} hint={lead.email ? undefined : t('meeting.noEmailHint')} />
          <Button label={t(answering === 'ACCEPT' ? 'meeting.confirmAccept' : 'meeting.confirmDecline')} busy={busy} onPress={() => void send(answering)} testID="meeting-send" />
          <Quiet label={t('meeting.cancel')} tone="muted" onPress={() => setAnswering(null)} />
        </>
      ) : (
        <>
          {status === 'PENDING' && !past && (
            <Row gap={10}>
              <Button label={t('meeting.accept')} icon="check" onPress={() => setAnswering('ACCEPT')} style={{ flex: 1 }} testID="meeting-accept" />
              <Button label={t('meeting.decline')} kind="secondary" onPress={() => setAnswering('DECLINE')} style={{ flex: 1 }} testID="meeting-decline" />
            </Row>
          )}
          {tell ? <Button label={t('meeting.tellOnWhatsapp')} icon="whatsapp" kind="whatsapp" onPress={() => void Linking.openURL(tell)} /> : null}
          {status === 'ACCEPTED' && !past && <Quiet label={t('meeting.addToCalendar')} onPress={() => void toCalendar([lead.name || lead.email || lead.phone, lead.company].filter(Boolean).join(' · '), at).catch(() => setResult({ ok: false, text: t('meeting.errors.generic') }))} testID="meeting-calendar" />}
          {status === 'ACCEPTED' && !past && <Quiet label={t('meeting.cancelMeeting')} tone="danger" onPress={() => setAnswering('DECLINE')} />}
          {status === 'DECLINED' && !past && <Quiet label={t('meeting.acceptAfterAll')} onPress={() => setAnswering('ACCEPT')} />}
        </>
      )}
      {result ? <Notice tone={result.ok ? 'success' : 'danger'}>{result.text}</Notice> : null}
    </Card>
  );
}

/** Half an hour, in the calendar of whoever uses this phone. */
async function toCalendar(title: string, at: Date) {
  const stamp = (d: Date) => d.toISOString().replace(/[-:]|\.\d{3}/g, '');
  const dates = `${stamp(at)}/${stamp(new Date(at.getTime() + 30 * 60_000))}`;
  await Linking.openURL(`https://calendar.google.com/calendar/render?action=TEMPLATE&text=${encodeURIComponent(title)}&dates=${dates}`);
}

/** In the zone the visitor booked in, so both sides read the same time. */
function say(at: Date, timeZone?: string): string {
  const opts: Intl.DateTimeFormatOptions = { weekday: 'long', day: 'numeric', month: 'long', hour: 'numeric', minute: '2-digit' };
  const tag = currentLang() === 'ar' ? 'ar-EG-u-nu-latn' : 'en-GB';
  try {
    return new Intl.DateTimeFormat(tag, { ...opts, timeZone }).format(at);
  } catch {
    return new Intl.DateTimeFormat(tag, opts).format(at);
  }
}
