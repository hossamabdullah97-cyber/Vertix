import type { ReactNode } from 'react';
import { Pressable, View } from 'react-native';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import Svg, { Circle } from 'react-native-svg';
import type { Interest, Lead } from '@/lib/crm';
import { dayAgo, relative } from '@/lib/format';
import { channelsOf, reachOut } from '@/lib/reach';
import { radius, useColors, useShadow } from '@/lib/theme';
import { Press } from './motion';
import { toast } from './Toast';
import { Avatar, Icon, Row, Text } from './ui';

export function useWarmth() {
  const c = useColors();
  return (w: Lead['temperature']) => (w === 'HOT' ? { ink: c.hot, soft: c.hotSoft } : w === 'WARM' ? { ink: c.warm, soft: c.warmSoft } : { ink: c.cold, soft: c.coldSoft });
}

/** How interested someone looks: the number, and its word. */
export function Score({ interest, size = 52 }: { interest: Pick<Interest, 'score' | 'warmth'>; size?: number }) {
  const { t } = useTranslation();
  const warmth = useWarmth()(interest.warmth);
  return (
    <View accessible accessibilityLabel={`${interest.score}, ${t(`temperature.${interest.warmth}`)}`} style={{ width: size, minHeight: size + 4, borderRadius: 15, backgroundColor: warmth.soft, alignItems: 'center', justifyContent: 'center' }}>
      <Text weight="bold" style={{ color: warmth.ink, fontSize: 19, lineHeight: 25 }}>
        {interest.score}
      </Text>
      <Text weight="medium" style={{ color: warmth.ink, fontSize: 11, lineHeight: 16 }}>
        {t(`temperature.${interest.warmth}`)}
      </Text>
    </View>
  );
}

/** A face with how interested they look drawn around it. */
export function Ring({ score, size, children }: { score: number; size: number; children: ReactNode }) {
  const r = size / 2 - 3;
  const round = 2 * Math.PI * r;
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={size} height={size} style={{ position: 'absolute', transform: [{ rotate: '-90deg' }] }}>
        <Circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="rgba(255, 255, 255, 0.22)" strokeWidth={5} />
        <Circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="#FFFFFF" strokeWidth={5} strokeLinecap="round" strokeDasharray={`${(round * score) / 100} ${round}`} />
      </Svg>
      {children}
    </View>
  );
}

export const leadName = (l: Pick<Lead, 'name' | 'email' | 'phone'>, unknown: string) => l.name || l.email || l.phone || unknown;

/** The last sign of interest, in words. */
export function useSign() {
  const { t } = useTranslation();
  return (s: Interest['sign']) => (s.kind === 'visits' ? t('signs.visits', { count: s.count ?? 1 }) : s.kind === 'click' ? t(`signs.click.${s.action ?? 'link'}`, { defaultValue: t('signs.click.link') }) : t(`signs.${s.kind}`));
}

/** One person in a list: their face, who they are, what they last did, and how interested they look. With `reach`, a tap calls or writes to them from here. */
export function LeadCard({ lead: l, interest, reach = false, testID = 'lead-row' }: { lead: Lead; interest?: Interest | null; reach?: boolean; testID?: string }) {
  const { t } = useTranslation();
  const c = useColors();
  const shadow = useShadow();
  const say = useSign();
  const name = leadName(l, t('leads.unknown'));
  const under = l.company || (l.name ? l.phone || l.email : null) || t(`sources.${l.source}`, { defaultValue: l.source });
  return (
    <Press testID={testID} accessibilityLabel={name} onPress={() => router.push(`/lead/${l.id}`)} style={{ backgroundColor: c.surface, borderRadius: radius.lg, boxShadow: shadow, paddingHorizontal: 14, paddingVertical: 13 }}>
      <Row gap={12}>
        <Avatar name={name} size={48} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text weight="semibold" numberOfLines={1}>
            {name}
          </Text>
          <Text size="sm" tone="muted" numberOfLines={1}>
            {under}
          </Text>
          <Text size="sm" weight="medium" tone="accent" numberOfLines={1}>
            {interest ? `${say(interest.sign)} · ${dayAgo(interest.sign.at)}` : relative(l.createdAt)}
          </Text>
        </View>
        {interest ? <Score interest={interest} /> : null}
      </Row>
      {reach ? <Reach lead={l} /> : null}
    </Press>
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
