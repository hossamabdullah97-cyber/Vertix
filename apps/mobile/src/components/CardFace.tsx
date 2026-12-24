import { Image, Pressable, StyleSheet, View } from 'react-native';
import QRCode from 'react-native-qrcode-svg';
import { useTranslation } from 'react-i18next';
import { identityOf, lookOf, ltr, type FullCard } from '@/lib/card-editor';
import { cardUrl } from '@/lib/cards';
import { currentLang } from '@/lib/i18n';
import { ground } from '@/lib/tint';
import { radius, useColors } from '@/lib/theme';
import { isUnfinished, kindByKey, kindOf, shortName, summaryOf } from '@/web/link-kinds';
import { BrandTile } from './BrandTile';
import { Press } from './motion';
import { Avatar, Badge, Icon, Row, Text } from './ui';

/** The company's logo on a card, when it has its own. */
export const logoOf = (card: Pick<FullCard, 'theme'>) => (typeof card.theme?.logo === 'string' ? card.theme.logo : '');

const COVER = 148;
const FACE = 96;
/** How many of its ways of contact are written out before the rest are counted. */
const WAYS = 3;
const USUAL = ['WHATSAPP', 'CALL', 'EMAIL', 'INSTAGRAM'];

/**
 * A card as its owner thinks of it: cover, face, name, and how to reach them,
 * with its code in the corner ready to be held up. Drawn by the app, so it is
 * there at once and without a connection; the exact page is a tap away.
 */
export function CardFace({ card, width, height, onOpen, onShare, testID }: { card: FullCard; width: number; height: number; onOpen: () => void; onShare: () => void; testID?: string }) {
  const { t } = useTranslation();
  const c = useColors();
  const who = identityOf(card);
  const look = lookOf(card);
  const lang = currentLang();
  const color = ground(look.accent, c.brand);
  const name = who.fullName.trim() || t('editor.yourName');
  const role = [who.title.trim(), who.company.trim()].filter(Boolean).join(lang === 'ar' ? '، ' : ', ');
  const cover = who.coverImage || (look.layout === 'spotlight' ? who.avatar : '');
  const logo = logoOf(card);
  const ways = (card.actions ?? []).filter((a) => a.isActive && !isUnfinished(a) && a.type !== 'SAVE_CONTACT').sort((a, b) => a.order - b.order);
  const more = ways.length - WAYS;
  const there = new Set(ways.map((a) => kindOf(a).key));
  const missing = USUAL.filter((k) => !there.has(k))
    .slice(0, Math.max(0, WAYS - ways.length))
    .map((k) => kindByKey(k)!);
  return (
    <Press testID={testID} accessibilityLabel={[name, role].filter(Boolean).join(', ')} onPress={onOpen} style={{ width, height, borderRadius: radius.xl, backgroundColor: c.surface, overflow: 'hidden', boxShadow: '0 22px 40px -22px rgba(11, 26, 63, 0.5), 0 1px 2px rgba(11, 18, 36, 0.06)' }}>
      <View style={{ height: COVER, backgroundColor: color }}>
        {cover ? <Image source={{ uri: cover }} style={StyleSheet.absoluteFill} resizeMode="cover" accessibilityIgnoresInvertColors /> : null}
        {!card.isPublished && (
          <View style={{ position: 'absolute', top: 14, start: 14 }}>
            <Badge label={t('cards.draft')} tone="warning" />
          </View>
        )}
        {logo ? <Image source={{ uri: logo }} resizeMode="contain" accessibilityIgnoresInvertColors style={{ position: 'absolute', top: 14, start: card.isPublished ? 14 : undefined, end: card.isPublished ? undefined : 14, width: 60, height: 44, borderRadius: 12, backgroundColor: '#FFFFFF' }} /> : null}
      </View>
      <Row align="flex-end" style={{ justifyContent: 'space-between', marginTop: -FACE / 2 - 4, paddingHorizontal: 20 }}>
        <View style={{ borderRadius: FACE, borderWidth: 4, borderColor: c.surface, backgroundColor: c.surface }}>{who.avatar ? <Image source={{ uri: who.avatar }} style={{ width: FACE, height: FACE, borderRadius: FACE / 2 }} accessibilityIgnoresInvertColors /> : <Avatar name={name} size={FACE} />}</View>
        {card.isPublished && (
          <Pressable onPress={onShare} accessibilityRole="button" accessibilityLabel={t('share.title')} testID="face-code" hitSlop={6} style={{ padding: 9, borderRadius: 20, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: c.line, boxShadow: '0 8px 20px -10px rgba(11, 26, 63, 0.45)' }}>
            <QRCode value={`${cardUrl(card.slug)}?via=qr`} size={76} color="#10141C" backgroundColor="#FFFFFF" ecl="L" />
          </Pressable>
        )}
      </Row>
      <View style={{ paddingHorizontal: 20, paddingTop: 10, flex: 1 }}>
        <Text weight="bold" numberOfLines={1} style={{ fontSize: 25, lineHeight: 37 }}>
          {name}
        </Text>
        {role ? (
          <Text tone="muted" numberOfLines={1}>
            {role}
          </Text>
        ) : null}
        <View style={{ gap: 11, marginTop: 14 }}>
          {ways.slice(0, WAYS).map((a) => {
            const kind = kindOf(a);
            const value = summaryOf(a).trim();
            const label = typeof a.config.label === 'string' ? a.config.label.trim() : '';
            return (
              <Row key={a.id} gap={12}>
                <BrandTile icon={kind.icon} color={kind.color} size={38} radius={12} />
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text weight="medium" numberOfLines={1} style={{ fontSize: 15, lineHeight: 22 }}>
                    {label || shortName(kind, lang)}
                  </Text>
                  {value ? (
                    <Text size="sm" tone="muted" numberOfLines={1} style={{ lineHeight: 19 }}>
                      {ltr(value.replace(/^https?:\/\/(www\.)?/, ''))}
                    </Text>
                  ) : null}
                </View>
              </Row>
            );
          })}
          {more > 0 && (
            <Text size="sm" weight="medium" tone="accent">
              {t('cards.moreWays', { count: more })}
            </Text>
          )}
          {/* What most cards have and this one does not yet, where it would stand. */}
          {missing.map((kind) => (
            <Row key={kind.key} gap={12}>
              <View style={{ width: 38, height: 38, borderRadius: 12, borderWidth: 1.5, borderStyle: 'dashed', borderColor: c.lineStrong, alignItems: 'center', justifyContent: 'center' }}>
                <Icon name="plus" size={17} color={c.faint} />
              </View>
              <Text tone="muted" style={{ flex: 1, fontSize: 15 }} numberOfLines={1}>
                {t('cards.addWay', { way: shortName(kind, lang) })}
              </Text>
            </Row>
          ))}
        </View>
      </View>
    </Press>
  );
}
