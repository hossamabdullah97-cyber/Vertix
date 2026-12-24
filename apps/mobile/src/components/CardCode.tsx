import { useMemo } from 'react';
import { Image, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { faceOf, type CardFace } from '@/lib/card-face';
import type { FullCard } from '@/lib/card-editor';
import type { EditorOrg } from '@/lib/studio';
import { useApi } from '@/lib/use-api';
import { qrArt } from '@/web/qr-art';

/** A code in a card's own look: its colour and shape, with its logo or photo in the middle. It stands on white. */
export function CardCode({ value, code, size, testID }: { value: string; code: CardFace['code']; size: number; testID?: string }) {
  const marked = !!code.picture;
  const art = useMemo(() => qrArt(value, code.dots, marked), [value, code.dots, marked]);
  const side = (size * (art.gap - 1.2)) / art.size;
  const photo = code.mark === 'photo';
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }} accessibilityRole="image" testID={testID}>
      <Svg width={size} height={size} viewBox={`0 0 ${art.size} ${art.size}`} style={{ position: 'absolute' }}>
        <Path d={art.path} fill={code.color} />
      </Svg>
      {marked && <Image source={{ uri: code.picture }} resizeMode={photo ? 'cover' : 'contain'} style={{ width: side, height: side, borderRadius: photo ? side / 2 : side * 0.14, backgroundColor: '#FFFFFF' }} accessibilityIgnoresInvertColors />}
    </View>
  );
}

/** How a card's code is drawn: the card's own look, under its team's, with the company's logo. */
export function useCodeOf(card: FullCard | null | undefined): CardFace | null {
  const org = useApi<EditorOrg>('/orgs/current');
  return useMemo(() => (card ? faceOf(card, org.data, false) : null), [card, org.data]);
}
