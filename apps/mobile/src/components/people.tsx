import { Pressable, View } from 'react-native';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import type { Interest, Lead } from '@/lib/crm';
import { dayAgo, relative, time } from '@/lib/format';
import { channelsOf, reachOut } from '@/lib/reach';
import { radius, useColors, useShadow } from '@/lib/theme';
import { toast } from './Toast';
import { Face } from './Face';
import { Icon, Row, Text } from './ui';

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
  return (s: Interest['sign'], metAt?: string | null) => (metAt && (s.kind === 'met' || s.kind === 'added') ? t('signs.metAt', { place: metAt }) : s.kind === 'visits' ? t('signs.visits', { count: s.count ?? 1 }) : s.kind === 'click' ? t(`signs.click.${s.action ?? 'link'}`, { defaultValue: t('signs.click.link') }) : t(`signs.${s.kind}`));
}

/** What the last sign was, as a small mark on their face. */
const SIGNS: Record<Interest['sign']['kind'], { icon: string; color: string }> = {
  visits: { icon: 'eye', color: '#1557E6' },
  click: { icon: 'tap', color: '#6A4BE0' },
  save: { icon: 'bookmark', color: '#6A4BE0' },
  left: { icon: 'id-card', color: '#C2620E' },
  met: { icon: 'handshake', color: '#0E8C7F' },
  added: { icon: 'user-plus', color: '#5B6576' },
};
const signMark = (s: Interest['sign']) => (s.kind === 'click' && /whatsapp/i.test(s.action ?? '') ? { icon: 'whatsapp', color: '#178A43' } : s.kind === 'click' && /call|phone/i.test(s.action ?? '') ? { icon: 'phone', color: '#178A43' } : SIGNS[s.kind]);

/** One person in a list: who they are, what they last did, and when. With `reach`, a tap calls or writes to them from here. */
export function LeadCard({ lead: l, interest, reach = false, boxed = false, under, testID = 'lead-row' }: { lead: Lead; interest?: Interest | null; reach?: boolean; /** Standing alone, not on a sheet with others. */ boxed?: boolean; /** The day it stands under, which its own time need not repeat. */ under?: string; testID?: string }) {
  const { t } = useTranslation();
  const c = useColors();
  const shadow = useShadow();
  const say = useSign();
  const name = leadName(l, t('leads.unknown'));
  const mark = interest ? signMark(interest.sign) : null;
  const at = interest?.sign.at ?? l.createdAt;
  const hot = interest?.warmth === 'HOT';
  return (
    <Pressable testID={testID} accessibilityRole="button" accessibilityLabel={hot ? `${name}، ${t('temperature.HOT')}` : name} onPress={() => router.push(`/lead/${l.id}`)} style={({ pressed }) => ({ backgroundColor: pressed ? c.canvas : c.surface, paddingHorizontal: 16, paddingVertical: boxed ? 14 : 10, ...(boxed ? { borderRadius: radius.lg, boxShadow: shadow } : {}) })}>
      <Row gap={13}>
        <View>
          <Face name={name} photo={l.photoUrl} size={50} />
          {mark ? (
            <View style={{ position: 'absolute', bottom: -5, end: -7, width: 23, height: 23, borderRadius: 12, borderWidth: 2.5, borderColor: c.surface, backgroundColor: mark.color, alignItems: 'center', justifyContent: 'center' }}>
              <Icon name={mark.icon} size={12} color="#FFFFFF" />
            </View>
          ) : null}
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Row gap={5}>
            <Text weight="semibold" numberOfLines={1} style={{ flexShrink: 1, fontSize: 15.5 }}>
              {name}
            </Text>
            {/* Only those worth calling first are marked: a mark on everyone says nothing. */}
            {hot ? <Icon name="flame" size={16} color={c.hot} /> : null}
          </Row>
          <Text size="sm" tone="muted" numberOfLines={1}>
            {interest ? say(interest.sign, l.metAt) : (l.company ?? relative(l.createdAt))}
          </Text>
        </View>
        <Text size="xs" tone="faint" numberOfLines={1} style={{ alignSelf: 'flex-start', marginTop: 3 }}>
          {under === 'today' || under === 'yesterday' ? time(at) : dayAgo(at)}
        </Text>
      </Row>
      {reach ? <Reach lead={l} /> : null}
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
    <Row gap={8} style={{ marginTop: 9, marginStart: 63 }}>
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
            style={({ pressed }) => ({ minHeight: 38, paddingHorizontal: 15, borderRadius: 19, flexDirection: 'row', gap: 6, alignItems: 'center', justifyContent: 'center', backgroundColor: green ? c.successSoft : c.canvas, opacity: pressed ? 0.7 : 1 })}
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

/** A mark over a word: what can be done, in one tap. A tile on the page; round on a coloured screen. */
export function RoundAction({ icon, label, onPress, tone, glass = false, testID, disabled }: { icon: string; label: string; onPress: () => void; /** Filled with this, for the one mostly wanted. */ tone?: string; /** On a coloured screen. */ glass?: boolean; testID?: string; disabled?: boolean }) {
  const c = useColors();
  const shadow = useShadow();
  const ink = glass || tone ? '#FFFFFF' : c.ink;
  return (
    <Pressable onPress={onPress} disabled={disabled} accessibilityRole="button" accessibilityState={{ disabled }} testID={testID} style={({ pressed }) => [{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: glass ? 6 : 5, opacity: disabled ? 0.4 : 1, transform: [{ scale: pressed ? 0.95 : 1 }] }, !glass && { minHeight: 76, borderRadius: 22, backgroundColor: tone ?? c.surface, boxShadow: tone ? undefined : shadow }]}>
      {glass ? (
        <View style={{ width: 54, height: 54, borderRadius: 27, backgroundColor: 'rgba(255, 255, 255, 0.18)', borderWidth: 0.5, borderColor: 'rgba(255, 255, 255, 0.28)', alignItems: 'center', justifyContent: 'center' }}>
          <Icon name={icon} size={24} color={ink} />
        </View>
      ) : (
        <Icon name={icon} size={24} color={ink} />
      )}
      <Text size="sm" weight="medium" numberOfLines={1} style={{ color: ink }}>
        {label}
      </Text>
    </Pressable>
  );
}
