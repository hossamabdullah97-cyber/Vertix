import type { ReactNode } from 'react';
import { Image, Pressable, StyleSheet, Text as RNText, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { identityOf, lightness, lookOf, type FullCard } from '@/lib/card-editor';
import { fonts, radius } from '@/lib/theme';
import { currentLang } from '@/lib/i18n';
import { startSide } from './ui';

/**
 * A card as the website's Home shows it: its own cover, or its colour with the
 * name large on it, and a dark glass at the bottom for what is said about it.
 */
export function CardTile({ card, height, onPress, footer, badge, testID }: { card: FullCard; height: number; onPress: () => void; footer?: ReactNode; badge?: ReactNode; testID?: string }) {
  const { t } = useTranslation();
  const who = identityOf(card);
  const look = lookOf(card);
  // The spotlight design fills the card with the person's own photo.
  const photo = who.coverImage || (look.layout === 'spotlight' ? who.avatar : '');
  const ink = photo ? '#FFFFFF' : lightness(look.accent) > 0.62 ? '#141414' : '#FFFFFF';
  const name = who.fullName.trim() || t('editor.yourName');
  const role = [who.title.trim(), who.company.trim()].filter(Boolean).join(currentLang() === 'ar' ? '، ' : ', ');
  const words = (
    <>
      <RNText numberOfLines={2} style={{ color: ink, fontFamily: fonts.semibold, fontSize: footer ? 24 : 19, lineHeight: footer ? 33 : 27, textAlign: startSide() }}>
        {name}
      </RNText>
      {role ? (
        <RNText numberOfLines={1} style={{ color: ink, opacity: 0.86, fontFamily: fonts.regular, fontSize: 14, lineHeight: 21, textAlign: startSide() }}>
          {role}
        </RNText>
      ) : null}
    </>
  );
  return (
    <Pressable testID={testID} accessibilityRole="button" accessibilityLabel={[name, role].filter(Boolean).join(', ')} onPress={onPress} style={({ pressed }) => ({ height, borderRadius: radius.xl, overflow: 'hidden', backgroundColor: photo ? '#0F141C' : look.accent, opacity: pressed ? 0.9 : 1 })}>
      {photo ? <Image source={{ uri: photo }} style={StyleSheet.absoluteFill} resizeMode="cover" accessibilityIgnoresInvertColors /> : null}
      {!photo && <View style={{ paddingHorizontal: 22, paddingTop: 20 }}>{words}</View>}
      {!photo && who.avatar && !footer ? <Image source={{ uri: who.avatar }} style={{ position: 'absolute', bottom: 16, start: 20, width: 58, height: 58, borderRadius: 20 }} accessibilityIgnoresInvertColors /> : null}
      {badge ? <View style={{ position: 'absolute', top: 16, end: 16 }}>{badge}</View> : null}
      {footer || photo ? (
        <View style={{ position: 'absolute', start: 12, end: 12, bottom: 12, borderRadius: 20, paddingHorizontal: 18, paddingVertical: 13, backgroundColor: 'rgba(15, 20, 28, 0.72)', borderWidth: 1, borderColor: 'rgba(255, 255, 255, 0.16)' }}>{footer ?? words}</View>
      ) : null}
    </Pressable>
  );
}
