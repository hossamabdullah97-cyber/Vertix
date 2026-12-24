import { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Image, Modal, PanResponder, Pressable, useWindowDimensions, View, type GestureResponderEvent } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { WebView } from 'react-native-webview';
import { useTranslation } from 'react-i18next';
import { covering, kept, partIn, useToCrop, type Place, type ToCrop } from '@/lib/crop';
import { Button, Icon, Row, Text } from './ui';

/** Once, over every screen: a photo put in its frame before it is used. */
export function Cropper() {
  const photo = useToCrop();
  return photo ? <Framing key={photo.uri} photo={photo} /> : null;
}

/** The longer side of what is kept. */
const SIDE = 1400;
const PAGE = { html: '<!doctype html><meta charset="utf-8">' };
const START: Place = { scale: 1, x: 0, y: 0 };

/** Runs in a page out of sight, which has a canvas: cuts the part out and hands it back. */
const cutScript = (data: string, part: ReturnType<typeof partIn>, ratio: number) => `(async () => {
  const img = new Image();
  await new Promise((ok, no) => { img.onload = ok; img.onerror = no; img.src = ${JSON.stringify(data)}; });
  const p = ${JSON.stringify(part)}, W = img.naturalWidth, H = img.naturalHeight, ratio = ${ratio};
  let w = Math.min(${SIDE}, Math.round(p.w * W)), h = Math.round(w / ratio);
  if (h > ${SIDE}) { h = ${SIDE}; w = Math.round(h * ratio); }
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); g.imageSmoothingQuality = 'high';
  g.drawImage(img, p.x * W, p.y * H, p.w * W, p.h * H, 0, 0, w, h);
  return c.toDataURL('image/jpeg', 0.88);
})().then((r) => window.ReactNativeWebView.postMessage(r), () => window.ReactNativeWebView.postMessage(''));true;`;

const apart = (e: GestureResponderEvent) => {
  const [a, b] = e.nativeEvent.touches;
  return a && b ? Math.hypot(a.pageX - b.pageX, a.pageY - b.pageY) : 0;
};

