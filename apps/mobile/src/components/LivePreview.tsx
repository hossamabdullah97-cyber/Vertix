import { useState } from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';
import { useColors } from '@/lib/theme';
import { SitePart, type FromSite } from './SitePart';

/** The width a phone lays the card out at. */
const CARD_WIDTH = 390;

/**
 * The card drawn by the website itself (/preview/<id>), so it is exactly what
 * visitors see. Given `live`, it shows that instead of the saved card and
 * follows each change as it is typed. With `scale`, it is drawn at a phone's
 * width and shown smaller.
 */
export function LivePreview({ cardId, live, interactive = false, onEdit, scale, style }: { cardId: string; live?: unknown; interactive?: boolean; /** A tap on a part says which it was, rather than doing what visitors get. */ onEdit?: (part: string) => void; scale?: number; style?: StyleProp<ViewStyle> }) {
  const c = useColors();
  const [height, setHeight] = useState(0);
  const query = [live !== undefined && 'live=1', onEdit && 'edit=1'].filter(Boolean).join('&');
  const page = (
    <SitePart
      path={`/preview/${cardId}${query ? `?${query}` : ''}`}
      live={live}
      scroll={interactive}
      touch={interactive}
      follow={interactive && !onEdit}
      onMessage={(m: FromSite) => m.type === 'edit' && onEdit?.(m.part)}
      style={{ flex: 1 }}
    />
  );
  return (
    <View style={[{ overflow: 'hidden', backgroundColor: c.surface }, style]} onLayout={scale ? (e) => setHeight(e.nativeEvent.layout.height) : undefined}>
      {scale ? height > 0 && <View style={{ position: 'absolute', left: 0, top: 0, width: CARD_WIDTH, height: height / scale, transform: [{ scale }], transformOrigin: 'top left' }}>{page}</View> : page}
    </View>
  );
}
