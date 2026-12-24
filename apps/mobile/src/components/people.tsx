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
    <View style={{ backgroundColor: w.soft, borderRadius: 9, paddingHorizontal: 8, paddingVertical: 1, alignSelf: 'center' }}>
      <Text weight="medium" style={{ color: w.ink, fontSize: 11, lineHeight: 17 }}>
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

/** One person in a list: who they are, what they last did, and how interested they look. With `reach`, a tap calls or writes to them from here. */
export function LeadCard({ lead: l, interest, reach = false, boxed = false, testID = 'lead-row' }: { lead: Lead; interest?: Interest | null; reach?: boolean; /** Standing alone, not in a list. */ boxed?: boolean; testID?: string }) {
  const { t } = useTranslation();
  const c = useColors();
  const shadow = useShadow();
  const say = useSign();
  const name = leadName(l, t('leads.unknown'));
  return (
    <Pressable testID={testID} accessibilityRole="button" accessibilityLabel={name} onPress={() => router.push(`/lead/${l.id}`)} style={({ pressed }) => ({ backgroundColor: pressed ? c.canvas : boxed ? c.surface : 'transparent', marginHorizontal: boxed ? 0 : -18, paddingHorizontal: 18, ...(boxed ? { borderRadius: radius.lg, boxShadow: shadow } : {}) })}>
      <View style={{ paddingVertical: boxed ? 14 : 9 }}>
        <Row gap={13}>
          <Avatar name={name} size={42} />
          <View style={{ flex: 1, minWidth: 0 }}>
            <Row gap={8}>
              <Text weight="medium" numberOfLines={1} style={{ flex: 1 }}>
                {name}
              </Text>
              {/* Only those worth calling first are marked: a mark on everyone says nothing. */}
              {interest?.warmth === 'HOT' ? <Interested warmth="HOT" /> : null}
            </Row>
            <Text size="sm" tone="faint" numberOfLines={1}>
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
    <Row gap={8} style={{ marginTop: 8, marginStart: 55 }}>
      {ways.map((w) => {
        const green = w === 'WHATSAPP';
        const ink = green ? c.success : c.ink;
        return (
          <Pressable
            key={w}
            accessibilityRole="button"
            testID={`reach-${w}`}
            onPress={() => void reachOut(lead, w).catch(() => toast(t('lead.cannotOpen')))}
            hitSlop={6}
            style={({ pressed }) => ({ minHeight: 34, paddingHorizontal: 14, borderRadius: 17, flexDirection: 'row', gap: 6, alignItems: 'center', justifyContent: 'center', backgroundColor: green ? c.successSoft : c.canvas, opacity: pressed ? 0.7 : 1 })}
          >
            <Icon name={MARKS[w].icon} size={15} color={ink} />
            <Text size="sm" weight="medium" style={{ color: ink }}>
              {t(MARKS[w].word)}
            </Text>
          </Pressable>
        );
      })}
    </Row>
  );
}

/** A round mark over a word: what can be done, in one tap. `main` is the one mostly wanted. */
export function RoundAction({ icon, label, onPress, main = false, glass = false, testID, disabled }: { icon: string; label: string; onPress: () => void; main?: boolean; /** On a coloured screen. */ glass?: boolean; testID?: string; disabled?: boolean }) {
  const c = useColors();
  return (
    <Pressable onPress={onPress} disabled={disabled} accessibilityRole="button" accessibilityState={{ disabled }} testID={testID} style={({ pressed }) => ({ flex: 1, alignItems: 'center', gap: 6, opacity: disabled ? 0.35 : 1, transform: [{ scale: pressed ? 0.95 : 1 }] })}>
      <View style={{ width: 52, height: 52, borderRadius: 26, backgroundColor: glass ? 'rgba(255, 255, 255, 0.16)' : main ? c.accent : c.canvas, alignItems: 'center', justifyContent: 'center' }}>
        <Icon name={icon} size={21} color={glass ? '#FFFFFF' : main ? c.onAccent : c.ink} />
      </View>
      <Text size="sm" numberOfLines={1} style={{ color: glass ? '#FFFFFF' : c.ink }}>
        {label}
      </Text>
    </Pressable>
  );
}