function Framing({ photo }: { photo: ToCrop }) {
  const { t } = useTranslation();
  const { width, height } = useWindowDimensions();
  const { top, bottom } = useSafeAreaInsets();
  const [size, setSize] = useState<{ width: number; height: number } | null>(null);
  const [place, setPlace] = useState(START);
  const [cutting, setCutting] = useState(false);
  const page = useRef<WebView>(null);
  const [ready, setReady] = useState(false);

  const frame = useMemo(() => {
    const w = Math.min(width - 32, (height - 300) * photo.ratio);
    return { width: w, height: w / photo.ratio };
  }, [width, height, photo.ratio]);
  const base = size ? covering(size, frame) : frame;

  // Read by the fingers, which are listened to once.
  const part = partIn(place, base, frame);
  const latest = useRef({ place, base, frame, cutting, part });
  latest.current = { place, base, frame, cutting, part };
  const from = useRef({ place: START, x: 0, y: 0, apart: 0, fingers: 0 });
  const hold = (e: GestureResponderEvent, x: number, y: number) => (from.current = { place: latest.current.place, x, y, apart: apart(e), fingers: e.nativeEvent.touches.length });
  const pan = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: (e) => void hold(e, 0, 0),
      onPanResponderMove: (e, g) => {
        if (latest.current.cutting) return;
        // A finger put down or lifted: from here on, from where it is now.
        if (e.nativeEvent.touches.length !== from.current.fingers) return void hold(e, g.dx, g.dy);
        const { place: was, x, y, apart: then } = from.current;
        const by = then > 0 ? apart(e) / then : 1;
        setPlace(kept({ scale: was.scale * by, x: was.x * by + g.dx - x, y: was.y * by + g.dy - y }, latest.current.base, latest.current.frame));
      },
    }),
  ).current;

  // The page is opened with the photo, so it is there by the time it is needed.
  const asked = useRef(false);
  useEffect(() => {
    if (!cutting || !ready || asked.current) return;
    asked.current = true;
    page.current?.injectJavaScript(cutScript(photo.data, part, photo.ratio));
  }, [cutting, ready, photo, part]);

  // A page that is slow to answer: the server cuts the same part.
  const { done } = photo;
  useEffect(() => {
    if (!cutting) return;
    const late = setTimeout(() => done({ part: latest.current.part, cut: null }), 5000);
    return () => clearTimeout(late);
  }, [cutting, done]);

  const zoom = (by: number) => setPlace((p) => kept({ scale: p.scale * by, x: p.x * by, y: p.y * by }, base, frame));
  return (
    <Modal visible animationType="fade" statusBarTranslucent navigationBarTranslucent onRequestClose={() => done(null)}>
      <View style={{ flex: 1, backgroundColor: '#0B0D12', paddingTop: top, paddingBottom: bottom, overflow: 'hidden' }}>
        <Text size="lg" weight="semibold" accessibilityRole="header" style={{ color: '#FFFFFF', textAlign: 'center', paddingTop: 18 }}>
          {t('crop.title')}
        </Text>
        <Text size="sm" style={{ color: '#FFFFFF', opacity: 0.75, textAlign: 'center', paddingTop: 4, paddingHorizontal: 30 }}>
          {t('crop.hint')}
        </Text>
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }} {...pan.panHandlers} testID="crop-area">
          <View style={{ width: frame.width, height: frame.height, alignItems: 'center', justifyContent: 'center' }}>
            <Image source={{ uri: photo.uri }} resizeMode="cover" accessibilityIgnoresInvertColors onLoad={(e) => e.nativeEvent.source && setSize({ width: e.nativeEvent.source.width, height: e.nativeEvent.source.height })} style={{ width: base.width, height: base.height, opacity: size ? 1 : 0, transform: [{ translateX: place.x }, { translateY: place.y }, { scale: place.scale }] }} />
          </View>
          {/* What is left out, in the shade around the frame. */}
          <View pointerEvents="none" style={{ position: 'absolute', width: frame.width + 2000, height: frame.height + 2000, borderWidth: 1000, borderColor: 'rgba(11, 13, 18, 0.72)' }} />
          <View pointerEvents="none" style={{ position: 'absolute', width: frame.width, height: frame.height, borderWidth: 2, borderColor: '#FFFFFF', borderRadius: 3 }} />
        </View>
        <Row gap={14} style={{ justifyContent: 'center', paddingVertical: 14 }}>
          {([['minus', 1 / 1.25, 'crop.smaller'], ['plus', 1.25, 'crop.larger']] as const).map(([icon, by, label]) => (
            <Pressable key={icon} accessibilityRole="button" accessibilityLabel={t(label)} onPress={() => zoom(by)} style={({ pressed }) => ({ width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center', backgroundColor: pressed ? 'rgba(255, 255, 255, 0.28)' : 'rgba(255, 255, 255, 0.14)' })}>
              <Icon name={icon} size={20} color="#FFFFFF" />
            </Pressable>
          ))}
        </Row>
        <Row gap={10} style={{ paddingHorizontal: 18, paddingBottom: 14 }}>
          <Button label={t('common.cancel')} kind="glass" onPress={() => done(null)} style={{ flex: 1 }} testID="crop-cancel" />
          <Button label={t('crop.use')} icon="check" kind="white" busy={cutting} disabled={!size} onPress={() => setCutting(true)} style={{ flex: 1.6 }} testID="crop-use" />
        </Row>
        {!size ? <ActivityIndicator color="#FFFFFF" style={{ position: 'absolute', top: '45%', alignSelf: 'center' }} /> : null}
        <View style={{ position: 'absolute', width: 1, height: 1, opacity: 0 }} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          <WebView ref={page} androidLayerType="software" source={PAGE} originWhitelist={['*']} onLoadEnd={() => setReady(true)} onMessage={(e) => done({ part, cut: e.nativeEvent.data || null })} />
        </View>
      </View>
    </Modal>
  );
}
