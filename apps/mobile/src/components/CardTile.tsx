import type { ReactNode } from 'react';
import { Image, StyleSheet, Text as RNText, View, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { useTranslation } from 'react-i18next';
import { identityOf, lightness, lookOf, type FullCard } from '@/lib/card-editor';
import { fonts, radius } from '@/lib/theme';
import { currentLang } from '@/lib/i18n';
import { Press } from './motion';
import { Over } from './Stage';
import { Row, startSide } from './ui';

/**
 * A card at a glance: its own cover, or its colour, with whose it is written
 * at its foot. `corner` stands beside the name, `foot` under it.
 */
export function CardTile({ card, height, onPress, corner, foot, badge, large = false, testID, style }: { card: FullCard; height: number; onPress: () => void; corner?: ReactNode; foot?: ReactNode; badge?: ReactNode; large?: boolean; testID?: string; style?: StyleProp<ViewStyle> }) {
  const { t } = useTranslation();
  const who = identityOf(card);
  const look = lookOf(card);
  // The spotlight design fills the card with the person's own photo.
  const photo = who.coverImage || (look.layout === 'spotlight' ? who.avatar : '');
  const ink = photo ? '#FFFFFF' : lightness(look.accent) > 0.62 ? '#141414' : '#FFFFFF';
  const name = who.fullName.trim() || t('editor.yourName');
  const role = [who.title.trim(), who.company.trim()].filter(Boolean).join(currentLang() === 'ar' ? '، ' : ', ');
  return (
    <Press
      testID={testID}
      accessibilityLabel={[name, role].filter(Boolean).join(', ')}
      onPress={onPress}
      style={[{ height, borderRadius: radius.xl, overflow: 'hidden', backgroundColor: photo ? '#0F141C' : look.accent, boxShadow: '0 18px 36px -18px rgba(11, 26, 63, 0.55)' }, style]}
    >
      {photo ? <Image source={{ uri: photo }} style={StyleSheet.absoluteFill} resizeMode="cover" accessibilityIgnoresInvertColors /> : null}
      <Over>
      <Svg width="100%" height="100%" viewBox="0 0 1 1" preserveAspectRatio="none">
        <Defs>
          <LinearGradient id="foot" x1="0" y1="0" x2="0" y2="1">
            <Stop offset={photo ? 0.28 : 0.2} stopColor="#0A1020" stopOpacity={0} />
            <Stop offset="1" stopColor="#0A1020" stopOpacity={photo ? 0.9 : ink === '#FFFFFF' ? 0.28 : 0} />
          </LinearGradient>
        </Defs>
        <Rect width="1" height="1" fill="url(#foot)" />
      </Svg>
      </Over>
      {who.avatar && who.avatar !== photo ? <Image source={{ uri: who.avatar }} style={{ position: 'absolute', top: 18, start: 18, width: large ? 72 : 56, height: large ? 72 : 56, borderRadius: large ? 24 : 19, borderWidth: 2, borderColor: 'rgba(255, 255, 255, 0.85)' }} accessibilityIgnoresInvertColors /> : null}
      {badge ? <View style={{ position: 'absolute', top: 16, end: 16 }}>{badge}</View> : null}
      <View style={{ position: 'absolute', start: 18, end: 18, bottom: 16, gap: 12 }}>
        <Row gap={12} align="flex-end">
          <View style={{ flex: 1, minWidth: 0 }}>
            <RNText numberOfLines={2} style={{ color: ink, fontFamily: fonts.semibold, fontSize: large ? 28 : 23, lineHeight: large ? 40 : 33, textAlign: startSide() }}>
              {name}
            </RNText>
            {role ? (
              <RNText numberOfLines={1} style={{ color: ink, opacity: 0.9, fontFamily: fonts.regular, fontSize: 14, lineHeight: 22, textAlign: startSide() }}>
                {role}
              </RNText>
            ) : null}
          </View>
          {corner}
        </Row>
        {foot}
      </View>
    </Press>
  );
}
