import { useColorScheme, useWindowDimensions, View } from 'react-native';
import { look } from '@/lib/cache';
import type { FullCard } from '@/lib/card-editor';
import { faceOf } from '@/lib/card-face';
import { useSession } from '@/lib/session';
import type { EditorOrg } from '@/lib/studio';
import { useColors } from '@/lib/theme';
import { isUnfinished, kindOf, shortName } from '@/web/link-kinds';
import type { Look } from '@/web/look';
import { BrandTile } from '../BrandTile';
import { CardTop } from '../CardTop';
import { Row, Text } from '../ui';

/** How tall each arrangement's top is on the card's page, laid out 390 wide. */
const TOPS: Record<Look['layout'], number> = { classic: 400, centered: 330, spotlight: 380, banner: 392, split: 372, minimal: 226 };

/** The card as the app itself draws it, in the place of its page until that has loaded. */
export function Poster({ card }: { card: FullCard }) {
  const { workspace } = useSession();
  const { width } = useWindowDimensions();
  const dark = useColorScheme() === 'dark';
  const org = look<EditorOrg>(workspace?.org.id ?? null, '/orgs/current')?.data;
  const face = faceOf(card, org, dark);
  const { layout, coverH, links } = face.look;
  // Without a photo, the first arrangement is lower.
  const tall = (layout === 'classic' || layout === 'spotlight' ? coverH : null) ?? (layout === 'classic' && !face.photo ? 300 : TOPS[layout]);
  const apps = links === 'icons' ? (card.actions ?? []).filter((x) => x.isActive && !isUnfinished(x) && x.type !== 'SAVE_CONTACT').sort((a, b) => a.order - b.order).slice(0, 8) : [];
  const lang = card.theme?.lang === 'ar' ? 'ar' : 'en';
  return (
    <View testID="card-poster" style={{ flex: 1, backgroundColor: face.surface }}>
      <View style={{ borderBottomStartRadius: 30, borderBottomEndRadius: 30, overflow: 'hidden' }}>
        <CardTop card={card} org={org} dark={dark} height={Math.round((tall * width) / 390)} inset={20} lap={6} plain />
      </View>
      <Row gap={0} style={{ flexWrap: 'wrap', justifyContent: 'center', paddingHorizontal: 18, paddingTop: 20, rowGap: 16 }}>
        {apps.map((x) => {
          const kind = kindOf(x);
          return (
            <View key={x.id} style={{ width: '25%', alignItems: 'center', gap: 6 }}>
              <BrandTile icon={kind.icon} color={kind.color} size={Math.round((62 * width) / 390)} />
              <Text numberOfLines={1} style={{ color: face.ink, fontSize: 13, lineHeight: 19 }}>
                {shortName(kind, lang)}
              </Text>
            </View>
          );
        })}
      </Row>
    </View>
  );
}

/** The card in small, as the app draws it: a picture of how it stands now. */
export function Small({ card }: { card: FullCard }) {
  const { width } = useWindowDimensions();
  const c = useColors();
  const [w, h] = [104, 148];
  const by = w / width;
  return (
    <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ width: w, height: h, borderRadius: 14, overflow: 'hidden', borderWidth: 1, borderColor: c.line }}>
      <View style={{ position: 'absolute', top: 0, left: 0, width, height: h / by, transformOrigin: 'top left', transform: [{ scale: by }] }}>
        <Poster card={card} />
      </View>
    </View>
  );
}
