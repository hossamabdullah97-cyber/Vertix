import type { ReactNode } from 'react';
import { Pressable, View } from 'react-native';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import type { Interest, Lead } from '@/lib/crm';
import { dayAgo, relative } from '@/lib/format';
import { currentLang } from '@/lib/i18n';
import { channelsOf, reachOut } from '@/lib/reach';
import { radius, useColors, useShadow } from '@/lib/theme';
import { toast } from './Toast';
import { Avatar, Icon, Row, Text } from './ui';

export function useWarmth() {
  const c = useColors();
  return (w: Lead['temperature']) => (w === 'HOT' ? { ink: c.hot, soft: c.hotSoft } : w === 'WARM' ? { ink: c.warm, soft: c.warmSoft } : { ink: c.cold, soft: c.coldSoft });
}

/** How interested someone looks, in words. */
export function Interested({ warmth }: { warmth: Interest['warmth'] }) {
  const { t } = useTranslation();
  const w = useWarmth()(warmth);
  return (
    <View style={{ backgroundColor: w.soft, borderRadius: 10, paddingHorizontal: 9, paddingVertical: 3, alignSelf: 'center' }}>
      <Text weight="medium" style={{ color: w.ink, fontSize: 12, lineHeight: 19 }}>
        {t(`temperature.${warmth}`)}
      </Text>
    </View>
  );
}

export const leadName = (l: Pick<Lead, 'name' | 'email' | 'phone'>, unknown: string) => l.name || l.email || l.phone || unknown;

/** The last sign of interest, in words. */
export function useSign() {
  const { t } = useTranslation();
  return (s: Interest['sign']) => (s.kind === 'visits' ? t('signs.visits', { count: s.count ?? 1 }) : s.kind === 'click' ? t(`signs.click.${s.action ?? 'link'}`, { defaultValue: t('signs.click.link') }) : t(`signs.${s.kind}`));
}

/** Where a row stands among those it is listed with: they share one white sheet. */
export type Place = 'only' | 'first' | 'middle' | 'last';

/** One person in a list: who they are, what they last did, and how interested they look. With `reach`, a tap calls or writes to them from here. */
export function LeadCard({ lead: l, interest, reach = false, place = 'only', testID = 'lead-row' }: { lead: Lead; interest?: Interest | null; reach?: boolean; place?: Place; testID?: string }) {
  const { t } = useTranslation();
  const c = useColors();
  const say = useSign();
  const name = leadName(l, t('leads.unknown'));
  const top = place === 'only' || place === 'first' ? radius.lg : 0;
  const foot = place === 'only' || place === 'last' ? radius.lg : 0;
  return (
    <Pressable testID={testID} accessibilityRole="button" accessibilityLabel={name} onPress={() => router.push(`/lead/${l.id}`)} style={({ pressed }) => ({ backgroundColor: pressed ? c.elevated : c.surface, borderTopLeftRadius: top, borderTopRightRadius: top, borderBottomLeftRadius: foot, borderBottomRightRadius: foot, paddingHorizontal: 16 })}>
      <View style={{ paddingVertical: 14, borderBottomWidth: foot ? 0 : 1, borderBottomColor: c.line }}>
        <Row gap={13}>
          <Avatar name={name} size={46} />
          <View style={{ flex: 1, minWidth: 0 }}>
            <Row gap={8}>
              <Text weight="semibold" numberOfLines={1} style={{ flex: 1 }}>
                {name}
              </Text>
              {/* Only those worth calling first are marked: a mark on everyone says nothing. */}
              {interest?.warmth === 'HOT' ? <Interested warmth="HOT" /> : null}
            </Row>
            <Text size="sm" tone="muted" numberOfLines={2}>
              {interest ? `${say(interest.sign)}${currentLang() === 'ar' ? '، ' : ', '}${dayAgo(interest.sign.at)}` : relative(l.createdAt)}
            </Text>
          </View>
        </Row>
        {reach ? <Reach lead={l} /> : null}
      </View>
    </Pressable>
  );
}

const MARKS = { WHATSAPP: { icon: 'whatsapp', word: 'lead.whatsapp' }, CALL: { icon: 'phone', word: 'lead.call' }, EMAIL: { icon: 'mail', word: 'lead.email' } } as const;

/** Writing to someone or calling them, without opening their page first. */
function Reach({ lead }: { lead: Lead }) {
  const { t } = useTranslation();
  const c = useColors();
  const ways = channelsOf(lead).slice(0, 2);
  if (!ways.length) return null;
  return (
    <Row gap={8} style={{ marginTop: 12 }}>
      {ways.map((w) => {
        const green = w === 'WHATSAPP';
        const ink = green ? c.success : c.ink;
        return (
          <Pressable
            key={w}
            accessibilityRole="button"
            testID={`reach-${w}`}
            onPress={() => void reachOut(lead, w).catch(() => toast(t('lead.cannotOpen')))}
            style={({ pressed }) => ({ flex: 1, minHeight: 44, borderRadius: 14, flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center', backgroundColor: green ? c.successSoft : c.canvas, opacity: pressed ? 0.7 : 1 })}
          >
            <Icon name={MARKS[w].icon} size={18} color={ink} />
            <Text size="sm" weight="semibold" style={{ color: ink }}>
              {t(MARKS[w].word)}
            </Text>
          </Pressable>
        );
      })}
    </Row>
  );
}

/** A round mark over a word: what can be done, in one tap. */
export function RoundAction({ icon, label, onPress, dark = false, testID, disabled }: { icon: ReactNode; label: string; onPress: () => void; /** On the blue at the top of a screen. */ dark?: boolean; testID?: string; disabled?: boolean }) {
  const c = useColors();
  const shadow = useShadow();
  return (
    <Pressable onPress={onPress} disabled={disabled} accessibilityRole="button" testID={testID} style={({ pressed }) => ({ flex: 1, alignItems: 'center', gap: 7, opacity: disabled ? 0.45 : 1, transform: [{ scale: pressed ? 0.95 : 1 }] })}>
      <View style={{ width: 56, height: 56, borderRadius: dark ? 28 : 20, backgroundColor: dark ? 'rgba(255, 255, 255, 0.16)' : c.surface, boxShadow: dark ? undefined : shadow, alignItems: 'center', justifyContent: 'center' }}>{icon}</View>
      <Text size="sm" weight="medium" numberOfLines={1} style={dark ? { color: '#FFFFFF' } : undefined}>
        {label}
      </Text>
    </Pressable>
  );
}
