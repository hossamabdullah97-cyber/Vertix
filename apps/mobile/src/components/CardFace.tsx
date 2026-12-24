import { Image, PixelRatio, StyleSheet, View } from 'react-native';
import QRCode from 'react-native-qrcode-svg';
import { useTranslation } from 'react-i18next';
import { identityOf, lookOf, type FullCard } from '@/lib/card-editor';
import { cardUrl } from '@/lib/cards';
import { currentLang } from '@/lib/i18n';
import { ground } from '@/lib/tint';
import { radius, useColors } from '@/lib/theme';
import { isUnfinished, kindOf } from '@/web/link-kinds';
import { BrandTile } from './BrandTile';
import { Press } from './motion';
import { Avatar, Badge, Row, Text } from './ui';

/** The company's logo on a card, when it has its own. */
export const logoOf = (card: Pick<FullCard, 'theme'>) => (typeof card.theme?.logo === 'string' ? card.theme.logo : '');

const COVER = 124;
const FACE = 76;
/** How many of its ways of contact are shown before the rest are counted. */
const WAYS = 5;
/** Tall enough for every card, so they stay level as they are leafed through. */
const NAMED = 132;
export const FACE_HEIGHT = 166 + NAMED * Math.min(1.6, Math.max(1, PixelRatio.getFontScale()));

/**
 * A card at a glance: cover, face, name, and how to reach them. Drawn by the
 * app, so it is there at once and without a connection; the exact page is a
 * tap away. With `code`, its QR code stands in the corner (the welcome).
 */
export function CardFace({ card, width, onOpen, code = false, testID }: { card: FullCard; width: number; onOpen: () => void; code?: boolean; testID?: string }) {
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
  // One mark for each kind: three WhatsApp numbers are WhatsApp.
  const marks = [...new Map(ways.map((x) => [kindOf(x).key, kindOf(x)])).values()];
  return (
    <Press testID={testID} accessibilityLabel={[name, role].filter(Boolean).join(', ')} onPress={onOpen} style={{ width, height: FACE_HEIGHT, borderRadius: radius.xl, backgroundColor: c.surface, overflow: 'hidden', boxShadow: '0 14px 30px -14px rgba(11, 26, 63, 0.22), 0 0 0 1px rgba(11, 18, 36, 0.05)' }}>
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
        {code ? (
          <View style={{ padding: 9, borderRadius: 20, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: c.line, boxShadow: '0 8px 20px -10px rgba(11, 26, 63, 0.45)' }}>
            <QRCode value={`${cardUrl(card.slug)}?via=qr`} size={70} color="#10141C" backgroundColor="#FFFFFF" ecl="L" />
          </View>
        ) : null}
      </Row>
      <View style={{ paddingHorizontal: 20, paddingTop: 10, flex: 1 }}>
        <Text weight="semibold" numberOfLines={1} style={{ fontSize: 20, lineHeight: 30 }}>
          {name}
        </Text>
        {role ? (
          <Text tone="muted" numberOfLines={1}>
            {role}
          </Text>
        ) : null}
        {ways.length ? (
          <Row gap={8} style={{ marginTop: 14 }}>
            {marks.slice(0, WAYS).map((k) => (
              <BrandTile key={k.key} icon={k.icon} color={k.color} size={34} radius={11} />
            ))}
            {marks.length > WAYS && (
              <View style={{ minWidth: 34, height: 34, borderRadius: 11, backgroundColor: c.canvas, alignItems: 'center', justifyContent: 'center' }}>
                <Text size="sm" weight="semibold" tone="muted">{`+${marks.length - WAYS}`}</Text>
              </View>
            )}
          </Row>
        ) : null}
      </View>
    </Press>
  );
}
