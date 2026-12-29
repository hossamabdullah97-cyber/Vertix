import { useMemo, useState } from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';
import { useColors } from '@/lib/theme';
import { SitePart, type FromSite } from './SitePart';

/** The width the page lays a card out at with `fit`. */
const PHONE = 390;

/**
 * The card drawn by the website itself (/preview/<id>), so it is exactly what
 * visitors see. Given `live`, it shows that instead of the saved card and
 * follows each change as it is typed. With `fit`, it is laid out at a phone's
 * width however wide it is shown: the page draws itself smaller, as a page
 * shrunk by the app is left half undrawn on Android.
 */
export function LivePreview({ cardId, live, interactive = false, onEdit, fit = false, covered = 0, style }: { cardId: string; live?: object; interactive?: boolean; /** A tap on a part says which it was, rather than doing what visitors get. */ onEdit?: (part: string, field?: string) => void; fit?: boolean; /** How much of its foot something stands on: the page keeps the card in what is left. */ covered?: number; style?: StyleProp<ViewStyle> }) {
  const c = useColors();
  const [wide, setWide] = useState(0);
  const sent = useMemo(() => (covered && wide && live ? { ...live, covered: Math.round(fit ? (covered * PHONE) / wide : covered) } : live), [live, covered, wide, fit]);
  const query = [live !== undefined && 'live=1', onEdit && 'edit=1', fit && `fit=${wide}`].filter(Boolean).join('&');
  return (
    <View style={[{ overflow: 'hidden', backgroundColor: c.surface }, style]} onLayout={fit ? (e) => setWide(Math.round(e.nativeEvent.layout.width)) : undefined}>
      {(!fit || wide > 0) && (
        <SitePart
          path={`/preview/${cardId}${query ? `?${query}` : ''}`}
          live={sent}
          fit={fit ? wide : undefined}
          scroll={interactive}
          touch={interactive}
          follow={interactive && !onEdit}
          onMessage={(m: FromSite) => m.type === 'edit' && onEdit?.(m.part, m.field)}
          style={{ flex: 1 }}
        />
      )}
    </View>
  );
}
