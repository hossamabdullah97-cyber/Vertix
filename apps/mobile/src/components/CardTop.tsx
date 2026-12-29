import { useEffect, useId, useState, type ReactNode } from 'react';
import { Image, Pressable, StyleSheet, useWindowDimensions, View, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { Circle, Defs, Line, LinearGradient, Path, Pattern, RadialGradient, Rect, Stop } from 'react-native-svg';
import { useTranslation } from 'react-i18next';
import { faceOf, type CardFace } from '@/lib/card-face';
import type { FullCard } from '@/lib/card-editor';
import { currentLang } from '@/lib/i18n';
import type { EditorOrg } from '@/lib/studio';
import { shade, textOn } from '@/web/color';
import { isUnfinished, kindOf } from '@/web/link-kinds';
import { Badge, Icon, initialsOf, Row, Text } from './ui';

/** A way of contact's mark, and the most of them in a row; the rest are counted. */
const MARK = 46;
const GAP = 8;
const WAYS = 6;
/** Behind a photo while it loads, and at its foot. */
const NIGHT = '#0F141C';

/**
 * A card as whoever opens it sees it: the top of the page it opens on, in the
 * arrangement, the colours and the photo's shape its owner chose (the
 * website's own is Header in PublicProfile.tsx). `inset` is what the phone's
 * bar and the buttons over it take at its top, `lap` what the sheet after it
 * covers at its foot.
 */
export function CardTop({ card, org, dark, height, inset, lap, onPress, plain = false, testID }: { card: FullCard; org: EditorOrg | null | undefined; /** The phone is in its dark mode, for a card that follows it. */ dark: boolean; height: number; inset: number; lap: number; onPress?: () => void; /** Only who it is: its accounts stand elsewhere. */ plain?: boolean; testID?: string }) {
  const { t } = useTranslation();
  const face = faceOf(card, org, dark);
  const { look } = face;
  const name = face.name || t('editor.yourName');
  const role = [face.title, face.company].filter(Boolean).join(currentLang() === 'ar' ? '، ' : ', ');
  const foot = lap + 20;
  const round = (r: number) => Math.round(r * look.radius);

  const words = (ink: string, size: number, center = false) => (
    <>
      <Text weight="bold" numberOfLines={2} style={{ color: ink, fontSize: size, lineHeight: Math.round(size * 1.46), textAlign: center ? 'center' : undefined }}>
        {name}
      </Text>
      {role ? (
        <Text numberOfLines={2} style={{ color: ink, opacity: 0.86, fontSize: 16, lineHeight: 25, textAlign: center ? 'center' : undefined }}>
          {role}
        </Text>
      ) : null}
    </>
  );
  const marks = (ink: string, { center = false, sides = 44 } = {}) => (plain ? null : <Marks card={card} ink={ink} center={center} sides={sides} />);
  const large = name.length > 18 ? 27 : 31;

  const body = (): ReactNode => {
    switch (face.layout) {
      case 'centered':
        return (
          <>
            <View style={{ flex: 1, borderBottomStartRadius: round(30), borderBottomEndRadius: round(30), overflow: 'hidden' }}>
              <Cover face={face} />
            </View>
            <View style={{ alignItems: 'center', paddingHorizontal: 22, paddingBottom: foot, marginTop: -66 }}>
              <Portrait face={face} name={name} size={132} ring={face.surface} />
              <View style={{ marginTop: 10, alignItems: 'center' }}>{words(face.ink, large - 3, true)}</View>
              {marks(face.ink, { center: true })}
            </View>
          </>
        );
      case 'banner':
        return (
          <>
            <View style={{ flex: 1, borderBottomStartRadius: round(30), borderBottomEndRadius: round(30), overflow: 'hidden' }}>
              <Cover face={face} />
            </View>
            <Row gap={14} style={{ marginTop: -50, marginHorizontal: 16, padding: 18, borderRadius: round(26), backgroundColor: face.panel, boxShadow: '0 12px 28px -14px rgba(8, 14, 30, 0.45)' }}>
              <View style={{ flex: 1, minWidth: 0 }}>{words(face.onPanel, 23)}</View>
              <Portrait face={face} name={name} size={82} tile />
            </Row>
            <View style={{ paddingHorizontal: 22, paddingBottom: foot }}>{marks(face.ink, { center: true })}</View>
          </>
        );
      case 'split':
        return (
          <>
            <View style={{ flex: 1, overflow: 'hidden' }}>
              <Cover face={face} />
            </View>
            <View style={{ paddingHorizontal: 22, paddingTop: 22, paddingBottom: foot, backgroundColor: face.panel }}>
              <Row gap={14}>
                <View style={{ flex: 1, minWidth: 0 }}>{words(face.onPanel, 25)}</View>
                <Portrait face={face} name={name} size={88} tile />
              </Row>
              {marks(face.onPanel)}
            </View>
          </>
        );
      case 'minimal':
        return (
          <View style={{ flex: 1, justifyContent: 'flex-end', paddingHorizontal: 22, paddingTop: inset, paddingBottom: foot }}>
            <Portrait face={face} name={name} size={Math.round(Math.min(148, height * 0.27))} />
            <View style={{ marginTop: 18 }}>{words(face.ink, large)}</View>
            <View style={{ width: 40, height: 3, borderRadius: 2, marginTop: 14, backgroundColor: look.accent }} />
            {marks(face.ink)}
          </View>
        );
      case 'spotlight':
        return (
          <>
            <View style={StyleSheet.absoluteFill}>
              <Cover face={face} />
              {!face.photo && !!face.name && (
                <Text weight="bold" allowFontScaling={false} style={{ position: 'absolute', top: height * 0.26, start: 0, end: 0, textAlign: 'center', color: face.top, opacity: 0.3, fontSize: 104, lineHeight: 150 }}>
                  {initialsOf(name)}
                </Text>
              )}
              <Fade />
            </View>
            <View style={{ flex: 1, justifyContent: 'flex-end', paddingHorizontal: 22, paddingBottom: foot }}>
              {words('#FFFFFF', large)}
              {marks('#FFFFFF')}
            </View>
          </>
        );
      default: {
        if (!face.photo)
          // Their colour, with who they are written straight on it.
          return (
            <>
              <View style={StyleSheet.absoluteFill}>
                <Cover face={face} />
              </View>
              <View style={{ flex: 1, justifyContent: 'flex-end', paddingHorizontal: 22, paddingTop: inset, paddingBottom: foot }}>
                <Portrait face={face} name={name} size={plain ? 60 : Math.round(Math.min(156, height * 0.28))} tile />
                <View style={plain ? { marginTop: 'auto' } : { marginTop: 18 }}>{words(face.top, large + 3)}</View>
                {marks(face.top)}
              </View>
            </>
          );
        const [ground, ink] = ({ glass: ['rgba(15, 20, 28, 0.66)', '#FFFFFF'], light: ['rgba(255, 255, 255, 0.96)', '#14171C'], brand: [face.panel, face.onPanel], none: ['transparent', '#FFFFFF'] } as const)[look.panel];
        const bare = look.panel === 'none';
        return (
          <>
            <View style={StyleSheet.absoluteFill}>
              <Cover face={face} />
              {bare && <Fade />}
            </View>
            <View style={{ flex: 1, justifyContent: 'flex-end', paddingHorizontal: bare ? 22 : 14, paddingBottom: bare ? foot : lap + 14 }}>
              <View style={{ borderRadius: round(26), backgroundColor: ground, borderWidth: look.panel === 'glass' ? 1 : 0, borderColor: 'rgba(255, 255, 255, 0.18)', padding: bare ? 0 : 18 }}>
                <Row gap={14}>
                  <View style={{ flex: 1, minWidth: 0 }}>{words(ink, large - 5)}</View>
                  <Portrait face={face} name={name} size={84} tile />
                </Row>
                {marks(ink, { sides: bare ? 44 : 66 })}
              </View>
            </View>
          </>
        );
      }
    }
  };

  return (
    <Pressable testID={testID} accessibilityRole="button" accessibilityLabel={[name, role].filter(Boolean).join(', ')} onPress={onPress} style={{ height, overflow: 'hidden', backgroundColor: face.surface }}>
      {body()}
      {!card.isPublished && !plain && (
        <View pointerEvents="none" style={{ position: 'absolute', top: inset - 38, start: 0, end: 0, alignItems: 'center' }}>
          <View>
            <Badge label={t('cards.draft')} tone="warning" />
          </View>
        </View>
      )}
    </Pressable>
  );
}

/** How the card is reached: a mark for each kind, three WhatsApp numbers being WhatsApp. */
function Marks({ card, ink, center, sides }: { card: FullCard; ink: string; center: boolean; /** What stands beside the row, across the phone. */ sides: number }) {
  const { width } = useWindowDimensions();
  const ways = (card.actions ?? []).filter((a) => a.isActive && !isUnfinished(a) && a.type !== 'SAVE_CONTACT').sort((a, b) => a.order - b.order);
  const kinds = [...new Map(ways.map((x) => [kindOf(x).key, kindOf(x)])).values()];
  if (!kinds.length) return null;
  const light = ink.toUpperCase() === '#FFFFFF';
  const round = { width: MARK, height: MARK, borderRadius: MARK / 2, borderWidth: light ? 0.5 : 0, borderColor: 'rgba(255, 255, 255, 0.3)', backgroundColor: light ? 'rgba(255, 255, 255, 0.18)' : 'rgba(11, 15, 25, 0.07)', alignItems: 'center', justifyContent: 'center' } as const;
  const fit = Math.max(2, Math.min(WAYS, Math.floor((width - sides + GAP) / (MARK + GAP))));
  const shown = kinds.slice(0, kinds.length > fit ? fit - 1 : fit);
  return (
    <Row gap={GAP} style={{ marginTop: 16, justifyContent: center ? 'center' : 'flex-start' }}>
      {shown.map((k) => (
        <View key={k.key} style={round}>
          <Icon name={k.icon} size={22} color={ink} />
        </View>
      ))}
      {kinds.length > shown.length && (
        <View style={round}>
          <Text weight="semibold" style={{ color: ink, fontSize: 14 }}>{`+${kinds.length - shown.length}`}</Text>
        </View>
      )}
    </Row>
  );
}

/**
 * The person's photo in the shape the card gives it, filling it from edge to
 * edge; else the company's logo, whole; else their initials. A `tile` stands
 * on the cover or on a panel, so it brings a ground of its own.
 */
function Portrait({ face, name, size, tile = false, ring }: { face: CardFace; name: string; size: number; tile?: boolean; ring?: string }) {
  const { look, avatar, logo } = face;
  const circle = tile ? look.photoShape === 'circle' : face.circle;
  const radius = circle ? size / 2 : look.photoShape === 'square' ? 6 : Math.round(size * 0.25 * look.radius);
  const picture = avatar || logo;
  const onTile = face.top === '#FFFFFF' || face.photo ? '#FFFFFF' : '#14171C';
  const ground = picture || !tile ? '#FFFFFF' : onTile;
  const edge = ring ? 4 : 0;
  return (
    <View style={{ width: size + edge * 2, height: size + edge * 2, borderRadius: radius + (radius ? edge : 0), padding: edge, backgroundColor: ring }}>
      <View style={{ width: size, height: size, borderRadius: radius, overflow: 'hidden', borderWidth: !avatar && logo && !tile ? 1 : 0, borderColor: 'rgba(11, 15, 25, 0.1)', alignItems: 'center', justifyContent: 'center', backgroundColor: !picture && !tile ? look.accent : ground }}>
        {picture ? (
          <Image source={{ uri: picture }} resizeMode={avatar ? 'cover' : 'contain'} accessibilityIgnoresInvertColors style={avatar ? StyleSheet.absoluteFill : { width: size * 0.72, height: size * 0.72 }} />
        ) : !face.name ? (
          <Icon name="user" size={Math.round(size * 0.5)} color={!tile ? textOn(look.accent) : ground === '#FFFFFF' ? face.deep : look.accent} />
        ) : (
          <Text weight="bold" allowFontScaling={false} style={{ color: !tile ? textOn(look.accent) : ground === '#FFFFFF' ? face.deep : look.accent, fontSize: size * 0.36, lineHeight: size * 0.56, textAlign: 'center' }}>
            {initialsOf(name)}
          </Text>
        )}
      </View>
    </View>
  );
}

/** The cover: its photo, the part of it the owner chose and as dark as they want it, or its colour and drawing. */
function Cover({ face }: { face: CardFace }) {
  const { look, photo } = face;
  if (!photo) return <Art face={face} />;
  return (
    <View style={[StyleSheet.absoluteFill, { backgroundColor: NIGHT }]}>
      <Placed uri={photo} at={look.coverPos} />
      {look.coverDim > 0 && <View style={[StyleSheet.absoluteFill, { backgroundColor: '#000000', opacity: look.coverDim / 100 }]} />}
      <Slope stops={[[0, 0.5], [1, 0]]} style={{ position: 'absolute', top: 0, start: 0, end: 0, height: 130 }} />
    </View>
  );
}

/** A photo filling its box, showing the part of it `at` percent down when it is the taller of the two. */
function Placed({ uri, at }: { uri: string; at: number }) {
  const [box, setBox] = useState<{ w: number; h: number } | null>(null);
  const [ratio, setRatio] = useState(0);
  const moved = at !== 50;
  useEffect(() => {
    if (!moved) return;
    let on = true;
    Image.getSize(uri, (w, h) => on && setRatio(w && h ? h / w : 0), () => undefined);
    return () => {
      on = false;
    };
  }, [uri, moved]);
  const tall = box && ratio ? box.w * ratio : 0;
  const place: StyleProp<ViewStyle> = moved && box && tall > box.h ? { position: 'absolute', start: 0, width: box.w, height: tall, top: -((tall - box.h) * at) / 100 } : StyleSheet.absoluteFill;
  return (
    <View style={StyleSheet.absoluteFill} onLayout={(e) => setBox({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}>
      <View style={place}>
        <Image source={{ uri }} resizeMode="cover" accessibilityIgnoresInvertColors style={{ width: '100%', height: '100%' }} />
      </View>
    </View>
  );
}

/** Shade down its box: how dark at each point of the way. */
function Slope({ stops, style }: { stops: readonly (readonly [at: number, dark: number])[]; style: StyleProp<ViewStyle> }) {
  const id = useId();
  return (
    <View pointerEvents="none" style={style}>
      <Svg width="100%" height="100%" preserveAspectRatio="none" viewBox="0 0 10 100">
        <Defs>
          <LinearGradient id={id} x1="0" y1="0" x2="0" y2="1">
            {stops.map(([at, dark]) => <Stop key={at} offset={at} stopColor="#080E1E" stopOpacity={dark} />)}
          </LinearGradient>
        </Defs>
        <Rect width="10" height="100" fill={`url(#${id})`} />
      </Svg>
    </View>
  );
}

/** The shade a name written straight on a photo is read on. */
const Fade = () => <Slope stops={[[0, 0], [0.62, 0.84], [1, 0.88]]} style={{ position: 'absolute', bottom: 0, start: 0, end: 0, height: '58%' }} />;

/** Points and the threads between near ones, the same every time they are drawn. */
const scatter = (i: number, by: number) => {
  const v = Math.sin((i + 1) * by) * 43758.5453;
  return v - Math.floor(v);
};
const STARS = Array.from({ length: 46 }, (_, i) => ({ x: scatter(i, 12.9898) * 390, y: scatter(i, 78.233) * 560 }));
const THREADS = STARS.flatMap((a, i) => STARS.slice(i + 1).filter((b) => Math.hypot(a.x - b.x, a.y - b.y) < 84).map((b) => [a, b] as const));

/** A cover without a photo: the card's colour, and the drawing on it. */
function Art({ face }: { face: CardFace }) {
  const id = useId();
  const { accent: a, cover } = face.look;
  const ink = textOn(a);
  const fill = [StyleSheet.absoluteFill, { backgroundColor: a }];
  switch (cover) {
    case 'constellation':
      return (
        <View style={[StyleSheet.absoluteFill, { backgroundColor: '#0B0B0E' }]}>
          <Svg width="100%" height="100%" viewBox="0 0 390 560" preserveAspectRatio="xMidYMid slice">
            <Defs>
              <RadialGradient id={id} cx="0.85" cy="0" r="0.9">
                <Stop offset="0" stopColor={a} stopOpacity={0.28} />
                <Stop offset="1" stopColor={a} stopOpacity={0} />
              </RadialGradient>
            </Defs>
            {THREADS.map(([p, q], i) => <Line key={i} x1={p.x} y1={p.y} x2={q.x} y2={q.y} stroke="#FFFFFF" strokeOpacity={0.13} />)}
            {STARS.map((p, i) => <Circle key={i} cx={p.x} cy={p.y} r={1.7} fill="#FFFFFF" fillOpacity={0.55} />)}
            <Rect width="390" height="560" fill={`url(#${id})`} />
          </Svg>
        </View>
      );
    case 'dots':
    case 'waves':
    case 'grid': {
      const [w, h] = cover === 'dots' ? [28, 28] : cover === 'waves' ? [120, 34] : [54, 54];
      return (
        <View style={fill}>
          <Svg width="100%" height="100%">
            <Defs>
              <Pattern id={id} width={w} height={h} patternUnits="userSpaceOnUse">
                {cover === 'dots' ? <Circle cx={7} cy={7} r={2.6} fill={ink} fillOpacity={0.26} /> : cover === 'waves' ? <Path d="M0 17q30-24 60 0t60 0" fill="none" stroke={ink} strokeOpacity={0.2} strokeWidth={2.5} /> : <Path d="M0 0h27v27H0zM27 27h27v27H27z" fill={ink} fillOpacity={0.09} />}
              </Pattern>
            </Defs>
            <Rect width="100%" height="100%" fill={`url(#${id})`} />
          </Svg>
        </View>
      );
    }
    case 'lines':
    case 'mesh':
      return (
        <View style={fill}>
          <Svg width="100%" height="100%" viewBox="0 0 390 560" preserveAspectRatio="xMidYMid slice">
            <Defs>
              <LinearGradient id={`${id}a`} x1="0.3" y1="0" x2="0.7" y2="1">
                <Stop offset="0" stopColor={shade(a, 10)} />
                <Stop offset="1" stopColor={shade(a, -30)} />
              </LinearGradient>
              <RadialGradient id={`${id}b`} cx="0.12" cy="0.1" r="0.75">
                <Stop offset="0" stopColor={shade(a, 45)} />
                <Stop offset="1" stopColor={shade(a, 45)} stopOpacity={0} />
              </RadialGradient>
              <RadialGradient id={`${id}c`} cx="0.95" cy="1" r="0.85">
                <Stop offset="0" stopColor={shade(a, -45)} />
                <Stop offset="1" stopColor={shade(a, -45)} stopOpacity={0} />
              </RadialGradient>
            </Defs>
            {cover === 'lines' ? (
              <>
                <Rect width="390" height="560" fill={`url(#${id}a)`} />
                {Array.from({ length: 48 }, (_, i) => <Line key={i} x1={i * 20 - 560} y1={560} x2={i * 20} y2={0} stroke="#FFFFFF" strokeOpacity={0.09} />)}
              </>
            ) : (
              <>
                <Rect width="390" height="560" fill={`url(#${id}b)`} />
                <Rect width="390" height="560" fill={`url(#${id}c)`} />
              </>
            )}
          </Svg>
        </View>
      );
    case 'logo':
      return (
        <View style={[fill, { alignItems: 'center', justifyContent: 'center' }]}>{face.mark ? <Image source={{ uri: face.mark }} resizeMode="contain" tintColor={ink} accessibilityIgnoresInvertColors style={{ width: '58%', height: '58%', opacity: 0.25 }} /> : null}</View>
      );
    default:
      return <View style={fill} />;
  }
}
