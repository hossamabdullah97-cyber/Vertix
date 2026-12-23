import { Linking, Pressable, View } from 'react-native';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { awaitsReply, returnedAt, waitingHours, whatsappHref, type Lead } from '@/lib/crm';
import { relative } from '@/lib/format';
import { write } from '@/lib/outbox';
import { radius, useColors } from '@/lib/theme';
import { Badge, Icon, Row, Text } from './ui';

/** One lead in a list: who, from where, how it stands, and a message a tap away. */
export function LeadRow({ lead: l, testID = 'lead-row', onReached }: { lead: Lead; testID?: string; /** WhatsApp was opened, which counts as reaching out. */ onReached?: () => void }) {
  const { t } = useTranslation();
  const c = useColors();
  const back = returnedAt(l);
  const waiting = waitingHours(l);
  const wa = l.phone ? whatsappHref(l.phone) : null;
  const badge = back ? (
    <Badge label={t('leads.backBadge', { when: relative(back) })} tone="accent" />
  ) : awaitsReply(l) ? (
    <Badge label={t('leads.waitingFor', { count: Math.floor((waiting ?? 0) / 24) })} tone="warning" />
  ) : waiting !== null && waiting < 24 ? (
    <Badge label={t('leads.new')} tone="warning" />
  ) : l.temperature === 'HOT' ? (
    <Badge label={t('leads.hot')} tone="danger" />
  ) : null;

  async function message() {
    if (!wa) return;
    // Logged on the lead, as on its page: the follow-up reminders wait for it.
    void write(`/leads/${l.id}/contact`, { method: 'POST', json: { channel: 'WHATSAPP' } }).then(onReached, () => undefined);
    await Linking.openURL(wa).catch(() => undefined);
  }

  return (
    <Row gap={12}>
      <Pressable testID={testID} accessibilityRole="button" onPress={() => router.push(`/lead/${l.id}`)} style={({ pressed }) => ({ flex: 1, minWidth: 0, paddingVertical: 12, opacity: pressed ? 0.6 : 1 })}>
        <Text weight="medium" style={{ fontSize: 16, lineHeight: 25 }} numberOfLines={1}>
          {l.name || l.email || l.phone || t('leads.unknown')}
        </Text>
        <Text size="sm" tone="muted" numberOfLines={1}>
          {[l.company, t(`sources.${l.source}`, { defaultValue: l.source })].filter(Boolean).join(' · ')}
        </Text>
        <Row gap={8} style={{ marginTop: 5 }}>
          {badge}
          <Text size="xs" tone="faint">
            {relative(l.createdAt)}
          </Text>
        </Row>
      </Pressable>
      {wa && (
        <Pressable accessibilityRole="button" accessibilityLabel={t('leads.whatsapp', { name: l.name || l.phone })} onPress={message} style={({ pressed }) => ({ width: 46, height: 46, borderRadius: radius.md, backgroundColor: c.successSoft, alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.6 : 1 })}>
          <Icon name="whatsapp" size={21} color={c.success} />
        </Pressable>
      )}
    </Row>
  );
}

/** A thin line between rows on the white page. */
export function RowLine() {
  const c = useColors();
  return <View style={{ height: 1, backgroundColor: c.line }} />;
}
