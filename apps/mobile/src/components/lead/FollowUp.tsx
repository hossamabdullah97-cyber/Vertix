import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { channelOf, isDue, sendFollowUp, startFollowUp, stopFollowUp, type FollowUp } from '@/lib/follow-ups';
import { dayAgo, time } from '@/lib/format';
import { buzz } from '@/lib/haptic';
import { currentLang } from '@/lib/i18n';
import { useColors } from '@/lib/theme';
import { Face } from '../Face';
import { Mark } from '../Setting';
import { Quiet } from '../studio/parts';
import { toast } from '../Toast';
import { Button, Card, ListItem, Row, Text } from '../ui';

/** How far along they are: a bar for each message, those sent filled. */
export function Steps({ step, total }: { step: number; total: number }) {
  const c = useColors();
  return (
    <Row gap={5} style={{ flex: 1, maxWidth: 34 * total }}>
      {Array.from({ length: total }, (_, i) => (
        <View key={i} style={{ flex: 1, height: 5, borderRadius: 3, backgroundColor: i < step ? c.success : i === step ? c.accent : c.elevated }} />
      ))}
    </Row>
  );
}

/** "Tomorrow, 10:00": when the next one comes. */
export function useWhen() {
  return (iso: string) => `${dayAgo(iso)}${currentLang() === 'ar' ? '، ' : ', '}${time(iso)}`;
}

/** Sending and ending, the same wherever the message is shown. */
export function useFollowUpActions(onChange: (leadId: string, next: FollowUp | null | 'kept') => void) {
  const { t } = useTranslation();
  const [busy, setBusy] = useState<string | null>(null);
  const run = async (leadId: string, work: () => Promise<{ queued: boolean; data?: { followUp: FollowUp | null } } | null>) => {
    if (busy) return;
    setBusy(leadId);
    try {
      const r = await work();
      if (!r) return;
      buzz('done');
      onChange(leadId, r.queued ? 'kept' : (r.data?.followUp ?? null));
    } catch (e) {
      toast((e as Error).message || t('lead.cannotOpen'));
    } finally {
      setBusy(null);
    }
  };
  return {
    busy,
    send: (f: FollowUp) => run(f.leadId, () => sendFollowUp(f)),
    stop: (f: FollowUp, reason: 'replied' | 'manual') => run(f.leadId, () => stopFollowUp(f.leadId, reason)),
    start: (leadId: string) => run(leadId, () => startFollowUp(leadId, currentLang())),
  };
}

/** Someone to write to now: the message is ready, and one tap sends it. */
export function DueCard({ item, busy, onSend, onReplied, person = true }: { item: FollowUp; busy: boolean; onSend: () => void; onReplied: () => void; /** Who it is, where the page does not say so already. */ person?: boolean }) {
  const { t } = useTranslation();
  const c = useColors();
  const name = item.name || item.phone || item.email || t('leads.unknown');
  const channel = channelOf(item);
  return (
    <Card style={{ gap: 13 }}>
      <Row gap={12}>
        {person ? (
          <Pressable accessibilityRole="button" accessibilityLabel={name} onPress={() => router.push(`/lead/${item.leadId}`)} style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <Face name={name} photo={item.photoUrl} size={46} />
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text weight="semibold" numberOfLines={1}>
                {name}
              </Text>
              <Text size="sm" tone="muted" numberOfLines={1}>
                {item.metAt ? t('signs.metAt', { place: item.metAt }) : item.company || t('followUps.nth', { at: item.step + 1, total: item.total })}
              </Text>
            </View>
          </Pressable>
        ) : (
          <>
            <Mark icon="message" size={44} />
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text weight="semibold" size="lg">
                {t('followUps.now')}
              </Text>
              <Text size="sm" tone="muted">
                {t('followUps.nth', { at: item.step + 1, total: item.total })}
              </Text>
            </View>
          </>
        )}
        <Row style={{ width: 24 * item.total }}>
          <Steps step={item.step} total={item.total} />
        </Row>
      </Row>
      <Text style={{ backgroundColor: c.canvas, borderRadius: 18, borderBottomStartRadius: 5, paddingHorizontal: 15, paddingVertical: 12, overflow: 'hidden' }}>{item.message}</Text>
      <Row gap={6}>
        {channel ? <Button small style={{ flex: 1 }} label={t(channel === 'WHATSAPP' ? 'followUps.sendWhatsapp' : 'followUps.sendEmail')} icon={channel === 'WHATSAPP' ? 'whatsapp' : 'mail'} kind={channel === 'WHATSAPP' ? 'whatsapp' : 'primary'} onPress={onSend} busy={busy} testID="follow-send" /> : null}
        <Button small label={t('followUps.replied')} kind="ghost" onPress={onReplied} disabled={busy} testID="follow-replied" />
      </Row>
    </Card>
  );
}

/** On their page: the message that is due, how far along it is, or the way to begin. */
export function LeadFollowUp({ item, leadId, reachable, onChange }: { item: FollowUp | null; leadId: string; reachable: boolean; onChange: (next: FollowUp | null | 'kept') => void }) {
  const { t } = useTranslation();
  const when = useWhen();
  const { busy, send, stop, start } = useFollowUpActions((_, next) => onChange(next));
  if (item?.status === 'ON' && isDue(item)) return <DueCard person={false} item={item} busy={!!busy} onSend={() => void send(item)} onReplied={() => void stop(item, 'replied')} />;
  if (item?.status === 'ON' && item.nextAt)
    return (
      <Card style={{ gap: 10 }}>
        <Row gap={12}>
          <Mark icon="send" size={44} />
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text weight="semibold">{t('followUps.on')}</Text>
            <Text size="sm" tone="muted">
              {t(item.auto ? 'followUps.nextAuto' : 'followUps.next', { at: item.step + 1, total: item.total, when: when(item.nextAt) })}
            </Text>
          </View>
        </Row>
        <Row gap={18} style={{ justifyContent: 'space-between' }}>
          <Steps step={item.step} total={item.total} />
          <Row gap={18}>
            <Quiet label={t('followUps.replied')} onPress={() => void stop(item, 'replied')} testID="follow-replied" />
            <Quiet label={t('followUps.stop')} tone="muted" onPress={() => void stop(item, 'manual')} testID="follow-stop" />
          </Row>
        </Row>
      </Card>
    );
  if (!reachable) return null;
  const was = item?.status === 'DONE' ? t('followUps.done') : item?.status === 'STOPPED' ? t(`followUps.why.${item.reason ?? 'manual'}`, { defaultValue: t('followUps.why.manual') }) : t('followUps.startBody');
  return (
    <Card padded={false}>
      <ListItem title={t(item ? 'followUps.again' : 'followUps.start')} subtitle={was} leading={<Mark icon="send" />} onPress={busy ? undefined : () => void start(leadId)} testID="follow-start" />
    </Card>
  );
}
